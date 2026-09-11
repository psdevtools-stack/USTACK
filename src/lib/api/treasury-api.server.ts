import { query, queryOne } from "../db/index.server";
import { getTreasuryBalances } from "./treasury.server";
import { getMainBalance, getReserveBalance } from "./reserve.server";
import { getServerConfig } from "../config.server";
import { verifyAdminRole, verifyAdminToken } from "../auth.server";
import { reconcileUnknownWithdrawal } from "./transaction-state.server";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
  });
}

async function adminAuthorized(request: Request): Promise<boolean> {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : auth;
  if (await verifyAdminToken(token)) return true;
  return !!process.env.ADMIN_TOKEN && token === process.env.ADMIN_TOKEN;
}

async function superAdminToken(request: Request): Promise<string | null> {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : auth;
  return (await verifyAdminRole(token)) === "super_admin" ? token : null;
}

function parseMetadata(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value || "{}"); } catch { return {}; }
}

async function handleStatus(): Promise<Response> {
  const [state, price] = await Promise.all([
    queryOne<{
      current_mode: string;
      auto_swap_enabled: boolean;
      reference_price_usd: string;
      protection_price_usd: string;
      pending_action: string | null;
      pending_started_at: string | null;
      last_transition_at: string | null;
      last_transition_price: string | null;
      operations_frozen: boolean;
    }>(`SELECT * FROM treasury_state ORDER BY id LIMIT 1`),
    queryOne<{ price_usd: string }>(
      `SELECT price_usd FROM btc_prices ORDER BY fetched_at DESC LIMIT 1`
    ),
  ]);

  const balances = await getTreasuryBalances().catch(() => ({ btcSats: 0, usdCents: 0 }));
  const currentPrice = price ? Number(price.price_usd) : null;
  const referencePrice = state ? Number(state.reference_price_usd) : null;
  const protectionPrice = state ? Number(state.protection_price_usd) : null;

  const dropPct =
    currentPrice && referencePrice
      ? Math.round(((currentPrice - referencePrice) / referencePrice) * 10000) / 100
      : null;

  let pendingSecondsRemaining: number | null = null;
  if (state?.pending_started_at) {
    const elapsed = Date.now() - new Date(state.pending_started_at).getTime();
    pendingSecondsRemaining = Math.max(0, Math.ceil((5 * 60 * 1000 - elapsed) / 1000));
  }

  return json({
    current_mode: state?.current_mode ?? "btc",
    auto_swap_enabled: state?.auto_swap_enabled ?? false,
    operations_frozen: state?.operations_frozen ?? false,
    reference_price_usd: referencePrice,
    protection_price_usd: protectionPrice,
    current_price_usd: currentPrice,
    drop_pct: dropPct,
    pending_action: state?.pending_action ?? null,
    pending_seconds_remaining: pendingSecondsRemaining,
    last_transition_at: state?.last_transition_at ?? null,
    last_transition_price: state?.last_transition_price
      ? Number(state.last_transition_price)
      : null,
    btc_sats: balances.btcSats,
    usd_cents: balances.usdCents,
    threshold_pct: 2,
  });
}

async function handleHistory(): Promise<Response> {
  const transitions = await query<{
    id: number;
    from_mode: string;
    to_mode: string;
    trigger_price: string;
    reference_price: string;
    blink_tx_id: string | null;
    created_at: string;
  }>(`SELECT * FROM treasury_transitions ORDER BY created_at DESC LIMIT 20`);

  return json({
    transitions: transitions.map((t) => ({
      id: t.id,
      from_mode: t.from_mode,
      to_mode: t.to_mode,
      trigger_price_usd: Number(t.trigger_price),
      reference_price_usd: Number(t.reference_price),
      blink_tx_id: t.blink_tx_id,
      created_at: t.created_at,
    })),
  });
}

