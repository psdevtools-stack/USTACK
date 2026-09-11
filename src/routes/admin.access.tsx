import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  Activity, ArrowDownToLine, ArrowRightLeft, ArrowUpFromLine, BarChart3,
  BadgeCheck, Bitcoin, CheckCircle2, ChevronDown, Clock3,
  LayoutDashboard, LogOut, Menu, RefreshCw, Search, Settings2, ShieldCheck,
  UsersRound, Vault, WalletCards,
} from "lucide-react";

export const Route = createFileRoute("/admin/access")({
  head: () => ({ meta: [{ title: "UStack Control Center" }] }),
  component: AdminPage,
});

type View = "overview" | "users" | "transactions" | "balances" | "verification" | "stack" | "priceshield" | "settings";

interface UserRecord { id: string; username: string; email: string | null; account_status: string; kyc_verified: boolean; available_sats: number; vault_sats: number; created_at: string; last_activity: string | null; }
interface Transaction { id: string; user_id: string; type: string; amount_sats: number; status: string; method: string | null; created_at: string; external_id: string | null; }
interface UnknownWithdrawal { id: string; user_id: string; username: string; email: string | null; amount_sats: number; provider: string | null; status: string; method: string | null; external_id: string | null; metadata: Record<string, unknown>; created_at: string; updated_at: string; }
interface VaultRecord { id: string; username: string; name: string; vault_type: string; goal_sats: number; current_sats: number; locked_until: string | null; withdrawal_penalty_pct: number; status: string; }
interface AuditLog { id: string; user_id: string | null; action: string; title: string | null; created_at: string; }
interface DashboardData {
  main_balance_sats: number | null; reserve_balance_sats: number; reserve_minimum_sats: number;
  reserve_utilization_pct: number | null; is_low_reserve: boolean; total_user_liabilities_sats: number;
  pending_deposits: Array<{ id: string; user_id: string; amount_sats: number; metadata: { phone?: string; provider?: string }; created_at: string }>;
  pending_withdrawals: Array<{ id: string; user_id: string; amount_sats: number; metadata: { phone?: string; provider?: string }; created_at: string }>;
  recent_transfers: Array<{ id: string; from_wallet: string; to_wallet: string; amount_sats: number; reason: string | null; created_at: string }>;
  users: UserRecord[]; transactions: Transaction[]; vaults: VaultRecord[]; audit_logs: AuditLog[];
  unknown_withdrawals: UnknownWithdrawal[];
  treasury: { current_mode: string; auto_swap_enabled: boolean; operations_frozen: boolean; reference_price_usd: string; protection_price_usd: string; pending_action: string | null } | null;
  providers: Record<string, { configured: boolean; wallet_configured?: boolean }>;
  settings: { max_withdrawal_sats: number; daily_withdrawal_limit_sats: number; kyc_transaction_limit_usd_cents: number; kyc_transaction_limit_zmw: number; mobile_money_reconciliation_enabled: boolean };
  fetched_at: string;
  operations_health?: OperationsHealth;
}
interface OperationsHealth {
  status: "ok" | "attention_required";
  checks: Record<string, boolean>;
  price: { age_minutes: number | null };
  backlog: { pending_deposits: number; pending_withdrawals: number; failed_transactions_24h: number; unresolved_recoveries: number };
}

const navItems: Array<{ id: View; label: string; icon: typeof Activity }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "users", label: "Users", icon: UsersRound },
  { id: "transactions", label: "Transactions", icon: ArrowRightLeft },
  { id: "balances", label: "Balances", icon: WalletCards },
  { id: "verification", label: "Verification", icon: BadgeCheck },
  { id: "stack", label: "Stack", icon: Vault },
  { id: "priceshield", label: "PriceShield", icon: ShieldCheck },
  { id: "settings", label: "Settings", icon: Settings2 },
];

