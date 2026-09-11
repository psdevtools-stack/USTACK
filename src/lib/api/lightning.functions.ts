import { createServerFn } from "@tanstack/react-start";
import { createHash } from "node:crypto";
import { z } from "zod";
import { verifyToken } from "../auth.server";
import { createLightningInvoice, payLightningInvoice, payLightningAddress, payOnChain, getOnChainFee, confirmMockPayment, getLightningInvoiceStatus, ProviderRejectedError } from "./blink.server";
import { execute, queryOne, withTransaction } from "../db/index.server";
import { creditWallet, creditVault } from "./wallet.server";
import { requestPayment, disburseFunds, getLipilaStatus } from "./lipila.server";
import { assertLaunchFeature, getServerConfig } from "../config.server";
import { prepareWithdrawal, buildWithdrawalMeta } from "./withdrawal.service";
import { assertDailyWithdrawalAllowed, assertWithdrawalAllowed, assertWithdrawalAmountWithinLimit, getDepositLimit, getWithdrawalLimits } from "./withdrawal-policy.server";
import { assertTransactionAllowed } from "./transaction-policy.server";
import { assertOperationsOpen } from "./operations.server";

async function satsToZmw(amountSats: number): Promise<number> {
  const row = await queryOne<{ price_zmw: string }>(
    `SELECT price_zmw FROM btc_prices ORDER BY fetched_at DESC LIMIT 1`
  );
  const priceZmw = row ? Number(row.price_zmw) : 105_000 * 27.5;
  return (amountSats / 100_000_000) * priceZmw;
}

async function zmwToSats(amountZmw: number): Promise<number> {
  const row = await queryOne<{ price_zmw: string }>(
    `SELECT price_zmw FROM btc_prices ORDER BY fetched_at DESC LIMIT 1`
  );
  const priceZmw = row ? Number(row.price_zmw) : 105_000 * 27.5;
  return Math.floor((amountZmw / priceZmw) * 100_000_000);
}

export const createInvoice = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    token: z.string(),
    amountSats: z.number().int().positive(),
    memo: z.string().optional(),
    vaultId: z.string().optional(),
  }))
  .handler(async ({ data }) => {
    const payload = await verifyToken(data.token);
    if (!payload) throw new Error("Unauthorized");
    assertLaunchFeature("public_deposits");
    await assertOperationsOpen();
    const depositLimit = getDepositLimit();
    if (depositLimit !== null && data.amountSats > depositLimit) throw new Error(`Maximum pilot deposit is ${depositLimit.toLocaleString()} sats.`);
    await assertTransactionAllowed(payload.sub, data.amountSats);
    return createLightningInvoice(payload.sub, data.amountSats, data.memo, data.vaultId);
  });

function isLightningAddress(s: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.trim());
}

function withdrawalKey(userId: string, method: string, destination: string, amountSats: number, supplied?: string): string {
  return supplied?.trim() || createHash("sha256").update(`${userId}:${method}:${destination}:${amountSats}`).digest("hex");
}