async function handleDashboard(request: Request): Promise<Response> {
  const config = getServerConfig();
  if (!(await adminAuthorized(request))) return json({ error: "Unauthorized" }, 401);

  const [mainBalance, reserveBalance, liabilitiesRow, pendingDeposits, pendingWithdrawals, recentTransfers, users, transactions, auditLogs, treasury, vaults] = await Promise.all([
    getMainBalance().catch(() => null),
    getReserveBalance().catch(() => null),
    queryOne<{ total_sats: string }>(`SELECT COALESCE(SUM(available_sats + vault_sats), 0) AS total_sats FROM wallets`),
    query(`SELECT id, user_id, amount_sats, metadata, created_at, external_id, exchange_rate_zmw
           FROM transactions WHERE method='mobile_money' AND type='deposit' AND status='pending'
           ORDER BY created_at DESC LIMIT 50`),
    query(`SELECT id, user_id, amount_sats, metadata, created_at, external_id, exchange_rate_zmw
           FROM transactions WHERE method='mobile_money' AND type='send' AND status='pending'
           ORDER BY created_at DESC LIMIT 50`),
    query(`SELECT id, from_wallet, to_wallet, amount_sats, reason, blink_tx_id, transaction_id, created_at
           FROM wallet_transfers ORDER BY created_at DESC LIMIT 20`),
        query(`SELECT u.id, u.username, u.email, u.account_status, u.kyc_verified, u.kyc_verified_at,
            u.created_at, u.updated_at, COALESCE(w.available_sats,0) AS available_sats,
            COALESCE(w.vault_sats,0) AS vault_sats,
            (SELECT MAX(created_at) FROM activity_logs a WHERE a.user_id=u.id) AS last_activity
          FROM users u LEFT JOIN wallets w ON w.user_id=u.id ORDER BY u.created_at DESC LIMIT 100`),
        query(`SELECT t.id, t.user_id, t.type, t.amount_sats, t.status, t.method, t.created_at,
            t.updated_at, t.external_id, t.metadata
          FROM transactions t ORDER BY t.created_at DESC LIMIT 100`),
        query(`SELECT id, user_id, action, title, meta, created_at FROM activity_logs
          ORDER BY created_at DESC LIMIT 100`),
        query(`SELECT current_mode, auto_swap_enabled, operations_frozen, reference_price_usd, protection_price_usd,
          pending_action, pending_started_at, last_transition_at, last_transition_price
          FROM treasury_state ORDER BY id LIMIT 1`),
            query(`SELECT v.id, v.user_id, v.name, v.vault_type, v.goal_sats, v.current_sats,
                v.locked_until, v.withdrawal_penalty_pct, v.status, v.created_at,
                u.username
              FROM vaults v JOIN users u ON u.id=v.user_id
              ORDER BY v.created_at DESC LIMIT 200`),
  ]);

  const reserveMinimum = config.reserveMinimumBalance;
  const reserveSats = reserveBalance ?? 0;
  return json({
    main_balance_sats: mainBalance,
    reserve_balance_sats: reserveSats,
    reserve_minimum_sats: reserveMinimum,
    reserve_utilization_pct: reserveMinimum > 0 ? Math.round((reserveSats / reserveMinimum) * 100) : null,
    is_low_reserve: reserveSats < reserveMinimum,
    total_user_liabilities_sats: liabilitiesRow ? Number(liabilitiesRow.total_sats) : 0,
    pending_deposits: pendingDeposits.map((transaction) => ({
      ...transaction,
      amount_sats: Number(transaction.amount_sats),
      exchange_rate_zmw: transaction.exchange_rate_zmw == null ? null : Number(transaction.exchange_rate_zmw),
      metadata: parseMetadata(transaction.metadata),
    })),
    pending_withdrawals: pendingWithdrawals.map((transaction) => ({
      ...transaction,
      amount_sats: Number(transaction.amount_sats),
      exchange_rate_zmw: transaction.exchange_rate_zmw == null ? null : Number(transaction.exchange_rate_zmw),
      metadata: parseMetadata(transaction.metadata),
    })),
    recent_transfers: recentTransfers.map((transfer) => ({
      ...transfer,
      amount_sats: Number(transfer.amount_sats),
    })),
    users: users.map((user) => ({
      ...user,
      available_sats: Number(user.available_sats),
      vault_sats: Number(user.vault_sats),
    })),
    transactions: transactions.map((transaction) => ({
      ...transaction,
      amount_sats: Number(transaction.amount_sats),
    })),
    audit_logs: auditLogs,
    treasury: treasury[0] ?? null,
    vaults: vaults.map((vault) => ({
      ...vault,
      goal_sats: Number(vault.goal_sats),
      current_sats: Number(vault.current_sats),
      withdrawal_penalty_pct: Number(vault.withdrawal_penalty_pct ?? 0),
    })),
    providers: {
      blink: { configured: !!config.blinkApiKey, wallet_configured: !!config.blinkWalletId },
      reserve: { configured: !!config.reserveBlinkApiKey, wallet_configured: !!config.reserveBlinkWalletId },
      lipila: { configured: !!config.lipilaApiKey },
      resend: { configured: !!process.env.RESEND_API_KEY },
      database: { configured: !!config.databaseUrl },
    },
    settings: {
      max_withdrawal_sats: Number(process.env.MAX_WITHDRAWAL_SATS ?? 1_000_000),
      daily_withdrawal_limit_sats: Number(process.env.DAILY_WITHDRAWAL_LIMIT_SATS ?? 2_000_000),
      kyc_transaction_limit_usd_cents: Number(process.env.KYC_TRANSACTION_LIMIT_USD_CENTS ?? 60_000),
      kyc_transaction_limit_zmw: Number(process.env.KYC_TRANSACTION_LIMIT_ZMW ?? 12_000),
      mobile_money_reconciliation_enabled: process.env.MOMO_RECONCILIATION_ENABLED === "true",
    },
    fetched_at: new Date().toISOString(),
  });
}

