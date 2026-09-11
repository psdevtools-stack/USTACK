import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { normalizeBinanceCsv, monthsBetween } from "../simulation/binance-data.ts";

test("Binance month ranges are deterministic", () => {
  assert.deepEqual(monthsBetween("2020-01", "2020-03"), ["2020-01", "2020-02", "2020-03"]);
});

test("Binance normalizer handles millisecond timestamps, OHLCV, and malformed rows", async () => {
  const directory = await mkdtemp(join(tmpdir(), "ustack-binance-"));
  const input = join(directory, "one.csv");
  const output = join(directory, "normalized.json");
  try {
    await writeFile(input, [
      "1577836800000,100,101,99,100.5,2,1577836859999,201,10,1,100,0",
      "bad,row",
      "1577836860000,100.5,102,100,101,3,1577836919999,303,11,1,150,0",
    ].join("\n"));
    const result = await normalizeBinanceCsv([input], output);
    assert.equal(result.observations.length, 2);
    assert.equal(result.observations[0]?.priceUsd, 100.5);
    assert.equal(result.observations[0]?.high, 101);
    assert.equal(result.observations[0]?.tradeCount, 10);
    assert.equal(result.quality.malformedRows, 1);
    assert.equal(result.quality.invalidOhlcRows, 0);
    const normalized = (await readFile(output, "utf8")).trim().split(/\r?\n/);
    assert.equal(normalized[0], "timestamp,priceUsd,open,high,low,close,volume,quoteVolume,tradeCount,source,sourceTimestamp");
    assert.equal(normalized[1]?.split(",")[9], "Binance BTCUSDT spot 1m");
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("conflicting timestamps are reported and excluded rather than silently selected", async () => {
  const directory = await mkdtemp(join(tmpdir(), "ustack-binance-conflict-"));
  const first = join(directory, "first.csv");
  const second = join(directory, "second.csv");
  const output = join(directory, "normalized.json");
  const row = (close: number) => `1577836800000,100,101,99,${close},2,1577836859999,201,10,1,100,0`;
  try {
    await writeFile(first, row(100));
    await writeFile(second, row(101));
    const result = await normalizeBinanceCsv([first, second], output);
    assert.equal(result.observations.length, 0);
    assert.equal(result.quality.conflictingTimestamps, 1);
    assert.equal(result.quality.conflicts.length, 1);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("normalization output is deterministic for the same source file", async () => {
  const directory = await mkdtemp(join(tmpdir(), "ustack-binance-deterministic-"));
  const input = join(directory, "one.csv");
  const firstOutput = join(directory, "first.json");
  const secondOutput = join(directory, "second.json");
  try {
    await writeFile(input, "1577836800000,100,101,99,100.5,2,1577836859999,201,10,1,100,0");
    const first = await normalizeBinanceCsv([input], firstOutput);
    const second = await normalizeBinanceCsv([input], secondOutput);
    assert.deepEqual(first.observations, second.observations);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