export const sendPayment = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    token: z.string(),
    paymentRequest: z.string(),
    amountSats: z.number().int().positive(),
    idempotencyKey: z.string().min(8).max(128).optional(),
  }))
  .handler(async ({ data }) => {
    const payload = await verifyToken(data.token);
    if (!payload) throw new Error("Unauthorized");
    assertLaunchFeature("public_withdrawals");
    await assertOperationsOpen();
    const blinkConfig = getServerConfig();
    if (!blinkConfig.mockBlink && !blinkConfig.blinkApiKey) throw new Error("Lightning withdrawals are not configured on this server.");

    const destination = data.paymentRequest.trim();
    const isLnAddress = isLightningAddress(destination);
    const isInvoice = destination.toLowerCase().startsWith("lnbc") ||
                      destination.toLowerCase().startsWith("lntb") ||
                      destination.toLowerCase().startsWith("lnurl");

    if (!isLnAddress && !isInvoice) {
      throw new Error("Invalid Lightning invoice or address");
    }
    await assertTransactionAllowed(payload.sub, data.amountSats);
    const { perTransaction, daily } = getWithdrawalLimits();
    assertWithdrawalAmountWithinLimit(data.amountSats, perTransaction);
    const idempotencyKey = withdrawalKey(payload.sub, "lightning", destination, data.amountSats, data.idempotencyKey);
    const existing = await queryOne<{ id: string; status: string; amount_sats: string }>(
      `SELECT id, status, amount_sats FROM transactions WHERE user_id=$1 AND idempotency_key=$2`,
      [payload.sub, idempotencyKey]
    );
    if (existing) return { success: ["completed", "confirmed", "reconciled"].includes(existing.status), status: existing.status, transactionId: existing.id };

    const reservation = await withTransaction(async (db) => {
      const row = await db.queryOne<{ available_sats: string }>(
        `SELECT available_sats FROM wallets WHERE user_id=$1 FOR UPDATE`,
        [payload.sub]
      );
      if (!row || Number(row.available_sats) < data.amountSats) {
        throw new Error("Insufficient balance");
      }
      await assertDailyWithdrawalAllowed(payload.sub, data.amountSats, daily, db.queryOne);

      const sentinel = await db.queryOne<{ id: string }>(
        `INSERT INTO transactions(user_id, type, amount_sats, status, method, provider, idempotency_key, metadata)
         VALUES($1,'withdraw',$2,'processing','lightning','blink',$3,$4)
         ON CONFLICT (user_id, idempotency_key) WHERE type IN ('withdraw','send') DO NOTHING RETURNING id`,
        [payload.sub, data.amountSats, idempotencyKey, JSON.stringify({ channel: "lightning", destination })]
      );

      if (!sentinel) {
        const existing = await db.queryOne<{ id: string }>(
          `SELECT id FROM transactions WHERE user_id=$1 AND idempotency_key=$2 FOR UPDATE`,
          [payload.sub, idempotencyKey]
        );
        if (!existing) throw new Error("Unable to reserve withdrawal");
        return { id: existing.id, created: false };
      }

      await db.execute(
        `UPDATE wallets SET available_sats=available_sats-$1, updated_at=NOW() WHERE user_id=$2`,
        [data.amountSats, payload.sub]
      );

      return { id: sentinel.id, created: true };
    });
    if (!reservation.created) {
      const existing = await queryOne<{ id: string; status: string }>(`SELECT id, status FROM transactions WHERE id=$1`, [reservation.id]);
      return { success: ["completed", "confirmed", "reconciled"].includes(existing?.status ?? ""), status: existing?.status ?? "unknown", transactionId: reservation.id };
    }
    const sentinelId = reservation.id;

    try {
      const prep = await prepareWithdrawal(payload.sub, data.amountSats);

      let result: { success: boolean; status: "SUCCESS" | "PENDING" };
      if (isLnAddress) {
        result = await payLightningAddress(payload.sub, destination, data.amountSats, sentinelId);
      } else {
        result = await payLightningInvoice(payload.sub, destination, data.amountSats, sentinelId);
      }

      const statusLabel = result.status === "PENDING" ? "Lightning · pending confirmation" : "Lightning · confirmed";
      const meta = buildWithdrawalMeta({ channel: "lightning", destination }, prep);

      await execute(
        `INSERT INTO activity_logs(user_id, action, title, meta) VALUES($1,'withdraw',$2,$3)`,
        [payload.sub, `Sent ${data.amountSats.toLocaleString()} sats`, statusLabel]
      );
      await execute(
        `INSERT INTO notifications(user_id, kind, title, body) VALUES($1,'withdraw',$2,$3)`,
        [payload.sub, "Lightning payment sent",
         `${data.amountSats.toLocaleString()} sats sent${result.status === "PENDING" ? " (confirming…)" : ""}`]
      );
      await execute(
        `UPDATE transactions SET metadata=COALESCE(metadata,'{}')::jsonb || $1::jsonb WHERE id=$2`,
        [meta, sentinelId]
      );

      return { ...result, transactionId: sentinelId, treasuryMode: prep.treasuryMode };
    } catch (err) {
      if (err instanceof ProviderRejectedError) {
        await withTransaction(async (db) => {
          await db.execute(`UPDATE wallets SET available_sats=available_sats+$1, updated_at=NOW() WHERE user_id=$2`, [data.amountSats, payload.sub]);
          await db.execute(`UPDATE transactions SET status='failed', metadata=COALESCE(metadata,'{}')::jsonb || $1::jsonb, updated_at=NOW() WHERE id=$2 AND status IN ('processing','pending')`, [JSON.stringify({ outcome: "provider_rejected", error: err.message }), sentinelId]);
        });
      } else {
        await execute(
          `UPDATE transactions SET status='unknown', metadata=COALESCE(metadata,'{}')::jsonb || $1::jsonb, updated_at=NOW() WHERE id=$2 AND status IN ('processing','pending')`,
          [JSON.stringify({ outcome: "ambiguous", error: String(err) }), sentinelId]
        );
      }
      throw err;
    }
  });

