import assert from "node:assert/strict";
import test from "node:test";
import { assertWithdrawalTransition, canTransitionWithdrawal } from "../src/lib/api/transaction-state.server.ts";

test("allows processing to complete or become unknown", () => {
  assert.equal(canTransitionWithdrawal("processing", "completed"), true);
  assert.equal(canTransitionWithdrawal("processing", "unknown"), true);
});

test("allows unknown to be resolved only by reconciliation", () => {
  assert.doesNotThrow(() => assertWithdrawalTransition("unknown", "reconciled"));
  assert.equal(canTransitionWithdrawal("unknown", "pending"), false);
});

test("completed withdrawals cannot transition or be refunded", () => {
  assert.equal(canTransitionWithdrawal("completed", "failed"), false);
  assert.throws(() => assertWithdrawalTransition("completed", "pending"), /Invalid withdrawal transition/);
});

test("unknown reconciliation outcome mapping is explicit", () => {
  assert.equal(canTransitionWithdrawal("unknown", "completed"), true);
  assert.equal(canTransitionWithdrawal("unknown", "failed"), true);
  assert.equal(canTransitionWithdrawal("unknown", "processing"), false);
});