async function handleOperationsHealth(request: Request): Promise<Response> {
  if (!(await adminAuthorized(request))) return json({ error: "Unauthorized" }, 401);

  const pendingAgeMinutes = Number(process.env.OPERATIONS_PENDING_AGE_MINUTES ?? "15");
  const priceAgeMinutes = Number(process.env.OPERATIONS_PRICE_MAX_AGE_MINUTES ?? "10");
  const [state, price, backlog, failed, recovery] = await Promise.all([
    queryOne<{ operations_frozen: boolean; auto_swap_enabled: boolean }>(
      `SELECT operations_frozen, auto_swap_enabled FROM treasury_state ORDER BY id LIMIT 1`,
    ),
    queryOne<{ fetched_at: string | null }>(
      `SELECT fetched_at FROM btc_prices ORDER BY fetched_at DESC LIMIT 1`,
    ),
    queryOne<{
      pending_deposits: string;
      oldest_pending_deposit_at: string | null;
      pending_withdrawals: string;
      oldest_pending_withdrawal_at: string | null;
    }>(
      `SELECT
         COUNT(*) FILTER (WHERE type='deposit' AND method='mobile_money'
           AND status IN ('pending','processing','waiting_liquidity')) AS pending_deposits,
         MIN(created_at) FILTER (WHERE type='deposit' AND method='mobile_money'
           AND status IN ('pending','processing','waiting_liquidity')) AS oldest_pending_deposit_at,
         COUNT(*) FILTER (WHERE type='withdraw' AND status IN ('pending','initiated','processing')) AS pending_withdrawals,
         MIN(created_at) FILTER (WHERE type='withdraw' AND status IN ('pending','initiated','processing')) AS oldest_pending_withdrawal_at
       FROM transactions`,
    ),
    queryOne<{ failed_transactions: string }>(
      `SELECT COUNT(*) AS failed_transactions FROM transactions WHERE status='failed' AND created_at > NOW() - INTERVAL '24 hours'`,
    ),
    queryOne<{ unresolved_recoveries: string }>(
      `SELECT COUNT(*) AS unresolved_recoveries FROM transactions
       WHERE type IN ('withdraw','send') AND status IN ('initiated','processing','pending','unknown')
         AND created_at < NOW() - INTERVAL '5 minutes'`,
    ),
  ]);

  const mainBalance = await getMainBalance().catch(() => null);
  const reserveBalance = await getReserveBalance().catch(() => null);
  const reserveMinimum = getServerConfig().reserveMinimumBalance;
  const priceAge = price?.fetched_at
    ? Math.max(0, Math.floor((Date.now() - new Date(price.fetched_at).getTime()) / 60000))
    : null;
  const oldestAge = (timestamp: string | null) => timestamp
    ? Math.max(0, Math.floor((Date.now() - new Date(timestamp).getTime()) / 60000))
    : null;
  const depositAge = oldestAge(backlog?.oldest_pending_deposit_at ?? null);
  const withdrawalAge = oldestAge(backlog?.oldest_pending_withdrawal_at ?? null);
  const checks = {
    operations_open: !(state?.operations_frozen ?? false),
    price_fresh: priceAge !== null && priceAge <= priceAgeMinutes,
    deposits_within_window: depositAge === null || depositAge <= pendingAgeMinutes,
    withdrawals_within_window: withdrawalAge === null || withdrawalAge <= pendingAgeMinutes,
    reserve_above_minimum: reserveBalance !== null && reserveBalance >= reserveMinimum,
    recovery_clear: Number(recovery?.unresolved_recoveries ?? 0) === 0,
  };

  return json({
    status: Object.values(checks).every(Boolean) ? "ok" : "attention_required",
    checks,
    thresholds: {
      pending_age_minutes: pendingAgeMinutes,
      price_age_minutes: priceAgeMinutes,
      reserve_minimum_sats: reserveMinimum,
    },
    state: {
      operations_frozen: state?.operations_frozen ?? false,
      auto_swap_enabled: state?.auto_swap_enabled ?? false,
    },
    balances: { main_sats: mainBalance, reserve_sats: reserveBalance },
    price: { age_minutes: priceAge, fetched_at: price?.fetched_at ?? null },
    backlog: {
      pending_deposits: Number(backlog?.pending_deposits ?? 0),
      oldest_pending_deposit_age_minutes: depositAge,
      pending_withdrawals: Number(backlog?.pending_withdrawals ?? 0),
      oldest_pending_withdrawal_age_minutes: withdrawalAge,
      failed_transactions_24h: Number(failed?.failed_transactions ?? 0),
      unresolved_recoveries: Number(recovery?.unresolved_recoveries ?? 0),
    },
    fetched_at: new Date().toISOString(),
  });
}