function formatSats(value: number | null | undefined) {
  if (value == null) return "—";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return value.toLocaleString();
}
function ago(value: string | null) {
  if (!value) return "—";
  const minutes = Math.floor((Date.now() - new Date(value).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
}
function initials(name: string) { return name.slice(0, 2).toUpperCase(); }

function AdminPage() {
  const [token, setToken] = useState(() => typeof window === "undefined" ? "" : sessionStorage.getItem("admin_session") ?? "");
  const [passwordInput, setPasswordInput] = useState("");
  const [data, setData] = useState<(DashboardData & { operations_health?: OperationsHealth }) | null>(null);
  const [view, setView] = useState<View>("overview");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mobileNav, setMobileNav] = useState(false);

  const load = useCallback(async (adminToken: string) => {
    setLoading(true); setError("");
    try {
      const headers = { Authorization: `Bearer ${adminToken}` };
      const [response, healthResponse, reconciliationResponse] = await Promise.all([
        fetch("/api/treasury-dashboard", { headers }),
        fetch("/api/operations-health", { headers }),
        fetch("/api/withdrawal-reconciliation", { headers }),
      ]);
      if (response.status === 401 || healthResponse.status === 401) throw new Error("Invalid admin token.");
      if (!response.ok) throw new Error(`Dashboard request failed (${response.status}).`);
      if (!healthResponse.ok) throw new Error(`Operations health request failed (${healthResponse.status}).`);
      const [dashboard, health, reconciliation] = await Promise.all([
        response.json() as Promise<DashboardData>,
        healthResponse.json() as Promise<OperationsHealth>,
        reconciliationResponse.ok ? reconciliationResponse.json() as Promise<{ withdrawals: UnknownWithdrawal[] }> : Promise.resolve({ withdrawals: [] }),
      ]);
      setData({ ...dashboard, unknown_withdrawals: reconciliation.withdrawals, operations_health: health });
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to load dashboard."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { if (token) { load(token); const timer = setInterval(() => load(token), 30000); return () => clearInterval(timer); } }, [token, load]);

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    if (!passwordInput) return;
    setError(""); setLoading(true);
    try {
      const response = await fetch("/api/admin-login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: passwordInput }) });
      const result = await response.json() as { accessToken?: string; error?: string };
      if (!response.ok || !result.accessToken) throw new Error(result.error ?? "Unable to sign in.");
      sessionStorage.setItem("admin_session", result.accessToken); setToken(result.accessToken); setPasswordInput("");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to sign in."); }
    finally { setLoading(false); }
  }
  function signOut() { sessionStorage.removeItem("admin_session"); setToken(""); setData(null); }

  if (!token) return <LoginCard passwordInput={passwordInput} setPasswordInput={setPasswordInput} onSubmit={signIn} error={error} loading={loading} />;

  const currentLabel = navItems.find((item) => item.id === view)?.label ?? "Overview";
  return (
    <div className="admin-panel min-h-screen bg-[#F0F0F0] text-[#102040] lg:flex">
      <aside className={`${mobileNav ? "fixed inset-0 z-30 flex" : "hidden"} w-full flex-col bg-[#202333] text-white lg:relative lg:flex lg:w-[248px] lg:shrink-0`}>
        <div className="flex h-20 items-center justify-between border-b border-white/10 px-6">
          <div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e8921a] font-black">U</div><div><div className="font-bold tracking-tight">UStack</div><div className="text-[10px] uppercase tracking-[0.18em] text-white/45">Control center</div></div></div>
          <button className="lg:hidden" onClick={() => setMobileNav(false)}><ChevronDown className="rotate-90" size={18} /></button>
        </div>
        <div className="px-4 py-6"><p className="px-3 pb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/35">Workspace</p><nav className="space-y-1">{navItems.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => { setView(id); setSearch(""); setMobileNav(false); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${view === id ? "bg-[#e8921a] font-semibold text-[#202333]" : "text-white/60 hover:bg-white/8 hover:text-white"}`}><Icon size={17} />{label}</button>)}</nav></div>
        <div className="mt-auto border-t border-white/10 p-4"><div className="mb-4 rounded-xl bg-white/6 p-3"><div className="flex items-center gap-2"><div className="h-2 w-2 rounded-full bg-emerald-400" /><span className="text-xs font-medium">Local environment</span></div><p className="mt-1 text-[11px] text-white/40">Postgres connected</p></div><button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-white/55 hover:bg-white/8 hover:text-white"><LogOut size={17} />Sign out</button></div>
      </aside>
      <main className="min-w-0 flex-1">
        <header className="flex h-20 items-center justify-between border-b border-[#e1e3ed] bg-white/70 px-5 sm:px-8"><div className="flex items-center gap-3"><button className="lg:hidden" onClick={() => setMobileNav(true)}><Menu size={20} /></button><div><p className="text-xs font-medium text-[#85899d]">UStack / Admin</p><h1 className="text-xl font-bold tracking-tight">{currentLabel}</h1></div></div><div className="flex items-center gap-3"><span className="hidden text-xs text-[#85899d] sm:inline">{data ? `Updated ${new Date(data.fetched_at).toLocaleTimeString()}` : "Loading"}</span><button onClick={() => load(token)} className="flex items-center gap-2 rounded-xl border border-[#e1e3ed] bg-white px-3 py-2 text-xs font-semibold hover:bg-[#f3f4fb]"><RefreshCw size={14} className={loading ? "animate-spin" : ""} />Refresh</button><div className="hidden h-9 w-9 items-center justify-center rounded-full bg-[#e8921a] text-xs font-bold sm:flex">AD</div></div></header>
        <div className="mx-auto max-w-[1480px] space-y-6 p-5 sm:p-8">{error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}{data ? <DashboardContent data={data} view={view} search={search} setSearch={setSearch} token={token} reload={() => load(token)} /> : <div className="flex h-64 items-center justify-center text-sm text-[#85899d]">Loading UStack operations data...</div>}</div>
      </main>
    </div>
  );
}

function LoginCard({ passwordInput, setPasswordInput, onSubmit, error, loading }: { passwordInput: string; setPasswordInput: (v: string) => void; onSubmit: (e: React.FormEvent) => void; error: string; loading: boolean }) { return <div className="flex min-h-screen items-center justify-center bg-[#f3f4fb] p-5"><form onSubmit={onSubmit} className="w-full max-w-sm rounded-3xl bg-[#202333] p-8 text-white shadow-2xl"><div className="mb-8 flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e8921a] text-lg font-black text-[#202333]">U</div><div><h1 className="font-bold">Ustack Admin Access</h1><p className="text-xs text-white/45">Restricted operations workspace</p></div></div><label className="text-xs text-white/60">Admin password</label><input type="password" value={passwordInput} onChange={(e) => setPasswordInput(e.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-white/8 px-4 py-3 text-sm outline-none focus:border-[#e8921a]" placeholder="Enter your admin password" autoFocus />{error && <p className="mt-3 text-xs text-red-300">{error}</p>}<button disabled={loading} className="mt-5 w-full rounded-xl bg-[#e8921a] px-4 py-3 text-sm font-bold text-[#202333] disabled:opacity-60">{loading ? "Signing in..." : "Open control center"}</button></form></div>; }

function DashboardContent({ data, view, search, setSearch, token, reload }: { data: DashboardData; view: View; search: string; setSearch: (v: string) => void; token: string; reload: () => void }) {
  const q = search.toLowerCase();
  return <>{view !== "overview" && view !== "settings" && <div className="flex items-center gap-3 rounded-2xl border border-[#e1e3ed] bg-white px-4 py-3"><Search size={17} className="text-[#85899d]" /><input value={search} onChange={(e) => setSearch(e.target.value)} className="w-full bg-transparent text-sm outline-none" placeholder={`Search ${navItems.find((item) => item.id === view)?.label.toLowerCase()}...`} /></div>}{view === "overview" ? <Overview data={data} /> : view === "users" ? <UsersView users={data.users.filter((user) => `${user.username} ${user.email ?? ""} ${user.account_status}`.toLowerCase().includes(q))} token={token} reload={reload} /> : view === "transactions" ? <TransactionsView transactions={data.transactions.filter((tx) => `${tx.user_id} ${tx.type} ${tx.method ?? ""} ${tx.status}`.toLowerCase().includes(q))} unknownWithdrawals={data.unknown_withdrawals} token={token} reload={reload} /> : view === "balances" ? <BalancesView data={data} /> : view === "verification" ? <VerificationView data={data} /> : view === "stack" ? <VaultsView vaults={data.vaults.filter((vault) => `${vault.username} ${vault.name} ${vault.vault_type} ${vault.status}`.toLowerCase().includes(q))} /> : view === "priceshield" ? <PriceShieldView data={data} /> : <SettingsView data={data} token={token} reload={reload} />}</>;
}

function Overview({ data }: { data: DashboardData }) { const activeUsers = data.users.filter((user) => user.account_status === "active").length; const failed = data.transactions.filter((tx) => tx.status === "failed").length; return <><div className="mb-1"><h2 className="text-2xl font-bold tracking-tight">Good morning, Admin</h2><p className="mt-1 text-sm text-[#85899d]">Here's what's happening with UStack today.</p></div><section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6"><Metric label="Total users" value={`${data.users.length}`} sub={`${activeUsers} active`} icon={<UsersRound />} tone="dark" /><Metric label="Total BTC held" value={`${formatSats(data.total_user_liabilities_sats)} sats`} sub="Internal ledger" icon={<Bitcoin />} tone="orange" /><Metric label="Main wallet" value={`${formatSats(data.main_balance_sats)} sats`} sub="Operating balance" icon={<WalletIcon />} tone="orange" /><Metric label="Reserve" value={`${formatSats(data.reserve_balance_sats)} sats`} sub={data.is_low_reserve ? "Below minimum" : "Liquidity healthy"} icon={<ShieldCheck />} tone={data.is_low_reserve ? "red" : "green"} /><Metric label="Pending" value={`${data.pending_deposits.length + data.pending_withdrawals.length}`} sub="Needs attention" icon={<Clock3 />} tone="purple" /><Metric label="Failed" value={`${failed}`} sub="Recent transactions" icon={<ArrowUpFromLine />} tone={failed ? "red" : "green"} /></section><div className="grid gap-6 xl:grid-cols-[1.45fr_0.85fr]"><NeedsAttention data={data} /><Health data={data} /></div><div className="grid gap-6 xl:grid-cols-2"><MiniTable title="Recent users" icon={<UsersRound />} headers={["User", "Status", "Balance"]} rows={data.users.slice(0, 5).map((user) => [user.username, user.account_status, `${formatSats(user.available_sats + user.vault_sats)} sats`])} /><MiniTable title="Recent activity" icon={<Activity />} headers={["Event", "When", "User"]} rows={data.audit_logs.slice(0, 5).map((log) => [log.title ?? log.action, ago(log.created_at), log.user_id ? log.user_id.slice(0, 8) : "System"])} /></div></>; }
function NeedsAttention({ data }: { data: DashboardData }) { const items = [{ label: `${data.pending_withdrawals.length} withdrawals require review`, tone: "red", active: data.pending_withdrawals.length > 0 }, { label: `${data.transactions.filter((tx) => tx.status === "failed").length} failed transactions`, tone: "orange", active: data.transactions.some((tx) => tx.status === "failed") }, { label: "PriceShield action is pending", tone: "yellow", active: Boolean(data.treasury?.pending_action) }, { label: "Reserve is below minimum", tone: "red", active: data.is_low_reserve }]; return <Panel title="Needs attention" subtitle="Prioritized operational signals" icon={<Activity size={17} />}><div className="space-y-1">{items.filter((item) => item.active).length ? items.filter((item) => item.active).map((item) => <div key={item.label} className="flex items-center gap-3 border-b border-[#eef0f5] py-3 last:border-0"><span className={`h-2.5 w-2.5 rounded-full ${item.tone === "red" ? "bg-rose-500" : item.tone === "orange" ? "bg-orange-400" : "bg-amber-300"}`} /><span className="text-sm font-semibold">{item.label}</span></div>) : <Empty text="No operational issues" />}</div></Panel>; }
function WalletIcon() { return <ArrowDownToLine />; }
function Metric({ label, value, sub, icon, tone }: { label: string; value: string; sub: string; icon: React.ReactNode; tone: string }) { const colors: Record<string, string> = { dark: "bg-[#202333] text-white", orange: "bg-[#fff0d9] text-[#8b4d00]", green: "bg-[#e4f7ed] text-[#187346]", red: "bg-[#ffe7e7] text-[#a83333]", purple: "bg-[#eee9ff] text-[#6653a3]" }; return <div className="rounded-2xl border border-[#e1e3ed] bg-white p-5"><div className="flex items-start justify-between"><div className="text-xs font-semibold uppercase tracking-wide text-[#85899d]">{label}</div><div className={`flex h-9 w-9 items-center justify-center rounded-xl ${colors[tone]}`}>{icon}</div></div><div className="mt-5 text-2xl font-bold tracking-tight">{value}</div><div className="mt-1 text-xs text-[#85899d]">{sub}</div></div>; }
function Queue({ data }: { data: DashboardData }) { const rows = [...data.pending_deposits.map((tx) => ({ label: "MoMo deposit", amount: tx.amount_sats, meta: tx.metadata.provider ?? "Mobile Money", time: tx.created_at, icon: <ArrowDownToLine size={16} />, color: "text-emerald-600 bg-emerald-50" })), ...data.pending_withdrawals.map((tx) => ({ label: "MoMo withdrawal", amount: tx.amount_sats, meta: tx.metadata.provider ?? "Mobile Money", time: tx.created_at, icon: <ArrowUpFromLine size={16} />, color: "text-rose-600 bg-rose-50" }))]; return <Panel title="Operations queue" subtitle="Items requiring attention" icon={<Activity size={17} />}>{rows.length ? rows.slice(0, 8).map((row, i) => <div key={i} className="flex items-center gap-3 border-b border-[#eef0f5] py-3 last:border-0"><div className={`flex h-9 w-9 items-center justify-center rounded-xl ${row.color}`}>{row.icon}</div><div className="min-w-0 flex-1"><div className="text-sm font-semibold">{row.label}</div><div className="text-xs text-[#85899d]">{row.meta} · {ago(row.time)}</div></div><div className="font-mono text-sm font-bold">{formatSats(row.amount)} <span className="font-sans text-xs font-normal text-[#85899d]">sats</span></div><span className="rounded-full bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-700">Review</span></div>) : <Empty text="No pending operations" />}</Panel>; }
function Health({ data }: { data: DashboardData }) { const health = data.operations_health; return <Panel title="System health" subtitle="Provider and treasury status" icon={<Activity size={17} />}><div className="space-y-3">{Object.entries(data.providers).map(([name, state]) => <div key={name} className="flex items-center justify-between"><div className="flex items-center gap-2 text-sm capitalize"><span className={`h-2 w-2 rounded-full ${state.configured ? "bg-emerald-500" : "bg-amber-500"}`} />{name}</div><span className="text-xs font-semibold text-[#85899d]">{state.configured ? "Operational" : "Needs setup"}</span></div>)}{health && <><div className="my-4 border-t border-[#eef0f5]" /><div className="flex items-center justify-between text-sm"><span>Operations checks</span><strong className={health.status === "ok" ? "text-emerald-600" : "text-rose-600"}>{health.status === "ok" ? "All clear" : "Attention required"}</strong></div><div className="flex items-center justify-between text-xs text-[#85899d]"><span>Price age / pending</span><span>{health.price.age_minutes ?? "—"}m / {health.backlog.pending_deposits + health.backlog.pending_withdrawals}</span></div><div className="flex items-center justify-between text-xs text-[#85899d]"><span>Failed 24h / recovery</span><span>{health.backlog.failed_transactions_24h} / {health.backlog.unresolved_recoveries}</span></div></> }<div className="my-4 border-t border-[#eef0f5]" /><div className="flex items-center justify-between text-sm"><span>Treasury mode</span><strong className="uppercase">{data.treasury?.current_mode ?? "unknown"}</strong></div><div className="flex items-center justify-between text-sm"><span>Auto-swap</span><strong className={data.treasury?.auto_swap_enabled ? "text-rose-600" : "text-emerald-600"}>{data.treasury?.auto_swap_enabled ? "Enabled" : "Disabled"}</strong></div><div className="flex items-center justify-between text-sm"><span>Operations</span><strong className={data.treasury?.operations_frozen ? "text-rose-600" : "text-emerald-600"}>{data.treasury?.operations_frozen ? "Frozen" : "Open"}</strong></div></div></Panel>; }
function UsersView({ users, token, reload }: { users: UserRecord[]; token: string; reload: () => void }) { async function update(id: string, body: object) { await fetch(`/api/treasury-users/${id}`, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) }); reload(); } return <Panel title="User accounts" subtitle={`${users.length} accounts in view`} icon={<UsersRound size={17} />}><Table headers={["User", "Status", "Verification", "Available", "Vaults", "Actions"]} rows={users.map((user) => [<div><div className="font-semibold">{user.username}</div><div className="text-xs text-[#85899d]">{user.email ?? "No email"}</div></div>, <span className={`rounded-full px-2 py-1 text-[10px] font-bold capitalize ${user.account_status === "suspended" ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600"}`}>{user.account_status}</span>, user.kyc_verified ? "Verified" : "Not required", `${formatSats(user.available_sats)} sats`, `${formatSats(user.vault_sats)} sats`, <div className="flex gap-2">{!user.kyc_verified && <button onClick={() => update(user.id, { verified: true })} className="rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white">Verify</button>}<button onClick={() => update(user.id, { accountStatus: user.account_status === "suspended" ? "active" : "suspended", reason: "Admin review" })} className="rounded-lg border border-[#e1e3ed] px-2 py-1 text-[10px] font-bold">{user.account_status === "suspended" ? "Restore" : "Suspend"}</button></div>])} /></Panel>; }
function TransactionsView({ transactions, unknownWithdrawals, token, reload }: { transactions: Transaction[]; unknownWithdrawals: UnknownWithdrawal[]; token: string; reload: () => void }) {
  async function reconcile(id: string, outcome: "provider_success" | "provider_failure" | "manual_reconciled") {
    const reason = window.prompt("Reason for reconciliation:");
    const evidence = reason ? window.prompt("Provider evidence/reference:") : null;
    if (!reason || !evidence) return;
    const response = await fetch(`/api/withdrawal-reconciliation/${id}`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ outcome, reason, evidence }) });
    if (!response.ok) window.alert("Reconciliation was rejected."); else reload();
  }
  return <><Panel title="UNKNOWN withdrawals" subtitle="Funds remain reserved until provider evidence is recorded" icon={<ShieldCheck size={17} />}><Table headers={["Created", "User", "Provider", "Amount", "Evidence", "Actions"]} rows={unknownWithdrawals.map((tx) => [ago(tx.created_at), <div>{tx.username}<div className="text-[10px] text-[#85899d]">{tx.id.slice(0, 8)}</div></div>, tx.provider ?? tx.method ?? "—", `${formatSats(tx.amount_sats)} sats`, tx.external_id ?? "No provider ID", <div className="flex gap-2"><button onClick={() => reconcile(tx.id, "provider_success")} className="rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white">Provider success</button><button onClick={() => reconcile(tx.id, "provider_failure")} className="rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-bold text-white">Provider failure</button><button onClick={() => reconcile(tx.id, "manual_reconciled")} className="rounded-lg border border-[#e1e3ed] px-2 py-1 text-[10px] font-bold">Manual review</button></div>])} /></Panel><Panel title="Transactions" subtitle={`${transactions.length} recent records`} icon={<ArrowRightLeft size={17} />}><Table headers={["Time", "User", "Type", "Method", "Amount", "Status"]} rows={transactions.map((tx) => [ago(tx.created_at), tx.user_id.slice(0, 8), <span className="capitalize">{tx.type}</span>, tx.method ?? "—", `${formatSats(tx.amount_sats)} sats`, tx.status])} /></Panel></>; }
function BalancesView({ data }: { data: DashboardData }) { return <><section className="grid gap-4 sm:grid-cols-3"><Metric label="User liabilities" value={`${formatSats(data.total_user_liabilities_sats)} sats`} sub="What the ledger owes users" icon={<WalletCards />} tone="dark" /><Metric label="Main reserve" value={`${formatSats(data.main_balance_sats)} sats`} sub="Blink operating wallet" icon={<Bitcoin />} tone="orange" /><Metric label="Liquidity reserve" value={`${formatSats(data.reserve_balance_sats)} sats`} sub={`${data.reserve_utilization_pct ?? 0}% of minimum target`} icon={<ShieldCheck />} tone={data.is_low_reserve ? "red" : "green"} /></section><Panel title="Balance reconciliation" subtitle="Compare internal liabilities with wallet balances" icon={<WalletCards size={17} />}><div className="grid gap-4 sm:grid-cols-3"><Setting label="Ledger liabilities" value={`${formatSats(data.total_user_liabilities_sats)} sats`} /><Setting label="Known wallets" value={`${formatSats((data.main_balance_sats ?? 0) + data.reserve_balance_sats)} sats`} /><Setting label="Reserve minimum" value={`${formatSats(data.reserve_minimum_sats)} sats`} /></div><p className="mt-5 text-xs text-[#85899d]">Provider reconciliation is not automated yet. Treat this view as an operational snapshot until wallet and payment-provider reports are reconciled.</p></Panel></>; }
function VerificationView({ data }: { data: DashboardData }) { const verified = data.users.filter((user) => user.kyc_verified).length; const notRequired = data.users.length - verified; return <><section className="grid gap-4 sm:grid-cols-3"><Metric label="Pending review" value="0" sub="Manual cases queued" icon={<Clock3 />} tone="orange" /><Metric label="Verified" value={`${verified}`} sub="Approved accounts" icon={<BadgeCheck />} tone="green" /><Metric label="Not required" value={`${notRequired}`} sub="Below configured threshold" icon={<ShieldCheck />} tone="dark" /></section><Panel title="Verification status" subtitle={`Threshold: ${data.settings.kyc_transaction_limit_zmw.toLocaleString()} ZMW or $${data.settings.kyc_transaction_limit_usd_cents / 100}`} icon={<BadgeCheck size={17} />}><Table headers={["User", "Current exposure", "KYC status", "Account"]} rows={data.users.map((user) => [<div><div className="font-semibold">{user.username}</div><div className="text-xs text-[#85899d]">{user.email ?? "No email"}</div></div>, `${formatSats(user.available_sats + user.vault_sats)} sats`, user.kyc_verified ? "Verified" : "Not Required", user.account_status])} /></Panel></>; }
function VaultsView({ vaults }: { vaults: VaultRecord[] }) { return <Panel title="Stack and HODL vaults" subtitle={`${vaults.length} vaults in view`} icon={<Vault size={17} />}><Table headers={["Owner", "Vault", "Type", "Progress", "Lock / penalty", "Status"]} rows={vaults.map((vault) => [vault.username, vault.name, vault.vault_type.toUpperCase(), `${formatSats(vault.current_sats)} / ${formatSats(vault.goal_sats)} sats`, vault.locked_until ? new Date(vault.locked_until).toLocaleDateString() : `${vault.withdrawal_penalty_pct}% early`, vault.status])} /></Panel>; }
function PriceShieldView({ data }: { data: DashboardData }) { return <><section className="grid gap-4 sm:grid-cols-3"><Metric label="Current mode" value={data.treasury?.current_mode?.toUpperCase() ?? "UNKNOWN"} sub="Shared treasury position" icon={<ShieldCheck />} tone="dark" /><Metric label="Protection trigger" value={data.treasury?.protection_price_usd ? `$${data.treasury.protection_price_usd}` : "—"} sub="Configured threshold price" icon={<Bitcoin />} tone="orange" /><Metric label="Auto-swap" value={data.treasury?.auto_swap_enabled ? "Enabled" : "Disabled"} sub={data.treasury?.pending_action ? "Action pending" : "No action pending"} icon={<Settings2 />} tone={data.treasury?.auto_swap_enabled ? "red" : "green"} /></section><Panel title="PriceShield operations" subtitle="Treasury-level protection state" icon={<ShieldCheck size={17} />}><div className="grid gap-4 sm:grid-cols-3"><Setting label="Reference price" value={data.treasury?.reference_price_usd ? `$${data.treasury.reference_price_usd}` : "—"} /><Setting label="Protection price" value={data.treasury?.protection_price_usd ? `$${data.treasury.protection_price_usd}` : "—"} /><Setting label="Pending action" value={data.treasury?.pending_action ?? "None"} /></div><p className="mt-5 text-xs text-[#85899d]">PriceShield operates at the shared treasury level. It is a rule-based treasury control, not insurance or a guarantee on individual balances.</p></Panel></>; }
function SettingsView({ data, token, reload }: { data: DashboardData; token: string; reload: () => void }) { return <><InfrastructureView data={data} /><ControlsView data={data} token={token} reload={reload} /><Panel title="Audit and permissions" subtitle="Operational safeguards" icon={<Settings2 size={17} />}><p className="text-sm text-[#85899d]">Admin roles, approval workflows, immutable administrator audit records, and editable settings remain planned for the controlled-operations phase.</p></Panel></>; }
function InfrastructureView({ data }: { data: DashboardData }) { return <Panel title="Infrastructure" subtitle="Read-only provider and database configuration" icon={<Settings2 size={17} />}><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Object.entries(data.providers).map(([name, state]) => <Setting key={name} label={name} value={state.configured ? "Configured" : "Not configured"} />)}</div></Panel>; }
function ControlsView({ data, token, reload }: { data: DashboardData; token: string; reload: () => void }) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");
  async function toggle() { await fetch("/api/treasury-control", { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ enabled: !data.treasury?.auto_swap_enabled }) }); reload(); }
  async function toggleFreeze() { await fetch("/api/treasury-control", { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ operationsFrozen: !data.treasury?.operations_frozen }) }); reload(); }
  async function changePassword(event: React.FormEvent) {
    event.preventDefault(); setPasswordError(""); setPasswordMessage("");
    const response = await fetch("/api/admin-password", { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ password, confirmation }) });
    const result = await response.json() as { error?: string; message?: string };
    if (!response.ok) { setPasswordError(result.error ?? "Unable to change password."); return; }
    setPassword(""); setConfirmation(""); setPasswordMessage(result.message ?? "Password changed.");
  }
  return <Panel title="Risk controls" subtitle="Restricted actions with financial impact" icon={<ShieldCheck size={17} />}><div className="rounded-2xl border border-amber-200 bg-amber-50 p-5"><div className="flex items-center justify-between gap-4"><div><div className="font-semibold">Treasury auto-swap</div><p className="mt-1 text-xs text-amber-800/70">Current mode: {data.treasury?.current_mode ?? "unknown"}. Enable only with an approved operations runbook.</p></div><button onClick={toggle} className={`rounded-xl px-4 py-2 text-xs font-bold text-white ${data.treasury?.auto_swap_enabled ? "bg-rose-600" : "bg-emerald-600"}`}>{data.treasury?.auto_swap_enabled ? "Disable" : "Enable"}</button></div></div><div className="mt-5 grid gap-3 sm:grid-cols-3"><Setting label="Main balance" value={`${formatSats(data.main_balance_sats)} sats`} /><Setting label="Reserve balance" value={`${formatSats(data.reserve_balance_sats)} sats`} /><Setting label="User liabilities" value={`${formatSats(data.total_user_liabilities_sats)} sats`} /></div><form onSubmit={changePassword} className="mt-6 rounded-2xl border border-[#e1e3ed] p-5"><h3 className="font-semibold">Change admin password</h3><p className="mt-1 text-xs text-[#85899d]">Use at least 10 characters. Existing sessions expire normally.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><input required minLength={10} maxLength={256} type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="New password" className="rounded-xl border border-[#e1e3ed] px-4 py-3 text-sm outline-none focus:border-[#e8921a]" /><input required minLength={10} maxLength={256} type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder="Confirm new password" className="rounded-xl border border-[#e1e3ed] px-4 py-3 text-sm outline-none focus:border-[#e8921a]" /></div>{passwordError && <p className="mt-3 text-xs text-rose-600">{passwordError}</p>}{passwordMessage && <p className="mt-3 text-xs text-emerald-700">{passwordMessage}</p>}<button className="mt-4 rounded-xl bg-[#202333] px-4 py-2.5 text-xs font-bold text-white">Change password</button></form><p className="mt-5 text-xs text-[#85899d]">User balances cannot be edited here. Any future ledger correction must be a separate, reasoned and audited operation with elevated approval.</p></Panel>;
}
function Panel({ title, subtitle, icon, children }: { title: string; subtitle: string; icon: React.ReactNode; children: React.ReactNode }) { return <section className="rounded-2xl border border-[#e1e3ed] bg-white p-5 shadow-[0_8px_30px_rgba(43,48,75,0.04)] sm:p-6"><div className="mb-5 flex items-start justify-between gap-4"><div><h2 className="flex items-center gap-2 text-base font-bold tracking-tight">{icon}{title}</h2><p className="mt-1 text-xs text-[#85899d]">{subtitle}</p></div></div>{children}</section>; }
function Table({ headers, rows }: { headers: string[]; rows: React.ReactNode[][] }) { return <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-xs"><thead><tr className="border-b border-[#eef0f5] text-[10px] uppercase tracking-wide text-[#85899d]">{headers.map((header) => <th key={header} className="pb-3 pr-4 font-semibold">{header}</th>)}</tr></thead><tbody>{rows.length ? rows.map((row, i) => <tr key={i} className="border-b border-[#eef0f5] last:border-0">{row.map((cell, j) => <td key={j} className="py-3 pr-4 align-middle">{cell}</td>)}</tr>) : <tr><td colSpan={headers.length} className="py-10 text-center text-[#85899d]">No records found</td></tr>}</tbody></table></div>; }
function MiniTable({ title, icon, headers, rows }: { title: string; icon: React.ReactNode; headers: string[]; rows: string[][] }) { return <Panel title={title} subtitle="Latest records" icon={icon}><Table headers={headers} rows={rows} /></Panel>; }
function Setting({ label, value }: { label: string; value: string }) { return <div className="rounded-xl border border-[#e1e3ed] p-4"><div className="text-xs text-[#85899d]">{label}</div><div className="mt-2 font-semibold">{value}</div></div>; }
function Empty({ text }: { text: string }) { return <div className="py-10 text-center text-sm text-[#85899d]"><CheckCircle2 className="mx-auto mb-2 text-emerald-500" size={22} />{text}</div>; }
