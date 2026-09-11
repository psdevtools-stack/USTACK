import { generateOtp } from "../auth.server";
import { execute, queryOne } from "../db/index.server";
import { assertAndConsumeOtp } from "./otp.server";
import { sendOtpEmail } from "./resend.server";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

function cleanEmail(value: unknown): string { return typeof value === "string" ? value.trim().toLowerCase() : ""; }

export async function handleAccountRecovery(request: Request): Promise<Response> {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const body = await request.json().catch(() => ({})) as { action?: "pin_reset" | "email_change"; username?: string; currentEmail?: string; newEmail?: string; currentCode?: string; newEmailCode?: string };
  const action = body.action;
  const username = body.username?.trim();
  const currentEmail = cleanEmail(body.currentEmail);
  const newEmail = cleanEmail(body.newEmail);
  if (!username || !currentEmail || !["pin_reset", "email_change"].includes(action ?? "")) return json({ error: "Username, current email and recovery type are required" }, 400);
  if (action === "email_change" && (!newEmail || newEmail === currentEmail)) return json({ error: "A different new email is required" }, 400);

  if (!body.currentCode) {
    const user = await queryOne<{ id: string }>(`SELECT id FROM users WHERE username=$1 AND email=$2 AND account_status <> 'deleted'`, [username, currentEmail]);
    if (user) {
      const currentCode = generateOtp();
      await execute(`DELETE FROM otp_codes WHERE email=$1`, [currentEmail]);
      await execute(`INSERT INTO otp_codes(email, code, expires_at) VALUES($1,$2,NOW()+INTERVAL '10 minutes')`, [currentEmail, currentCode]);
      await sendOtpEmail(currentEmail, currentCode);
      if (action === "email_change") {
        const newCode = generateOtp();
        await execute(`DELETE FROM otp_codes WHERE email=$1`, [newEmail]);
        await execute(`INSERT INTO otp_codes(email, code, expires_at) VALUES($1,$2,NOW()+INTERVAL '10 minutes')`, [newEmail, newCode]);
        await sendOtpEmail(newEmail, newCode);
      }
    }
    return json({ ok: true, message: "If the details match, verification codes have been sent." });
  }

  const user = await queryOne<{ id: string }>(`SELECT id FROM users WHERE username=$1 AND email=$2 AND account_status <> 'deleted'`, [username, currentEmail]);
  if (!user) return json({ error: "Recovery details could not be verified" }, 400);
  try {
    await assertAndConsumeOtp(currentEmail, body.currentCode);
    if (action === "email_change") await assertAndConsumeOtp(newEmail, body.newEmailCode ?? "");
  } catch { return json({ error: "Recovery details could not be verified" }, 400); }

  await execute(`INSERT INTO account_recovery_requests(user_id, action, current_email, requested_email, proof, status) VALUES($1,$2,$3,$4,$5,'pending')`, [user.id, action, currentEmail, action === "email_change" ? newEmail : null, JSON.stringify({ username, current_email_otp: true, new_email_otp: action === "email_change" })]);
  await execute(`INSERT INTO activity_logs(user_id, action, title, meta) VALUES($1,'account_recovery_requested',$2,$3)`, [user.id, `Account recovery requested: ${action}`, JSON.stringify({ action })]);
  return json({ ok: true, status: "pending_review", message: "Your request is verified and queued for manual review. Support will contact you before any PIN or email change." });
}
