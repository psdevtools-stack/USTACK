import assert from "node:assert/strict";
import test from "node:test";

import {
  assertDailyWithdrawalAllowed,
  assertWithdrawalAmountWithinLimit,
  configuredLimit,
  getWithdrawalLimits,
} from "../src/lib/api/withdrawal-policy.server.ts";

test("rejects non-positive and fractional withdrawal amounts", () => {
  assert.throws(() => assertWithdrawalAmountWithinLimit(0, 1_000), /positive whole number/);
  assert.throws(() => assertWithdrawalAmountWithinLimit(-1, 1_000), /positive whole number/);
  assert.throws(() => assertWithdrawalAmountWithinLimit(1.5, 1_000), /positive whole number/);
});

test("allows an amount exactly at the per-transaction limit", () => {
  assert.doesNotThrow(() => assertWithdrawalAmountWithinLimit(1_000, 1_000));
});

test("rejects amounts above the per-transaction limit", () => {
  assert.throws(
    () => assertWithdrawalAmountWithinLimit(1_001, 1_000),
    /Maximum withdrawal is 1,000 sats per transaction/,
  );
});

test("uses safe positive configured limits and ignores invalid values", () => {
  process.env.MAX_WITHDRAWAL_SATS = "5000";
  process.env.DAILY_WITHDRAWAL_LIMIT_SATS = "not-a-number";

  assert.equal(configuredLimit("MAX_WITHDRAWAL_SATS", 1_000_000), 5_000);
  assert.equal(configuredLimit("DAILY_WITHDRAWAL_LIMIT_SATS", 2_000_000), 2_000_000);
  assert.deepEqual(getWithdrawalLimits(), { perTransaction: 5_000, daily: 2_000_000 });

  delete process.env.MAX_WITHDRAWAL_SATS;
  delete process.env.DAILY_WITHDRAWAL_LIMIT_SATS;
});

test("rejects a withdrawal when the daily total would exceed the limit", async () => {
  await assert.rejects(
    () => assertDailyWithdrawalAllowed("user-1", 501, 1_000, async () => ({ total: "500" })),
    /Daily withdrawal limit is 1,000 sats/,
  );
});

test("allows a withdrawal at the remaining daily limit", async () => {
  await assert.doesNotReject(
    () => assertDailyWithdrawalAllowed("user-1", 500, 1_000, async () => ({ total: "500" })),
  );
});