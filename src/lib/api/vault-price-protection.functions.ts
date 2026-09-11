import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { execute, query, queryOne } from "../db/index.server";
import { verifyToken } from "../auth.server";
import { getTriggerPrice, type UserProtectionStatus } from "../priceshield/user-alerts";

const protectionInput = z.object({
  token: z.string(),
  vaultId: z.string(),
});

export interface VaultProtectionView {
  id?: string;
  enabled: boolean;
  thresholdType: string;
  thresholdPercent?: number | null;
  referencePriceUsd?: number | null;
  referenceTimestamp?: string | null;
  referencePriceSource?: string | null;
  status: UserProtectionStatus;
  lastTriggeredAt?: string | null;
}

async function requireVault(userId: string, vaultId: string) {
  const vault = await queryOne<{ id: string; name: string; current_sats: string }>(
    `SELECT id, name, current_sats FROM vaults WHERE id=$1 AND user_id=$2 AND status='active'`,
    [vaultId, userId]
  );
  if (!vault) throw new Error("Vault not found");
  return vault;
}

async function getValidatedReferencePrice() {
  const price = await queryOne<{ price_usd: string; fetched_at: string }>(
    `SELECT price_usd, fetched_at FROM btc_prices
     WHERE fetched_at > NOW() - INTERVAL '5 minutes'
     ORDER BY fetched_at DESC LIMIT 1`
  );
  const priceUsd = price ? Number(price.price_usd) : 0;
  if (!price || !Number.isFinite(priceUsd) || priceUsd <= 0 || !Number.isFinite(new Date(price.fetched_at).getTime())) {
    throw new Error("A recent validated Bitcoin price is unavailable");
  }
  return { priceUsd, timestamp: price.fetched_at, source: "CoinGecko" };
}

export const getVaultPriceProtection = createServerFn({ method: "POST" })
  .inputValidator(protectionInput)
  .handler(async ({ data }): Promise<VaultProtectionView> => {
    const payload = await verifyToken(data.token);
    if (!payload) throw new Error("Unauthorized");
    await requireVault(payload.sub, data.vaultId);
    const config = await queryOne<Record<string, unknown>>(
      `SELECT id, enabled, threshold_type, threshold_percent, reference_price_usd,
              reference_timestamp, reference_price_source, status, last_triggered_at
       FROM vault_price_protection WHERE vault_id=$1 AND user_id=$2`,
      [data.vaultId, payload.sub]
    );
    if (!config) return { enabled: false, thresholdType: "none", status: "DISABLED" };
    return {
      id: String(config.id),
      enabled: Boolean(config.enabled),
      thresholdType: String(config.threshold_type),
      thresholdPercent: config.threshold_percent ? Number(config.threshold_percent) : null,
      referencePriceUsd: config.reference_price_usd ? Number(config.reference_price_usd) : null,
      referenceTimestamp: config.reference_timestamp ? String(config.reference_timestamp) : null,
      referencePriceSource: config.reference_price_source ? String(config.reference_price_source) : null,
      status: String(config.status) as UserProtectionStatus,
      lastTriggeredAt: config.last_triggered_at ? String(config.last_triggered_at) : null,
    };
  });

export const updateVaultPriceProtection = createServerFn({ method: "POST" })
  .inputValidator(protectionInput.extend({ thresholdPercent: z.number().min(5).max(50).optional() }))
  .handler(async ({ data }) => {
    const payload = await verifyToken(data.token);
    if (!payload) throw new Error("Unauthorized");
    const vault = await requireVault(payload.sub, data.vaultId);

    if (data.thresholdPercent === undefined) {
      await execute(
        `INSERT INTO vault_price_protection(user_id, vault_id, enabled, threshold_type, status)
         VALUES($1,$2,false,'none','DISABLED')
         ON CONFLICT (vault_id) DO UPDATE SET enabled=false, threshold_type='none', status='DISABLED', updated_at=NOW()`,
        [payload.sub, data.vaultId]
      );
      await logProtection(payload.sub, "protection_disabled", vault.name, {});
      return { ok: true, enabled: false };
    }

    const reference = await getValidatedReferencePrice();
    const thresholdType = [5, 10, 20].includes(data.thresholdPercent) ? "preset" : "custom";
    await execute(
      `INSERT INTO vault_price_protection(
         user_id, vault_id, enabled, threshold_type, threshold_percent,
         reference_price_usd, reference_timestamp, reference_price_source, status
       ) VALUES($1,$2,true,$3,$4,$5,$6,$7,'ARMED')
       ON CONFLICT (vault_id) DO UPDATE SET
         user_id=$1, enabled=true, threshold_type=$3, threshold_percent=$4,
         reference_price_usd=$5, reference_timestamp=$6, reference_price_source=$7,
         status='ARMED', last_triggered_at=NULL, updated_at=NOW()`,
      [payload.sub, data.vaultId, thresholdType, data.thresholdPercent, reference.priceUsd, reference.timestamp, reference.source]
    );
    await logProtection(payload.sub, "protection_enabled", vault.name, { threshold_percent: data.thresholdPercent, reference_price_usd: reference.priceUsd });
    return { ok: true, enabled: true, referencePriceUsd: reference.priceUsd };
  });

export const resetVaultPriceProtection = createServerFn({ method: "POST" })
  .inputValidator(protectionInput)
  .handler(async ({ data }) => {
    const payload = await verifyToken(data.token);
    if (!payload) throw new Error("Unauthorized");
    const vault = await requireVault(payload.sub, data.vaultId);
    const reference = await getValidatedReferencePrice();
    const updated = await queryOne<{ threshold_percent: string }>(
      `UPDATE vault_price_protection SET reference_price_usd=$1, reference_timestamp=$2,
       reference_price_source=$3, status='ARMED', last_triggered_at=NULL, updated_at=NOW()
       WHERE vault_id=$4 AND user_id=$5 AND enabled=true
       RETURNING threshold_percent`,
      [reference.priceUsd, reference.timestamp, reference.source, data.vaultId, payload.sub]
    );
    if (!updated) throw new Error("Price alerts are not enabled for this vault");
    await logProtection(payload.sub, "protection_reference_reset", vault.name, { reference_price_usd: reference.priceUsd });
    return { ok: true, referencePriceUsd: reference.priceUsd };
  });

export const recordVaultProtectionDecision = createServerFn({ method: "POST" })
  .inputValidator(protectionInput.extend({ decision: z.enum(["keep", "switch_part", "switch_all"]) }))
  .handler(async ({ data }) => {
    const payload = await verifyToken(data.token);
    if (!payload) throw new Error("Unauthorized");
    const vault = await requireVault(payload.sub, data.vaultId);
    const action = data.decision === "keep" ? "DISMISSED" : "ACTION_PENDING";
    await execute(
      `UPDATE vault_price_protection SET status=$1, updated_at=NOW()
       WHERE vault_id=$2 AND user_id=$3 AND status IN ('TRIGGERED','ACTION_PENDING')`,
      [action, data.vaultId, payload.sub]
    );
    await logProtection(payload.sub, `protection_decision_${data.decision}`, vault.name, { execution_available: false });
    return { ok: true, executionAvailable: false };
  });

async function logProtection(userId: string, action: string, vaultName: string, meta: Record<string, unknown>) {
  await execute(
    `INSERT INTO activity_logs(user_id, action, title, meta) VALUES($1,$2,$3,$4::jsonb)`,
    [userId, action, `Price alert: ${vaultName}`, JSON.stringify(meta)]
  );
}

export { getTriggerPrice };