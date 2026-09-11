import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

export const Route = createFileRoute("/account-recovery")({
  head: () => ({ meta: [{ title: "Account recovery - UStack" }] }),
  component: AccountRecovery,
});

type Action = "pin_reset" | "email_change";

function AccountRecovery() {
  const [action, setAction] = useState<Action>("pin_reset");
  const [username, setUsername] = useState("");
  const [currentEmail, setCurrentEmail] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [currentCode, setCurrentCode] = useState("");
  const [newEmailCode, setNewEmailCode] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(""); setMessage(""); setLoading(true);
    try {
      const response = await fetch("/api/account-recovery", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, username, currentEmail, newEmail: action === "email_change" ? newEmail : undefined, currentCode: sent ? currentCode : undefined, newEmailCode: sent ? newEmailCode : undefined }) });
      const result = await response.json() as { error?: string; message?: string; status?: string };
      if (!response.ok) throw new Error(result.error ?? "Unable to submit recovery request.");
      if (!sent) { setSent(true); setMessage(result.message ?? "Check your email for verification codes."); }
      else setMessage(result.message ?? "Recovery request submitted.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to submit recovery request."); }
    finally { setLoading(false); }
  }

  return <main className="min-h-screen bg-[#f3f4fb] px-5 py-12 text-[#202333]"><div className="mx-auto max-w-lg rounded-3xl bg-white p-7 shadow-xl sm:p-10"><Link to="/auth" className="text-sm font-semibold text-[#8b4d00]">Back to login</Link><h1 className="mt-8 text-3xl font-bold tracking-tight">Recover your account</h1><p className="mt-2 text-sm leading-6 text-[#85899d]">For your protection, UStack will never reset a PIN or change an email from a single request. We verify the account and require manual review.</p><form onSubmit={submit} className="mt-8 space-y-5"><div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => { setAction("pin_reset"); setSent(false); }} className={`rounded-xl px-3 py-3 text-sm font-semibold ${action === "pin_reset" ? "bg-[#202333] text-white" : "border border-[#e1e3ed]"}`}>Reset PIN</button><button type="button" onClick={() => { setAction("email_change"); setSent(false); }} className={`rounded-xl px-3 py-3 text-sm font-semibold ${action === "email_change" ? "bg-[#202333] text-white" : "border border-[#e1e3ed]"}`}>Change email</button></div><label className="block text-sm font-semibold">Username<input required value={username} onChange={(e) => setUsername(e.target.value)} className="mt-2 w-full rounded-xl border border-[#e1e3ed] px-4 py-3 font-normal outline-none focus:border-[#e8921a]" /></label><label className="block text-sm font-semibold">Current account email<input required type="email" value={currentEmail} onChange={(e) => setCurrentEmail(e.target.value)} className="mt-2 w-full rounded-xl border border-[#e1e3ed] px-4 py-3 font-normal outline-none focus:border-[#e8921a]" /></label>{action === "email_change" && <label className="block text-sm font-semibold">New email<input required type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className="mt-2 w-full rounded-xl border border-[#e1e3ed] px-4 py-3 font-normal outline-none focus:border-[#e8921a]" /></label>}{sent && <div className="space-y-4 rounded-2xl bg-[#fff7e8] p-4"><label className="block text-sm font-semibold">Code sent to current email<input required inputMode="numeric" maxLength={6} value={currentCode} onChange={(e) => setCurrentCode(e.target.value.replace(/\D/g, ""))} className="mt-2 w-full rounded-xl border border-[#e1e3ed] bg-white px-4 py-3 font-normal outline-none focus:border-[#e8921a]" /></label>{action === "email_change" && <label className="block text-sm font-semibold">Code sent to new email<input required inputMode="numeric" maxLength={6} value={newEmailCode} onChange={(e) => setNewEmailCode(e.target.value.replace(/\D/g, ""))} className="mt-2 w-full rounded-xl border border-[#e1e3ed] bg-white px-4 py-3 font-normal outline-none focus:border-[#e8921a]" /></label>}</div>}{error && <p className="text-sm text-red-600">{error}</p>}{message && <p className="text-sm text-emerald-700">{message}</p>}<button disabled={loading} className="w-full rounded-xl bg-[#e8921a] px-4 py-3 font-bold text-[#202333] disabled:opacity-60">{loading ? "Working..." : sent ? "Submit verified request" : "Send verification codes"}</button></form><p className="mt-6 text-xs leading-5 text-[#85899d]">A verified request is still reviewed by UStack support. We may ask for additional account, payment, or identity evidence before approving a change.</p></div></main>;
}
