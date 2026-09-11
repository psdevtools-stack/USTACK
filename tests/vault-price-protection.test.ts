import assert from "node:assert/strict";
import test from "node:test";
import { evaluateUserProtection, getTriggerPrice } from "../src/lib/priceshield/user-alerts";

test("calculates the configured trigger price", () => {
  assert.equal(getTriggerPrice(100_000, 10), 90_000);
});

test("triggers at or below the threshold", () => {
  const config = { enabled: true, thresholdPercent: 5, referencePriceUsd: 100_000, status: "ARMED" as const };
  assert.equal(evaluateUserProtection(config, 95_000)?.triggerPriceUsd, 95_000);
  assert.equal(evaluateUserProtection(config, 94_900)?.dropPercent, 5);
  assert.equal(evaluateUserProtection(config, 95_100), null);
});

test("does not retrigger a non-armed configuration", () => {
  const config = { enabled: true, thresholdPercent: 5, referencePriceUsd: 100_000, status: "TRIGGERED" as const };
  assert.equal(evaluateUserProtection(config, 90_000), null);
});

test("fails closed for invalid prices", () => {
  const config = { enabled: true, thresholdPercent: 5, referencePriceUsd: 100_000, status: "ARMED" as const };
  assert.equal(evaluateUserProtection(config, 0), null);
  assert.equal(evaluateUserProtection(config, Number.NaN), null);
});