export const estimateOnChainFee = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    token: z.string(),
    address: z.string(),
    amountSats: z.number().int().positive(),
  }))
  .handler(async ({ data }) => {
    const payload = await verifyToken(data.token);
    if (!payload) throw new Error("Unauthorized");
    await assertOperationsOpen();
    await assertTransactionAllowed(payload.sub, data.amountSats);
    const { perTransaction, daily } = getWithdrawalLimits();
    assertWithdrawalAmountWithinLimit(data.amountSats, perTransaction);
    const fee = await getOnChainFee(data.address, data.amountSats);
    return { feeSats: fee };
  });

export const sendOnChainPayment = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    token: z.string(),
    address: z.string(),
    amountSats: z.number().int().positive(),
    idempotencyKey: z.string().min(8).max(128).optional(),
  }))
  .handler(async ({ data }) => {
    const payload = await verifyToken(data.token);
    if (!payload) throw new Error("Unauthorized");
    assertLaunchFeature("public_withdrawals");
    await assertOperationsOpen();
    const blinkConfig = getServerConfig();
    if (!blinkConfig.mockBlink && !blinkConfig.blinkApiKey) throw new Error("On-chain withdrawals are not configured on this server.");
    const { daily } = getWithdrawalLimits();
    const idempotencyKey = withdrawalKey(payload.sub, "onchain", data.address.trim(), data.amountSats, data.idempotencyKey);
    const existing = await queryOne<{ id: string; status: string }>(
      `SELECT id, status FROM transactions WHERE user_id=$1 AND idempotency_key=$2`, [payload.sub, idempotencyKey]
    );
    if (existing) return { success: ["completed", "confirmed", "reconciled"].includes(existing.status), status: existing.status, transactionId: existing.id };

    const reservation = await withTransaction(async (db) => {
      const row = await db.queryOne<{ available_sats: string }>(
        `SELECT available_sats FROM wallets WHERE user_id=$1 FOR UPDATE`,
        [payload.sub]
      );
      if (!row || Number(row.available_sats) < data.amountSats) {
        throw new Error("Insufficient balance");
      }
      await assertDailyWithdrawalAllowed(payload.sub, data.amountSats, daily, db.queryOne);

      const sentinel = await db.queryOne<{ id: string }>(
        `INSERT INTO transactions(user_id, type, amount_sats, status, method, provider, idempotency_key, metadata)
         VALUES($1,'withdraw',$2,'processing','onchain','blink',$3,$4)
         ON CONFLICT (user_id, idempotency_key) WHERE type IN ('withdraw','send') DO NOTHING RETURNING id`,
        [payload.sub, data.amountSats, idempotencyKey, JSON.stringify({ channel: "onchain", address: data.address.trim() })]
      );

      if (!sentinel) {
        const existing = await db.queryOne<{ id: string }>(`SELECT id FROM transactions WHERE user_id=$1 AND idempotency_key=$2 FOR UPDATE`, [payload.sub, idempotencyKey]);
        if (!existing) throw new Error("Unable to reserve withdrawal");
        return { id: existing.id, created: false };
      }

      await db.execute(
        `UPDATE wallets SET available_sats=available_sats-$1, updated_at=NOW() WHERE user_id=$2`,
        [data.amountSats, payload.sub]
      );

      return { id: sentinel.id, created: true };
    });
    if (!reservation.created) {
      const existing = await queryOne<{ id: string; status: string }>(`SELECT id, status FROM transactions WHERE id=$1`, [reservation.id]);
      return { success: ["completed", "confirmed", "reconciled"].includes(existing?.status ?? ""), status: existing?.status ?? "unknown", transactionId: reservation.id };
    }
    const sentinelId = reservation.id;

    try {
      const prep = await prepareWithdrawal(payload.sub, data.amountSats);
      const result = await payOnChain(payload.sub, data.address, data.amountSats, sentinelId);

      const statusLabel = result.status === "PENDING" ? "On-chain · confirming (~10 min)" : "On-chain · confirmed";
      const meta = buildWithdrawalMeta({ channel: "onchain", address: data.address }, prep);

      await execute(
        `INSERT INTO activity_logs(user_id, action, title, meta) VALUES($1,'withdraw',$2,$3)`,
        [payload.sub, `Sent ${data.amountSats.toLocaleString()} sats`, statusLabel]
      );
      await execute(
        `INSERT INTO notifications(user_id, kind, title, body) VALUES($1,'withdraw',$2,$3)`,
        [payload.sub, "On-chain payment sent",
         `${data.amountSats.toLocaleString()} sats sent to ${data.address.slice(0, 12)}…`]
      );
      await execute(
        `UPDATE transactions SET metadata=COALESCE(metadata,'{}')::jsonb || $1::jsonb WHERE id=$2`,
        [meta, sentinelId]
      );

      return { ...result, transactionId: sentinelId, treasuryMode: prep.treasuryMode };
    } catch (err) {
      if (err instanceof ProviderRejectedError) {
        await withTransaction(async (db) => {
          await db.execute(`UPDATE wallets SET available_sats=available_sats+$1, updated_at=NOW() WHERE user_id=$2`, [data.amountSats, payload.sub]);
          await db.execute(`UPDATE transactions SET status='failed', metadata=COALESCE(metadata,'{}')::jsonb || $1::jsonb, updated_at=NOW() WHERE id=$2 AND status IN ('processing','pending')`, [JSON.stringify({ outcome: "provider_rejected", error: err.message }), sentinelId]);
        });
      } else {
        await execute(
          `UPDATE transactions SET status='unknown', metadata=COALESCE(metadata,'{}')::jsonb || $1::jsonb, updated_at=NOW() WHERE id=$2 AND status IN ('processing','pending')`,
          [JSON.stringify({ outcome: "ambiguous", error: String(err) }), sentinelId]
        );
      }
      throw err;
    }
  });

