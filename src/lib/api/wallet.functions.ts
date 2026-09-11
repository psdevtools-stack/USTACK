import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { queryOne } from "../db/index.server";
import { verifyToken } from "../auth.server";

export const getWallet = createServerFn({ method: "POST" })
  .inputValidator(z.object({ token: z.string() }))
  .handler(async ({ data }) => {
    const payload = await verifyToken(data.token);
    if (!payload) throw new Error("Unauthorized");

    const wallet = await queryOne<{
      available_sats: string;
      vault_sats: string;
      locked_vault_sats: string;
      open_vault_sats: string;
      total_deposited: string;
    }>(
      `SELECT w.available_sats, w.vault_sats,
       COALESCE(SUM(CASE
         WHEN v.vault_type = 'hodl' AND v.locked_until > NOW() THEN v.current_sats
         WHEN v.vault_type = 'stack' AND v.current_sats < v.goal_sats THEN v.current_sats
         ELSE 0
       END), 0)::bigint AS locked_vault_sats,
       COALESCE(SUM(CASE
         WHEN v.vault_type = 'hodl' AND (v.locked_until IS NULL OR v.locked_until <= NOW()) THEN v.current_sats
         WHEN v.vault_type = 'stack' AND v.current_sats >= v.goal_sats THEN v.current_sats
         ELSE 0
       END), 0)::bigint AS open_vault_sats,
       COALESCE((
         SELECT SUM(amount_sats) FROM transactions
         WHERE user_id = $1 AND type = 'deposit' AND status = 'confirmed'
       ), 0)::bigint AS total_deposited
       FROM wallets w
       LEFT JOIN vaults v ON v.user_id = w.user_id AND v.status = 'active'
       WHERE w.user_id = $1
       GROUP BY w.available_sats, w.vault_sats`,
      [payload.sub]
    );
    if (!wallet) throw new Error("Wallet not found");

    return {
      availableSats: Number(wallet.available_sats),
      vaultSats: Number(wallet.vault_sats),
      lockedVaultSats: Number(wallet.locked_vault_sats),
      openVaultSats: Number(wallet.open_vault_sats),
      totalSats: Number(wallet.available_sats) + Number(wallet.vault_sats),
      totalDeposited: Number(wallet.total_deposited),
    };
  });
