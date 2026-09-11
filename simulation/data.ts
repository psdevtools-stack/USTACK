import { readFile } from "node:fs/promises";
import type { DataQualityReport, HistoricalDatasetMetadata, PriceObservation } from "./types.ts";

export interface DataValidation { observations: PriceObservation[]; warnings: string[]; invalidCount: number; gapCount: number; quality: DataQualityReport; }

function parseRow(parts: string[], headers: string[]): PriceObservation {
  const get = (name: string) => parts[headers.indexOf(name)]?.trim();
  return { timestamp: get("timestamp") ?? "", priceUsd: Number(get("priceUsd")), source: get("source") || undefined, sourceTimestamp: get("sourceTimestamp") || undefined, receivedTimestamp: get("receivedTimestamp") || undefined, isValid: true };
}

export async function loadPriceData(path: string): Promise<DataValidation> {
  const text = await readFile(path, "utf8");
  const rawRows: PriceObservation[] = path.toLowerCase().endsWith(".json") ? JSON.parse(text) as PriceObservation[] : text.trim().split(/\r?\n/).slice(1).filter(Boolean).map((line) => parseRow(line.split(","), text.split(/\r?\n/, 1)[0].split(",").map((value) => value.trim())));
  const warnings: string[] = [];
  let invalidCount = 0;
  let duplicateTimestamps = 0;
  let outOfOrderObservations = 0;
  let zeroPrices = 0;
  let negativePrices = 0;
  let extremeJumps = 0;
  let gapCount = 0;
  let previousRawTimestamp = -Infinity;
  const parsed = rawRows.map((row, index) => {
    const time = Date.parse(row.timestamp);
    const valid = Number.isFinite(time) && Number.isFinite(row.priceUsd) && row.priceUsd > 0;
    if (Number.isFinite(time) && time < previousRawTimestamp) { outOfOrderObservations++; warnings.push(`Out-of-order timestamp at row ${index + 2}`); }
    if (Number.isFinite(time)) previousRawTimestamp = time;
    if (row.priceUsd === 0) zeroPrices++;
    if (row.priceUsd < 0) negativePrices++;
    if (!valid) { invalidCount++; warnings.push(`Invalid observation at row ${index + 2}`); return { ...row, isValid: false }; }
    return { ...row, timestamp: new Date(time).toISOString(), isValid: row.isValid !== false };
  });
  const validRows = parsed.filter((row) => row.isValid && Number.isFinite(Date.parse(row.timestamp)));
  const sorted = [...validRows].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  for (let index = 1; index < sorted.length; index++) {
    if (sorted[index].timestamp === sorted[index - 1].timestamp) duplicateTimestamps++;
    const previousPrice = sorted[index - 1].priceUsd;
    if (Math.abs(sorted[index].priceUsd / previousPrice - 1) > 0.25) extremeJumps++;
  }
  const intervals = [] as number[];
  for (let index = 1; index < sorted.length; index++) {
    const gap = (Date.parse(sorted[index].timestamp) - Date.parse(sorted[index - 1].timestamp)) / 1000;
    if (gap > 600) { gapCount++; warnings.push(`Large data gap of ${Math.round(gap / 60)} minutes near ${sorted[index].timestamp}`); }
    if (gap > 0) intervals.push(gap);
  }
  const medianInterval = intervals.length ? [...intervals].sort((a, b) => a - b)[Math.floor(intervals.length / 2)] : null;
  const expected = medianInterval && sorted.length > 1 ? Math.floor((Date.parse(sorted.at(-1)!.timestamp) - Date.parse(sorted[0].timestamp)) / 1000 / medianInterval) + 1 : null;
  const metadata: HistoricalDatasetMetadata = { datasetId: path.replace(/\\/g, "/"), provider: "Undocumented local input", instrument: "BTC/USD", quoteCurrency: "USD", resolution: medianInterval ? `${medianInterval}s observed interval` : "unknown", timestampSemantics: "Dataset timestamp; semantics must be supplied by dataset owner", timezone: "UTC after normalization", retrievedAt: "unknown", coverageStart: sorted[0]?.timestamp ?? null, coverageEnd: sorted.at(-1)?.timestamp ?? null, transformationNotes: ["Parsed without interpolation", "Normalized timestamps to ISO UTC", "Sorted simulator observations chronologically"] };
  const maximumInterval = intervals.length ? intervals.reduce((maximum, interval) => Math.max(maximum, interval), 0) : 0;
  const quality: DataQualityReport = { datasetId: metadata.datasetId, metadata, observations: rawRows.length, validObservations: sorted.length, invalidObservations: invalidCount, duplicateTimestamps, outOfOrderObservations, zeroPrices, negativePrices, extremeJumps, firstTimestamp: sorted[0]?.timestamp ?? null, lastTimestamp: sorted.at(-1)?.timestamp ?? null, totalDurationSeconds: sorted.length > 1 ? (Date.parse(sorted.at(-1)!.timestamp) - Date.parse(sorted[0].timestamp)) / 1000 : 0, expectedObservations: expected, missingObservations: expected === null ? null : Math.max(0, expected - sorted.length), longestGapSeconds: maximumInterval, averageIntervalSeconds: intervals.length ? intervals.reduce((a, b) => a + b, 0) / intervals.length : null, medianIntervalSeconds: medianInterval, maximumIntervalSeconds: maximumInterval, warnings };
  return { observations: sorted, warnings, invalidCount, gapCount, quality };
}

export function validateObservation(observation: PriceObservation, previous: PriceObservation | undefined, staleAfterSeconds: number): { valid: boolean; stale: boolean; gap: boolean } {
  const parsed = Date.parse(observation.timestamp);
  const valid = observation.isValid !== false && Number.isFinite(parsed) && Number.isFinite(observation.priceUsd) && observation.priceUsd > 0;
  const received = observation.receivedTimestamp ? Date.parse(observation.receivedTimestamp) : parsed;
  const stale = Number.isFinite(received) && parsed - received > staleAfterSeconds * 1000;
  const gap = !!previous && parsed - Date.parse(previous.timestamp) > 10 * 60 * 1000;
  return { valid, stale: stale || observation.isStale === true, gap };
}