export async function handleTreasuryApi(request: Request, pathname: string): Promise<Response> {
  try {
    if (pathname === "/api/withdrawal-reconciliation" && request.method === "GET") {
      if (!(await adminAuthorized(request))) return json({ error: "Unauthorized" }, 401);
      return json({ withdrawals: await query(
        `SELECT t.id, t.user_id, t.amount_sats, t.provider, t.status, t.method, t.external_id,
                t.metadata, t.created_at, t.updated_at, u.username, u.email
         FROM transactions t JOIN users u ON u.id=t.user_id
         WHERE t.type IN ('withdraw','send') AND t.status='unknown'
         ORDER BY t.created_at ASC LIMIT 100`,
      ) });
    }
    const reconcileMatch = pathname.match(/^\/api\/withdrawal-reconciliation\/([^/]+)$/);
    if (reconcileMatch && request.method === "POST") {
      const token = await superAdminToken(request);
      if (!token) return json({ error: "Super admin authorization required" }, 403);
      const body = await request.json().catch(() => ({})) as { outcome?: "provider_success" | "provider_failure" | "manual_reconciled"; reason?: string; evidence?: string };
      if (!body.outcome || !body.reason?.trim() || !body.evidence?.trim()) {
        return json({ error: "outcome, reason, and provider evidence are required" }, 400);
      }
      const result = await reconcileUnknownWithdrawal(reconcileMatch[1], body.outcome, {
        adminId: "admin",
        reason: body.reason.trim(),
        evidence: body.evidence.trim(),
      });
      return json(result);
    }
    const userAction = pathname.match(/^\/api\/treasury-users\/([^/]+)$/);
    if (userAction && request.method === "PUT") {
      if (!(await adminAuthorized(request))) return json({ error: "Unauthorized" }, 401);
      const body = await request.json() as { accountStatus?: "active" | "suspended"; verified?: boolean; reason?: string };
      if (!body.accountStatus && typeof body.verified !== "boolean") return json({ error: "accountStatus or verified is required" }, 400);
      const result = await queryOne(`UPDATE users SET
        account_status=COALESCE($1, account_status),
        kyc_verified=COALESCE($2, kyc_verified),
        kyc_verified_at=CASE WHEN $2 IS TRUE THEN NOW() WHEN $2 IS FALSE THEN NULL ELSE kyc_verified_at END,
        updated_at=NOW() WHERE id=$3 RETURNING id, username, account_status, kyc_verified, kyc_verified_at`,
        [body.accountStatus ?? null, typeof body.verified === "boolean" ? body.verified : null, userAction[1]]);
      if (!result) return json({ error: "User not found" }, 404);
      await queryOne(`INSERT INTO activity_logs(user_id, action, title, meta) VALUES(NULL, 'admin_user_update', $1, $2) RETURNING id`,
        [`Admin updated user ${userAction[1]}`, JSON.stringify({ ...body, user_id: userAction[1] })]);
      return json(result);
    }
    const kycMatch = pathname.match(/^\/api\/kyc\/([^/]+)$/);
    if (kycMatch && request.method === "PUT") {
      if (!(await adminAuthorized(request))) return json({ error: "Unauthorized" }, 401);
      const body = await request.json() as { verified?: boolean };
      if (typeof body.verified !== "boolean") return json({ error: "verified must be boolean" }, 400);
      const result = await queryOne<{ id: string; kyc_verified: boolean; kyc_verified_at: string | null }>(
        `UPDATE users SET kyc_verified=$1, kyc_verified_at=CASE WHEN $1 THEN NOW() ELSE NULL END, updated_at=NOW()
         WHERE id=$2 RETURNING id, kyc_verified, kyc_verified_at`,
        [body.verified, kycMatch[1]]
      );
      if (!result) return json({ error: "User not found" }, 404);
      return json(result);
    }
    if (pathname === "/api/treasury-control" && request.method === "PUT") {
      const auth = request.headers.get("authorization") ?? "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7) : auth;
      if ((await verifyAdminRole(token)) !== "super_admin") return json({ error: "Super admin authorization required" }, 403);
      const body = await request.json() as { enabled?: boolean; operationsFrozen?: boolean };
      if (typeof body.enabled !== "boolean" && typeof body.operationsFrozen !== "boolean") return json({ error: "enabled or operationsFrozen is required" }, 400);
      const result = await queryOne<{ auto_swap_enabled: boolean; operations_frozen: boolean }>(
        `UPDATE treasury_state SET
           auto_swap_enabled=COALESCE($1, auto_swap_enabled),
           operations_frozen=COALESCE($2, operations_frozen),
           pending_action=CASE WHEN $1 IS FALSE THEN NULL ELSE pending_action END,
           pending_started_at=CASE WHEN $1 IS FALSE THEN NULL ELSE pending_started_at END,
           updated_at=NOW()
         RETURNING auto_swap_enabled, operations_frozen`,
        [typeof body.enabled === "boolean" ? body.enabled : null, typeof body.operationsFrozen === "boolean" ? body.operationsFrozen : null]
      );
      return json({ auto_swap_enabled: result?.auto_swap_enabled ?? false, operations_frozen: result?.operations_frozen ?? false });
    }
    if (pathname === "/api/treasury-dashboard" && request.method === "GET") {
      return await handleDashboard(request);
    }
    if (pathname === "/api/operations-health" && request.method === "GET") {
      return await handleOperationsHealth(request);
    }
    if (pathname === "/api/treasury-status" && request.method === "GET") {
      return await handleStatus();
    }
    if (pathname === "/api/treasury-history" && request.method === "GET") {
      return await handleHistory();
    }
    return json({ error: "Not found" }, 404);
  } catch (err) {
    console.error("[treasury-api] error:", err);
    return json({ error: String(err) }, 500);
  }
}
