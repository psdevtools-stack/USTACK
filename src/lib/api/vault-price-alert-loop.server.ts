import { query, execute } from "../db/index.server";
import { evaluateUserProtection } from "../priceshield/user-alerts";

let started = false;

export async function evaluateVaultPriceAlerts(currentPriceUsd: number): Promise<void> {
  if (!Number.isFinite(currentPriceUsd) || currentPriceUsd <= 0) return;
  const configs = await query<{
    id: string; user_id: string; vault_id: string; threshold_percent: string;
    reference_price_usd: string; status: "ARMED" | string;
  }>(
    `SELECT id, user_id, vault_id, threshold_percent, reference_price_usd, status
     FROM vault_price_protection WHERE enabled=true AND status='ARMED'`
  );

  for (const config of configs) {
    const alert = evaluateUserProtection({
      enabled: true,
      thresholdPercent: Number(config.threshold_percent),
      referencePriceUsd: Number(config.reference_price_usd),
      status: "ARMED",
    }, currentPriceUsd);
    if (!alert) continue;

    const event = await query<{ id: string }>(
      `INSERT INTO vault_price_protection_events(
         protection_id, user_id, vault_id, reference_price_usd, trigger_price_usd,
         current_price_usd, threshold_percent, notification_sent_at
       ) VALUES($1,$2,$3,$4,$5,$6,$7,NOW())
       ON CONFLICT (protection_id) DO NOTHING RETURNING id`,
      [config.id, config.user_id, config.vault_id, config.reference_price_usd, alert.triggerPriceUsd, currentPriceUsd, config.threshold_percent]
    );
    if (event.length === 0) continue;

    await execute(
      `UPDATE vault_price_protection SET status='TRIGGERED', last_triggered_at=NOW(), updated_at=NOW() WHERE id=$1 AND status='ARMED'`,
      [config.id]
    );
    await execute(
      `INSERT INTO notifications(user_id, kind, title, body)
       VALUES($1,'price_protection','Bitcoin price alert',$2)`,
      [config.user_id, `Bitcoin has fallen ${Number(config.threshold_percent)}% from your protection reference. Would you like to review your protection options?`]
    );
    await execute(
      `INSERT INTO activity_logs(user_id, action, title, meta) VALUES($1,'protection_triggered','Bitcoin price alert',$2::jsonb)`,
      [config.user_id, JSON.stringify({ vault_id: config.vault_id, current_price_usd: currentPriceUsd, trigger_price_usd: alert.triggerPriceUsd })]
    );
  }
}

export function startVaultPriceAlertLoop() {
  if (started) return;
  started = true;
  const tick = async () => {
    const price = await query<{ price_usd: string; fetched_at: string }>(
      `SELECT price_usd, fetched_at FROM btc_prices
       WHERE fetched_at > NOW() - INTERVAL '5 minutes' ORDER BY fetched_at DESC LIMIT 1`
    );
    const row = price[0];
    const fetchedAt = row ? new Date(row.fetched_at).getTime() : 0;
    const currentPrice = row ? Number(row.price_usd) : 0;
    if (row && Number.isFinite(currentPrice) && currentPrice > 0 && Number.isFinite(fetchedAt)) {
      await evaluateVaultPriceAlerts(currentPrice);
    }
  };
  console.log("[vault-price-alerts] Starting — checking user alerts every 60s");
  tick().catch(console.error);
  setInterval(() => tick().catch(console.error), 60_000);
}