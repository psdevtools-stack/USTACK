import { mkdir, readFile, writeFile } from "node:fs/promises";
import { acquireArchives, discoverLatestMonth, extractArchives, normalizeBinanceCsv, monthsBetween, validateNormalized } from "./binance-data.ts";
import { splitResearchPeriods } from "./periods.ts";

function arg(name: string, fallback?: string): string | undefined { const index = process.argv.indexOf(name); return index >= 0 ? process.argv[index + 1] : fallback; }
function has(name: string): boolean { return process.argv.includes(name); }
async function main(): Promise<void> {
  const command = process.argv[2];
  const start = arg("--start", "2020-01")!;
  const end = arg("--end");
  const rawDir = arg("--raw-dir", "data/priceshield/raw/binance/monthly")!;
  const normalizedPath = arg("--output", "data/priceshield/normalized/binance-btcusdt-1m.csv")!;
  if (command === "download") {
    const latest = end ?? await discoverLatestMonth(start);
    const result = await acquireArchives({ start, end: latest, rawDir, dryRun: has("--dry-run") });
    console.log(JSON.stringify({ source: "Binance BTCUSDT spot 1m", start, end: latest, dryRun: has("--dry-run"), months: result.months.length, manifest: result.manifest }, null, 2));
    return;
  }
  if (command === "normalize") {
    const latest = end ?? await discoverLatestMonth(start);
    const months = monthsBetween(start, latest);
    const extractedDir = arg("--extracted-dir", "data/priceshield/raw/binance/extracted")!;
    await extractArchives(months, rawDir, extractedDir);
    const files = months.map((month) => `${extractedDir}/BTCUSDT-1m-${month}.csv`);
    const result = await normalizeBinanceCsv(files, normalizedPath);
    console.log(JSON.stringify({ output: normalizedPath, observations: result.observations.length, metadata: result.metadata }, null, 2));
    return;
  }
  if (command === "validate" || command === "report") {
    const result = await validateNormalized(arg("--data", normalizedPath)!);
    const metadataPath = `${arg("--data", normalizedPath)!}.metadata.json`;
    try {
      const metadata = JSON.parse(await readFile(metadataPath, "utf8")) as Record<string, unknown>;
      result.quality.metadata = { ...result.quality.metadata, ...metadata } as typeof result.quality.metadata;
      result.quality.warnings.push("OHLCV-specific checks are recorded in the Binance normalization metadata sidecar.");
    } catch { /* Generic simulator CSVs do not require a sidecar. */ }
    await mkdir("simulation/results/data-quality", { recursive: true });
    const reportPath = arg("--report", `simulation/results/data-quality/binance-btcusdt-1m.json`)!;
    await writeFile(reportPath, JSON.stringify(result.quality, null, 2));
    console.log(JSON.stringify(result.quality, null, 2));
    return;
  }
  if (command === "periods") {
    const result = await validateNormalized(arg("--data", normalizedPath)!);
    console.log(JSON.stringify({ dataset: "binance-btcusdt-1m", periods: splitResearchPeriods(result.observations) }, null, 2));
    return;
  }
  throw new Error("Usage: data-cli download|normalize|validate|report");
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