export const checkInvoiceStatus = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    token: z.string(),
    paymentHash: z.string(),
  }))
  .handler(async ({ data }) => {
    const payload = await verifyToken(data.token);
    if (!payload) throw new Error("Unauthorized");

    const tx = await queryOne<{ id: string; status: string; amount_sats: string; lightning_invoice: string; vault_id: string | null }>(
      `SELECT id, status, amount_sats, lightning_invoice, vault_id FROM transactions
       WHERE lightning_payment_hash=$1 AND user_id=$2 LIMIT 1`,
      [data.paymentHash, payload.sub]
    );

    if (!tx) return { status: "pending" as const, amountSats: 0 };

    if (tx.status !== "pending") {
      return {
        status: tx.status as "confirmed" | "failed",
        amountSats: Number(tx.amount_sats),
      };
    }

    const blinkStatus = await getLightningInvoiceStatus(tx.lightning_invoice);

    if (blinkStatus === "PAID") {
      const amountSats = Number(tx.amount_sats);
      await execute(`UPDATE transactions SET status='confirmed', updated_at=NOW() WHERE id=$1`, [tx.id]);

      if (tx.vault_id) {
        await creditVault(payload.sub, tx.vault_id, amountSats);
        await execute(
          `INSERT INTO activity_logs(user_id, action, title, meta) VALUES($1,'vault_deposit',$2,$3)`,
          [payload.sub, `Added ${amountSats.toLocaleString()} sats to vault`, "Lightning vault deposit confirmed"]
        );
      } else {
        await creditWallet(payload.sub, amountSats);
        await execute(
          `INSERT INTO activity_logs(user_id, action, title, meta) VALUES($1,'deposit',$2,$3)`,
          [payload.sub, `Added ${amountSats.toLocaleString()} sats`, "Lightning deposit confirmed"]
        );
      }
      await execute(
        `INSERT INTO notifications(user_id, kind, title, body) VALUES($1,'deposit',$2,$3)`,
        [payload.sub, "Lightning deposit confirmed",
         `Your deposit of ${Number(tx.amount_sats).toLocaleString()} sats has arrived.`]
      );
      return { status: "confirmed" as const, amountSats };
    }

    if (blinkStatus === "EXPIRED") {
      await execute(`UPDATE transactions SET status='failed', updated_at=NOW() WHERE id=$1`, [tx.id]);
      return { status: "failed" as const, amountSats: Number(tx.amount_sats) };
    }

    return { status: "pending" as const, amountSats: Number(tx.amount_sats) };
  });

