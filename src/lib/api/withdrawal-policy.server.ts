import { queryOne } from "../db/index.server";
import { assertTransactionAllowed } from "./transaction-policy.server";
import { getLaunchConfig } from "../config.server";

export function configuredLimit(name: string, fallback: number): number {
  const value = Number(process.env[name] ?? fallback);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

export function getWithdrawalLimits() {
  const pilot = getLaunchConfig().isPilot;
  return {
    perTransaction: configuredLimit("MAX_WITHDRAWAL_SATS", pilot ? 50_000 : 1_000_000),
    daily: configuredLimit("DAILY_WITHDRAWAL_LIMIT_SATS", pilot ? 100_000 : 2_000_000),
  };
}

export function getDepositLimit(): number | null {
  const pilot = getLaunchConfig().isPilot;
  const configured = process.env.MAX_DEPOSIT_SATS;
  if (configured !== undefined) return configuredLimit("MAX_DEPOSIT_SATS", pilot ? 100_000 : 1_000_000);
  return pilot ? 100_000 : null;
}

export function assertWithdrawalAmountWithinLimit(amountSats: number, perTransaction: number): void {
  if (!Number.isSafeInteger(amountSats) || amountSats < 1) {
    throw new Error("Withdrawal amount must be a positive whole number of sats.");
  }
  if (amountSats > perTransaction) {
    throw new Error(`Maximum withdrawal is ${perTransaction.toLocaleString()} sats per transaction.`);
  }
}

export async function assertDailyWithdrawalAllowed(
  userId: string,
  amountSats: number,
  daily: number,
  readTotal: (sql: string, params?: unknown[]) => Promise<{ total: string } | null> = queryOne,
): Promise<void> {
  const row = await readTotal(
    `SELECT COALESCE(SUM(amount_sats), 0) AS total
     FROM transactions
     WHERE user_id=$1 AND type IN ('withdraw','send')
      AND status IN ('initiated','processing','pending','unknown','completed','confirmed','reconciled')
       AND created_at >= CURRENT_DATE`,
    [userId]
  );
  const used = Number(row?.total ?? 0);
  if (used + amountSats > daily) throw new Error(`Daily withdrawal limit is ${daily.toLocaleString()} sats.`);
}

export async function assertWithdrawalAllowed(userId: string, amountSats: number): Promise<void> {
  await assertTransactionAllowed(userId, amountSats);
  const { perTransaction, daily } = getWithdrawalLimits();
  assertWithdrawalAmountWithinLimit(amountSats, perTransaction);
  await assertDailyWithdrawalAllowed(userId, amountSats, daily);
}