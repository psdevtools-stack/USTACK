import { execute, queryOne } from "../db/index.server";

export async function creditWallet(userId: string, amountSats: number): Promise<void> {
  await execute(
    `UPDATE wallets SET available_sats = available_sats + $1, updated_at = NOW() WHERE user_id = $2`,
    [amountSats, userId],
  );
}

export async function creditVault(userId: string, vaultId: string, amountSats: number): Promise<void> {
  await execute(
    `UPDATE wallets SET vault_sats = vault_sats + $1, updated_at = NOW() WHERE user_id = $2`,
    [amountSats, userId],
  );
  await execute(
    `UPDATE vaults SET current_sats = current_sats + $1,
     last_deposit_at = NOW(),
     streak_days = CASE WHEN last_deposit_at > NOW() - INTERVAL '48 hours' THEN streak_days + 1 ELSE 1 END,
     updated_at = NOW()
     WHERE id = $2 AND user_id = $3 AND status = 'active'`,
    [amountSats, vaultId, userId],
  );
}

export async function lockIntoVault(userId: string, amountSats: number): Promise<void> {
  const wallet = await queryOne<{ available_sats: string }>(
    `SELECT available_sats FROM wallets WHERE user_id=$1 FOR UPDATE`,
    [userId],
  );
  if (!wallet || Number(wallet.available_sats) < amountSats) {
    throw new Error("Insufficient available balance.");
  }
  await execute(
    `UPDATE wallets SET available_sats = available_sats - $1, vault_sats = vault_sats + $1, updated_at = NOW() WHERE user_id = $2`,
    [amountSats, userId],
  );
}

export async function unlockFromVault(userId: string, amountSats: number): Promise<void> {
  await execute(
    `UPDATE wallets SET vault_sats = vault_sats - $1, available_sats = available_sats + $1, updated_at = NOW() WHERE user_id = $2`,
    [amountSats, userId],
  );
}
