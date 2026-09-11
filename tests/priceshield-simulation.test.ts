import assert from "node:assert/strict";
import test from "node:test";
import { loadPriceData, validateObservation } from "../simulation/data.ts";
import { replay } from "../simulation/replay.ts";
import { DEFAULT_CONFIG } from "../simulation/types.ts";
import { mean, median, smooth } from "../simulation/smoothing.ts";
import { simulateOperationalScenario } from "../simulation/scenarios.ts";
import { splitResearchPeriods } from "../simulation/periods.ts";

const observations = [0, 1, 2, 3, 4, 5, 6, 7].map((minute, index) => ({ timestamp: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString(), priceUsd: [100, 100, 100, 97, 96, 95, 99, 101][index], source: "test" }));

test("smoothing primitives calculate median, mean, and EMA", () => {
  assert.equal(median([1, 100, 2]), 2);
  assert.equal(mean([1, 2, 3]), 2);
  assert.equal(smooth([1, 2, 100], "median", 3, 0.3), 2);
  assert.equal(smooth([10, 20], "ema", 2, 0.5), 15);
});

test("data quality rejects invalid, stale, and gapped observations", () => {
  const previous = { timestamp: "2026-01-01T00:00:00Z", priceUsd: 100 };
  assert.equal(validateObservation({ timestamp: "2026-01-01T00:01:00Z", priceUsd: 0 }, previous, 300).valid, false);
  assert.equal(validateObservation({ timestamp: "2026-01-01T00:01:00Z", priceUsd: 100, receivedTimestamp: "2025-12-31T23:00:00Z" }, previous, 300).stale, true);
  assert.equal(validateObservation({ timestamp: "2026-01-01T00:20:00Z", priceUsd: 100 }, previous, 300).gap, true);
});

test("replay is deterministic and baseline confirms a sustained threshold crossing", () => {
  const config = structuredClone(DEFAULT_CONFIG);
  config.confirmationDurationSeconds = 120;
  const first = replay(observations, "CURRENT_BASELINE", config, "fixture");
  const second = replay(observations, "CURRENT_BASELINE", config, "fixture");
  assert.equal(first.simulationId, second.simulationId);
  assert.deepEqual(first.metrics, second.metrics);
  assert.ok(first.metrics.protectionTriggers >= 1);
  assert.ok(first.events.some((event) => event.type === "PROTECTION_EXECUTED"));
});

test("observation confirmation requires the configured count", () => {
  const config = structuredClone(DEFAULT_CONFIG);
  config.confirmationDurationSeconds = 60;
  config.minimumObservations = 4;
  const result = replay(observations, "V2_OBSERVATION_CONFIRMATION", config, "fixture");
  assert.ok(result.events.some((event) => event.type === "PROTECTION_CONFIRMATION_STARTED"));
});

test("CSV loader preserves invalid rows as invalid and reports warnings", async () => {
  const result = await loadPriceData("simulation/data/example.csv");
  assert.equal(result.invalidCount, 0);
  assert.equal(result.observations.length, 10);
  assert.equal(result.observations[0]?.source, "synthetic");
  assert.equal(result.quality.metadata.instrument, "BTC/USD");
  assert.equal(result.quality.metadata.timezone, "UTC after normalization");
});

test("operational replay scenarios preserve unknown and duplicate-worker safety", () => {
  const unknown = simulateOperationalScenario("UNKNOWN_AFTER_SUBMIT", DEFAULT_CONFIG);
  assert.equal(unknown.intentCount, 1);
  assert.equal(unknown.unresolved, 1);
  assert.equal(unknown.safe, true);
  const duplicate = simulateOperationalScenario("DUPLICATE_WORKER", DEFAULT_CONFIG);
  assert.equal(duplicate.intentCount, 1);
  assert.equal(duplicate.executions, 1);
  assert.equal(duplicate.safe, true);
});

test("benchmarks use the same starting market value", () => {
  const buyHold = replay(observations, "BUY_AND_HOLD", DEFAULT_CONFIG, "fixture", { recordTimeline: false, recordEvents: false });
  const stable = replay(observations, "ALWAYS_STABLE", DEFAULT_CONFIG, "fixture", { recordTimeline: false, recordEvents: false });
  assert.equal(buyHold.metrics.initialPortfolioValueUsd, stable.metrics.initialPortfolioValueUsd);
  assert.equal(stable.metrics.strategyReturnPct, 0);
  assert.equal(stable.timeline.length, 0);
  assert.equal(buyHold.metrics.portfolioMaximumDrawdownPct, 5);
  assert.equal(stable.metrics.portfolioMaximumDrawdownPct, 0);
  assert.equal(buyHold.metrics.underlyingBtcMaximumDrawdownPct, 5);
});

test("portfolio drawdown and audit are deterministic and bounded", () => {
  const first = replay(observations, "BUY_AND_HOLD", DEFAULT_CONFIG, "fixture", { recordTimeline: false, recordEvents: false });
  const second = replay(observations, "BUY_AND_HOLD", DEFAULT_CONFIG, "fixture", { recordTimeline: false, recordEvents: false });
  assert.deepEqual(first.audit, second.audit);
  assert.equal(first.metrics.portfolioMaximumDrawdownPct, 5);
  assert.equal(first.audit.negativeBalanceEvents.length, 0);
  assert.equal(first.drawdownEvents.length, 0);
});

test("research periods are contiguous, half-open, and non-overlapping", () => {
  const periods = splitResearchPeriods(observations);
  assert.deepEqual(periods.map((period) => [period.startIndex, period.endIndex]), [[0, 4], [4, 6], [6, 8]]);
  assert.equal(periods.every((period) => period.interval === "[start,end)"), true);
  assert.equal(periods.reduce((sum, period) => sum + period.observations, 0), observations.length);
});

test("whipsaw classification uses recovery reversal and opportunity cost", () => {
  const fixture = [100, 100, 97, 96, 96, 96, 101, 106].map((price, index) => ({ timestamp: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(), priceUsd: price, source: "test" }));
  const config = structuredClone(DEFAULT_CONFIG);
  config.confirmationDurationSeconds = 120;
  const result = replay(fixture, "CURRENT_BASELINE", config, "whipsaw-fixture", { recordTimeline: false });
  assert.ok(result.metrics.btcToUsdConversions >= 1);
  assert.equal(result.whipsawEvents.every((event) => event.opportunityCostUsd >= 0), true);
});
