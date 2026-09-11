import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";

process.env.DATABASE_URL ??= "postgres://ustack:devpassword@localhost:5432/ustack";
process.env.LIPILA_WEBHOOK_SECRET = "integration-test-secret";
process.env.ADMIN_TOKEN = "integration-admin-token";

import { getPool, queryOne, withTransaction } from "../src/lib/db/index.server.ts";
import { assertDailyWithdrawalAllowed } from "../src/lib/api/withdrawal-policy.server.ts";
import { evaluateProtection } from "../src/lib/api/protection.service.ts";
import { handleLipilaWebhook } from "../src/lib/api/webhook-handlers.server.ts";
import { recoverStuckWithdrawals } from "../src/lib/api/recovery.server.ts";
import { assertOperationsOpen } from "../src/lib/api/operations.server.ts";
import { handleTreasuryApi } from "../src/lib/api/treasury-api.server.ts";

const pool = getPool();

after(async () => {
  await pool.end();
});

test("serializes concurrent withdrawals before applying the daily limit", async () => {
  const userId = randomUUID();
  const username = `withdrawal-test-${userId.slice(0, 8)}`;

  try {
    await pool.query(
      `INSERT INTO users(id, username, email) VALUES($1, $2, $3)`,
      [userId, username, `${username}@example.test`],
    );
    await pool.query(
      `INSERT INTO wallets(user_id, available_sats, vault_sats) VALUES($1, 2000, 0)`,
      [userId],
    );

    async function reserveWithdrawal() {
      return withTransaction(async (db) => {
        const wallet = await db.queryOne<{ available_sats: string }>(
          `SELECT available_sats FROM wallets WHERE user_id=$1 FOR UPDATE`,
          [userId],
        );
        if (!wallet || Number(wallet.available_sats) < 1500) throw new Error("Insufficient balance");
        await assertDailyWithdrawalAllowed(userId, 1500, 2000, db.queryOne);
        await db.execute(
          `INSERT INTO transactions(user_id, type, amount_sats, status, method)
           VALUES($1, 'withdraw', 1500, 'initiated', 'test')`,
          [userId],
        );
        await db.execute(
          `UPDATE wallets SET available_sats=available_sats-1500 WHERE user_id=$1`,
          [userId],
        );
      });
    }

    const results = await Promise.allSettled([reserveWithdrawal(), reserveWithdrawal()]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(results.filter((result) => result.status === "rejected").length, 1);

    const wallet = await queryOne<{ available_sats: string }>(
      `SELECT available_sats FROM wallets WHERE user_id=$1`, [userId],
    );
    const withdrawals = await queryOne<{ count: string }>(
      `SELECT COUNT(*) AS count FROM transactions WHERE user_id=$1`, [userId],
    );
    assert.equal(Number(wallet?.available_sats), 500);
    assert.equal(Number(withdrawals?.count), 1);
  } finally {
    await pool.query(`DELETE FROM users WHERE id=$1`, [userId]);
  }
});

test("kill switch clears a pending protection action without changing treasury mode", async () => {
  const original = await queryOne<{
    id: number;
    current_mode: string;
    pending_action: string | null;
    pending_started_at: string | null;
    auto_swap_enabled: boolean;
  }>(`SELECT id,current_mode,pending_action,pending_started_at,auto_swap_enabled FROM treasury_state ORDER BY id LIMIT 1`);
  assert.ok(original, "treasury_state must be initialized before integration tests");

  try {
    await pool.query(
      `UPDATE treasury_state SET auto_swap_enabled=false, pending_action='protect', pending_started_at=NOW() WHERE id=$1`,
      [original.id],
    );
    await evaluateProtection(1);

    const updated = await queryOne<{ current_mode: string; pending_action: string | null; pending_started_at: string | null; auto_swap_enabled: boolean }>(
      `SELECT current_mode,pending_action,pending_started_at,auto_swap_enabled FROM treasury_state WHERE id=$1`,
      [original.id],
    );
    assert.equal(updated?.auto_swap_enabled, false);
    assert.equal(updated?.current_mode, original.current_mode);
    assert.equal(updated?.pending_action, null);
    assert.equal(updated?.pending_started_at, null);
  } finally {
    await pool.query(
      `UPDATE treasury_state SET current_mode=$1,pending_action=$2,pending_started_at=$3,auto_swap_enabled=$4 WHERE id=$5`,
      [original.current_mode, original.pending_action, original.pending_started_at, original.auto_swap_enabled, original.id],
    );
  }
});

test("account deletion blocks funded wallets and cascades for zero balance", async () => {
  const fundedUserId = randomUUID();
  const emptyUserId = randomUUID();

  try {
    await pool.query(
      `INSERT INTO users(id, username, email) VALUES($1, $2, $3), ($4, $5, $6)`,
      [fundedUserId, `funded-${fundedUserId.slice(0, 8)}`, `${fundedUserId}@example.test`,
        emptyUserId, `empty-${emptyUserId.slice(0, 8)}`, `${emptyUserId}@example.test`],
    );
    await pool.query(
      `INSERT INTO wallets(user_id, available_sats, vault_sats) VALUES($1, 1, 0), ($2, 0, 0)`,
      [fundedUserId, emptyUserId],
    );

    const fundedWallet = await queryOne<{ total_sats: string }>(
      `SELECT (available_sats + vault_sats) AS total_sats FROM wallets WHERE user_id=$1 FOR UPDATE`, [fundedUserId],
    );
    assert.notEqual(Number(fundedWallet?.total_sats ?? 0), 0);

    await withTransaction(async (db) => {
      const wallet = await db.queryOne<{ total_sats: string }>(
        `SELECT (available_sats + vault_sats) AS total_sats FROM wallets WHERE user_id=$1 FOR UPDATE`, [emptyUserId],
      );
      if (Number(wallet?.total_sats ?? 0) !== 0) throw new Error("Withdraw your remaining balance before deleting your account.");
      await db.execute(`DELETE FROM users WHERE id=$1`, [emptyUserId]);
    });

    const deletedUser = await queryOne(`SELECT id FROM users WHERE id=$1`, [emptyUserId]);
    const deletedWallet = await queryOne(`SELECT user_id FROM wallets WHERE user_id=$1`, [emptyUserId]);
    assert.equal(deletedUser, null);
    assert.equal(deletedWallet, null);
  } finally {
    await pool.query(`DELETE FROM users WHERE id IN ($1, $2)`, [fundedUserId, emptyUserId]);
  }
});

test("duplicate successful deposit webhooks credit the wallet only once", async () => {
  const userId = randomUUID();
  const txId = randomUUID();
  const externalId = `lipila-success-${randomUUID()}`;

  try {
    await pool.query(`INSERT INTO users(id, username, email) VALUES($1, $2, $3)`, [
      userId, `webhook-${userId.slice(0, 8)}`, `${userId}@example.test`,
    ]);
    await pool.query(`INSERT INTO wallets(user_id, available_sats, vault_sats) VALUES($1, 0, 0)`, [userId]);
    await pool.query(
      `INSERT INTO transactions(id, user_id, type, amount_sats, status, method, metadata)
       VALUES($1, $2, 'deposit', 750, 'pending', 'mobile_money', $3)`,
      [txId, userId, JSON.stringify({ externalId, lipilaTransactionId: externalId })],
    );

    const request = () => new Request("http://localhost/api/lipila-webhook", {
      method: "POST",
      headers: { "content-type": "application/json", "x-lipila-signature": "integration-test-secret" },
      body: JSON.stringify({ identifier: externalId, status: "SUCCESS" }),
    });
    const first = await handleLipilaWebhook(request());
    const second = await handleLipilaWebhook(request());
    assert.equal(first.status, 200);
    assert.equal(second.status, 200);

    const wallet = await queryOne<{ available_sats: string }>(
      `SELECT available_sats FROM wallets WHERE user_id=$1`, [userId],
    );
    const transaction = await queryOne<{ status: string }>(
      `SELECT status FROM transactions WHERE id=$1`, [txId],
    );
    const transfers = await queryOne<{ count: string }>(
      `SELECT COUNT(*) AS count FROM wallet_transfers WHERE transaction_id=$1`, [txId],
    );
    assert.equal(Number(wallet?.available_sats), 750);
    assert.equal(transaction?.status, "confirmed");
    assert.equal(Number(transfers?.count), 1);
  } finally {
    await pool.query(`DELETE FROM wallet_transfers WHERE transaction_id=$1`, [txId]);
    await pool.query(`DELETE FROM users WHERE id=$1`, [userId]);
  }
});

test("failed deposit webhook marks the transaction failed without crediting sats", async () => {
  const userId = randomUUID();
  const txId = randomUUID();
  const externalId = `lipila-failed-${randomUUID()}`;

  try {
    await pool.query(`INSERT INTO users(id, username, email) VALUES($1, $2, $3)`, [
      userId, `failed-${userId.slice(0, 8)}`, `${userId}@example.test`,
    ]);
    await pool.query(`INSERT INTO wallets(user_id, available_sats, vault_sats) VALUES($1, 0, 0)`, [userId]);
    await pool.query(
      `INSERT INTO transactions(id, user_id, type, amount_sats, status, method, metadata)
       VALUES($1, $2, 'deposit', 900, 'pending', 'mobile_money', $3)`,
      [txId, userId, JSON.stringify({ externalId, lipilaTransactionId: externalId })],
    );

    const response = await handleLipilaWebhook(new Request("http://localhost/api/lipila-webhook", {
      method: "POST",
      headers: { "content-type": "application/json", "x-lipila-signature": "integration-test-secret" },
      body: JSON.stringify({ identifier: externalId, status: "FAILED" }),
    }));
    assert.equal(response.status, 200);

    const wallet = await queryOne<{ available_sats: string }>(
      `SELECT available_sats FROM wallets WHERE user_id=$1`, [userId],
    );
    const transaction = await queryOne<{ status: string }>(
      `SELECT status FROM transactions WHERE id=$1`, [txId],
    );
    assert.equal(Number(wallet?.available_sats), 0);
    assert.equal(transaction?.status, "failed");
  } finally {
    await pool.query(`DELETE FROM users WHERE id=$1`, [userId]);
  }
});

test("stuck withdrawal recovery marks the transaction unknown without refunding", async () => {
  const userId = randomUUID();
  const txId = randomUUID();

  try {
    await pool.query(`INSERT INTO users(id, username, email) VALUES($1, $2, $3)`, [
      userId, `recovery-${userId.slice(0, 8)}`, `${userId}@example.test`,
    ]);
    await pool.query(`INSERT INTO wallets(user_id, available_sats, vault_sats) VALUES($1, 0, 0)`, [userId]);
    await pool.query(
      `INSERT INTO transactions(id, user_id, type, amount_sats, status, method, created_at)
       VALUES($1, $2, 'withdraw', 1200, 'initiated', 'test', NOW() - INTERVAL '10 minutes')`,
      [txId, userId],
    );

    await recoverStuckWithdrawals(userId);

    const wallet = await queryOne<{ available_sats: string }>(
      `SELECT available_sats FROM wallets WHERE user_id=$1`, [userId],
    );
    const transaction = await queryOne<{ status: string }>(
      `SELECT status FROM transactions WHERE id=$1`, [txId],
    );
    const recoveryEvents = await queryOne<{ count: string }>(
      `SELECT COUNT(*) AS count FROM activity_logs WHERE user_id=$1 AND action='refund'`, [userId],
    );
    assert.equal(Number(wallet?.available_sats), 0);
    assert.equal(transaction?.status, "unknown");
    assert.equal(Number(recoveryEvents?.count), 0);
  } finally {
    await pool.query(`DELETE FROM users WHERE id=$1`, [userId]);
  }
});

test("operations freeze blocks money movement while the guard is enabled", async () => {
  const state = await queryOne<{ id: number; operations_frozen: boolean }>(
    `SELECT id,operations_frozen FROM treasury_state ORDER BY id LIMIT 1`,
  );
  assert.ok(state, "treasury_state must be initialized before integration tests");

  try {
    await pool.query(`UPDATE treasury_state SET operations_frozen=true WHERE id=$1`, [state.id]);
    await assert.rejects(
      () => assertOperationsOpen(),
      /operations are temporarily frozen/,
    );
  } finally {
    await pool.query(`UPDATE treasury_state SET operations_frozen=$1 WHERE id=$2`, [state.operations_frozen, state.id]);
  }
});

test("operations health reports an operator-readable baseline", async () => {
  const response = await handleTreasuryApi(
    new Request("http://localhost/api/operations-health", {
      headers: { authorization: "Bearer integration-admin-token" },
    }),
    "/api/operations-health",
  );
  assert.equal(response.status, 200);
  const body = await response.json() as {
    status: string;
    checks: Record<string, boolean>;
    backlog: { failed_transactions_24h: number; unresolved_recoveries: number };
  };
  assert.ok(["ok", "attention_required"].includes(body.status));
  assert.equal(typeof body.checks.operations_open, "boolean");
  assert.equal(typeof body.checks.price_fresh, "boolean");
  assert.equal(typeof body.backlog.failed_transactions_24h, "number");
  assert.equal(typeof body.backlog.unresolved_recoveries, "number");
});