export const confirmMockInvoice = createServerFn({ method: "POST" })
  .inputValidator(z.object({ token: z.string(), paymentHash: z.string() }))
  .handler(async ({ data }) => {
    const payload = await verifyToken(data.token);
    if (!payload) throw new Error("Unauthorized");

    const config = getServerConfig();
    if (!config.mockBlink || config.isProduction) {
      throw new Error("Mock payments are not available.");
    }

    await confirmMockPayment(data.paymentHash);
    return { ok: true };
  });

export const mobileMoneyPayout = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    token: z.string(),
    phone: z.string(),
    amountSats: z.number().int().positive(),
    provider: z.enum(["airtel", "mtn", "zamtel"]),
    fullName: z.string().optional(),
    idempotencyKey: z.string().min(8).max(128).optional(),
  }))
  .handler(async ({ data }) => {
    const payload = await verifyToken(data.token);
    if (!payload) throw new Error("Unauthorized");
    await assertOperationsOpen();
    const providerConfig = getServerConfig();
    if (!providerConfig.mockLipila && !providerConfig.lipilaApiKey) throw new Error("Mobile Money withdrawals are not configured on this server.");
    await assertTransactionAllowed(payload.sub, data.amountSats);
    const { perTransaction, daily } = getWithdrawalLimits();
    assertWithdrawalAmountWithinLimit(data.amountSats, perTransaction);
    const idempotencyKey = withdrawalKey(payload.sub, "mobile_money", `${data.provider}:${data.phone.trim()}`, data.amountSats, data.idempotencyKey);
    const existing = await queryOne<{ id: string; status: string }>(
      `SELECT id, status FROM transactions WHERE user_id=$1 AND idempotency_key=$2`,
      [payload.sub, idempotencyKey]
    );
    if (existing) return { ok: true, transactionId: existing.id, status: existing.status, pending: !["completed", "confirmed", "failed"].includes(existing.status) };

    const priceZmwRow = await queryOne<{ price_zmw: string; price_usd: string }>(
      `SELECT price_zmw, price_usd FROM btc_prices ORDER BY fetched_at DESC LIMIT 1`
    );
    const priceZmw = priceZmwRow ? Number(priceZmwRow.price_zmw) : 105_000 * 27.5;
    const priceUsd = priceZmwRow ? Number(priceZmwRow.price_usd) : 105_000;

    const reservation = await withTransaction(async (db) => {
      const row = await db.queryOne<{ available_sats: string }>(
        `SELECT available_sats FROM wallets WHERE user_id=$1 FOR UPDATE`,
        [payload.sub]
      );
      if (!row || Number(row.available_sats) < data.amountSats) {
        throw new Error("Insufficient balance");
      }
      await assertDailyWithdrawalAllowed(payload.sub, data.amountSats, daily, db.queryOne);

      const sentinel = await db.queryOne<{ id: string }>(
        `INSERT INTO transactions(user_id, type, amount_sats, status, method, provider, idempotency_key, source_wallet, destination_wallet, exchange_rate_zmw, exchange_rate_usd, metadata)
         VALUES($1,'send',$2,'processing','mobile_money','lipila',$3,$4,$5,$6)
         ON CONFLICT (user_id, idempotency_key) WHERE type IN ('withdraw','send') DO NOTHING RETURNING id`,
        [payload.sub, data.amountSats, idempotencyKey, priceZmw, priceUsd, JSON.stringify({ provider: data.provider, phone: data.phone })]
      );

      if (!sentinel) {
        const existing = await db.queryOne<{ id: string }>(`SELECT id FROM transactions WHERE user_id=$1 AND idempotency_key=$2 FOR UPDATE`, [payload.sub, idempotencyKey]);
        if (!existing) throw new Error("Unable to reserve withdrawal");
        return { id: existing.id, created: false };
      }

      await db.execute(
        `UPDATE wallets SET available_sats=available_sats-$1, updated_at=NOW() WHERE user_id=$2`,
        [data.amountSats, payload.sub]
      );

      return { id: sentinel.id, created: true };
    });
    if (!reservation.created) {
      const existing = await queryOne<{ id: string; status: string }>(`SELECT id, status FROM transactions WHERE id=$1`, [reservation.id]);
      return { ok: true, transactionId: reservation.id, status: existing?.status ?? "unknown", pending: !["completed", "confirmed", "failed"].includes(existing?.status ?? "") };
    }
    const sentinelId = reservation.id;

    const config = getServerConfig();
    const { getTreasuryState } = await import("./treasury.server");
    const { transferMainToReserve } = await import("./reserve.server");
    const treasuryState = await getTreasuryState().catch(() => null);
    const treasuryMode = treasuryState?.current_mode ?? "btc";

    let mainToReserveCompleted = false;
    let providerAttempted = false;
    try {
      if (config.mockLipila) {
        await execute(
          `UPDATE transactions SET status='confirmed', metadata=$1, updated_at=NOW() WHERE id=$2`,
          [JSON.stringify({ provider: data.provider, phone: data.phone, mock: true, treasury_mode: treasuryMode }), sentinelId]
        );
        await execute(
          `INSERT INTO activity_logs(user_id, action, title, meta) VALUES($1,'withdraw',$2,$3)`,
          [payload.sub, `Sent ${data.amountSats.toLocaleString()} sats`,
           `Mobile Money · ${data.provider.toUpperCase()}`]
        );
        return { ok: true, mock: true };
      }

      const amountZmw = (data.amountSats / 100_000_000) * priceZmw;
      const externalId = `ustack-payout-${Date.now()}-${payload.sub.slice(0, 8)}`;

      // Step 1: Move sats from Main wallet → Reserve wallet on Blink
      await transferMainToReserve(
        data.amountSats,
        `MoMo withdrawal for user ${payload.sub.slice(0, 8)}`,
        sentinelId,
        priceZmw,
        priceUsd
      );
      mainToReserveCompleted = true;

      // Step 2: Disburse ZMW to user via Lipila
      providerAttempted = true;
      const result = await disburseFunds({
        phone: data.phone,
        amountZmw,
        externalId,
        narration: `UStack payout · ${data.provider.toUpperCase()}`,
        fullName: data.fullName,
      });

      // Stay PENDING — finalized to confirmed/failed when Lipila webhook arrives
      await execute(
        `UPDATE transactions SET status='pending', external_id=$1,
         metadata=$2, updated_at=NOW() WHERE id=$3`,
        [externalId, JSON.stringify({
          provider: data.provider, phone: data.phone, amountZmw,
          lipilaTransactionId: result.transactionId, externalId, treasury_mode: treasuryMode,
        }), sentinelId]
      );
      await execute(
        `INSERT INTO activity_logs(user_id, action, title, meta) VALUES($1,'withdraw_pending',$2,$3)`,
        [payload.sub, `Sending ${data.amountSats.toLocaleString()} sats`,
         `Mobile Money · ${data.provider.toUpperCase()} · K${amountZmw.toFixed(2)} — awaiting confirmation`]
      );
      return { ok: true, transactionId: result.transactionId, amountZmw, pending: true };
    } catch (err) {
      if (providerAttempted) {
        await execute(
          `UPDATE transactions SET status='unknown', metadata=COALESCE(metadata,'{}')::jsonb || $1::jsonb, updated_at=NOW() WHERE id=$2`,
          [JSON.stringify({ outcome: "ambiguous", error: String(err) }), sentinelId]
        );
        throw err;
      }
      // Only attempt Reserve→Main reversal if Main→Reserve succeeded before a definitive failure.
      if (mainToReserveCompleted) {
        try {
          const { transferReserveToMain } = await import("./reserve.server");
          await transferReserveToMain(
            data.amountSats,
            `Compensating reversal for failed MoMo payout (tx ${sentinelId})`,
            sentinelId
          );
        } catch (reverseErr) {
          // Log treasury drift — manual reconciliation required if this fires
          console.error("[mobileMoneyPayout] Compensating reversal failed:", reverseErr);
          await execute(
            `INSERT INTO activity_logs(user_id, action, title, meta)
             VALUES($1,'treasury_drift','Treasury Drift Alert',$2)`,
            [payload.sub, JSON.stringify({
              reason: "Reserve→Main reversal failed after payout error",
              tx_id: sentinelId,
              amount_sats: data.amountSats,
              original_error: String(err),
              reversal_error: String(reverseErr),
            })]
          );
        }
      }
      await withTransaction(async (db) => {
        await db.execute(
          `UPDATE wallets SET available_sats=available_sats+$1, updated_at=NOW() WHERE user_id=$2`,
          [data.amountSats, payload.sub]
        );
        await db.execute(
          `UPDATE transactions SET status='failed', updated_at=NOW() WHERE id=$1`,
          [sentinelId]
        );
      });
      throw err;
    }
  });

