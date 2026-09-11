import { query, queryOne } from "../db/index.server";
import { getTreasuryBalances } from "./treasury.server";
import { getMainBalance, getReserveBalance } from "./reserve.server";
import { getServerConfig } from "../config.server";
import { verifyAdminToken } from "../auth.server";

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
        query(`SELECT current_mode, auto_swap_enabled, reference_price_usd, protection_price_usd,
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

export async function handleTreasuryApi(request: Request, pathname: string): Promise<Response> {
  try {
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
      if (!(await adminAuthorized(request))) return json({ error: "Unauthorized" }, 401);
      const body = await request.json() as { enabled?: boolean };
      if (typeof body.enabled !== "boolean") return json({ error: "enabled must be boolean" }, 400);
      const result = await queryOne<{ auto_swap_enabled: boolean }>(
        `UPDATE treasury_state SET auto_swap_enabled=$1, pending_action=NULL, pending_started_at=NULL, updated_at=NOW() RETURNING auto_swap_enabled`,
        [body.enabled]
      );
      return json({ auto_swap_enabled: result?.auto_swap_enabled ?? false });
    }
    if (pathname === "/api/treasury-dashboard" && request.method === "GET") {
      return await handleDashboard(request);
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
