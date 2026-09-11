import { queryOne } from "../db/index.server";

const DEFAULT_KYC_USD_CENTS = 60_000;
const DEFAULT_KYC_ZMW = 12_000;

function positiveNumber(name: string, fallback: number): number {
  const value = Number(process.env[name] ?? fallback);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export async function assertTransactionAllowed(userId: string, amountSats: number): Promise<void> {
  if (!Number.isSafeInteger(amountSats) || amountSats < 1) {
    throw new Error("Transaction amount must be a positive whole number of sats.");
  }

  const user = await queryOne<{ kyc_verified: boolean }>(
    `SELECT kyc_verified FROM users WHERE id=$1`, [userId]
  );
  if (user?.kyc_verified) return;

  const price = await queryOne<{ price_usd: string; price_zmw: string }>(
    `SELECT price_usd, price_zmw FROM btc_prices ORDER BY fetched_at DESC LIMIT 1`
  );
  const priceUsd = Number(price?.price_usd ?? 100_000);
  const priceZmw = Number(price?.price_zmw ?? priceUsd * 27.5);
  const amountUsdCents = (amountSats / 100_000_000) * priceUsd * 100;
  const amountZmw = (amountSats / 100_000_000) * priceZmw;
  const usdLimit = positiveNumber("KYC_TRANSACTION_LIMIT_USD_CENTS", DEFAULT_KYC_USD_CENTS);
  const zmwLimit = positiveNumber("KYC_TRANSACTION_LIMIT_ZMW", DEFAULT_KYC_ZMW);

  if (amountUsdCents > usdLimit || amountZmw > zmwLimit) {
    throw new Error(
      `Identity verification is required for transactions above $${(usdLimit / 100).toFixed(0)} or ${zmwLimit.toLocaleString()} ZMW.`
    );
  }
}