export const mobileMoneySend = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    token: z.string(),
    phone: z.string(),
    amountSats: z.number().int().positive(),
    provider: z.enum(["airtel", "mtn", "zamtel"]),
    vaultId: z.string().optional(),
  }))
  .handler(async ({ data }) => {
    const payload = await verifyToken(data.token);
    if (!payload) throw new Error("Unauthorized");
    assertLaunchFeature("public_deposits");
    const depositLimit = getDepositLimit();
    if (depositLimit !== null && data.amountSats > depositLimit) throw new Error(`Maximum pilot deposit is ${depositLimit.toLocaleString()} sats.`);

    const normalizedPhone = data.phone.trim().replace(/\s+/g, "");
    const config = getServerConfig();

    if (config.mockLipila) {
      await execute(
        `INSERT INTO transactions(user_id, type, amount_sats, status, method, metadata, vault_id)
         VALUES($1,'deposit',$2,'confirmed','mobile_money',$3,$4)`,
        [payload.sub, data.amountSats,
         JSON.stringify({ provider: data.provider, phone: normalizedPhone, mock: true }),
         data.vaultId ?? null]
      );
      if (data.vaultId) {
        await creditVault(payload.sub, data.vaultId, data.amountSats);
      } else {
        await creditWallet(payload.sub, data.amountSats);
      }
      await execute(
        `INSERT INTO activity_logs(user_id, action, title, meta) VALUES($1,$2,$3,$4)`,
        [payload.sub,
         data.vaultId ? "vault_deposit" : "deposit",
         `Added ${data.amountSats.toLocaleString()} sats`,
         `Mobile Money · ${data.provider.toUpperCase()}`]
      );
      return { ok: true, mock: true, amountSats: data.amountSats, pending: false };
    }

    const priceRow = await queryOne<{ price_zmw: string; price_usd: string }>(
      `SELECT price_zmw, price_usd FROM btc_prices ORDER BY fetched_at DESC LIMIT 1`
    );
    const priceZmw = priceRow ? Number(priceRow.price_zmw) : 105_000 * 27.5;
    const priceUsd = priceRow ? Number(priceRow.price_usd) : 105_000;
    const amountZmw = (data.amountSats / 100_000_000) * priceZmw;
    const externalId = `ustack-deposit-${Date.now()}-${payload.sub.slice(0, 8)}`;

    const txRow = await queryOne<{ id: string }>(
      `INSERT INTO transactions(user_id, type, amount_sats, status, method, metadata, vault_id, source_wallet, destination_wallet, exchange_rate_zmw, exchange_rate_usd, external_id)
       VALUES($1,'deposit',$2,'pending','mobile_money',$3,$4,'reserve','main',$5,$6,$7) RETURNING id`,
      [payload.sub, data.amountSats,
       JSON.stringify({ provider: data.provider, phone: normalizedPhone, amountZmw, externalId }),
       data.vaultId ?? null, priceZmw, priceUsd, externalId]
    );

    const result = await requestPayment({
      phone: normalizedPhone,
      amountZmw,
      externalId,
      narration: `UStack BTC savings deposit · K${amountZmw.toFixed(2)}`,
    });

    await execute(
      `UPDATE transactions SET metadata=metadata || $1::jsonb WHERE id=$2`,
      [JSON.stringify({ lipilaTransactionId: result.transactionId }), txRow?.id]
    );

    return {
      ok: true, mock: false, pending: true,
      amountSats: data.amountSats, amountZmw,
      transactionId: result.transactionId,
      message: result.message,
    };
  });

export const checkMomoStatus = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    token: z.string(),
    lipilaTransactionId: z.string(),
  }))
  .handler(async ({ data }) => {
    const payload = await verifyToken(data.token);
    if (!payload) throw new Error("Unauthorized");

    const config = getServerConfig();
    if (config.mockLipila) return { status: "SUCCESS" as const };

    const status = await getLipilaStatus(data.lipilaTransactionId);

    // Note: ledger crediting is handled exclusively by the Lipila webhook handler.
    // checkMomoStatus is only used for frontend polling to return the current status.
    return { status: status.status };
  });
