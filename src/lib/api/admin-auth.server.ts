import bcrypt from "bcryptjs";
import { signAdminToken } from "../auth.server";
import { getServerConfig } from "../config.server";
import { queryOne, execute } from "../db/index.server";
import { verifyAdminToken } from "../auth.server";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export async function handleAdminLogin(request: Request): Promise<Response> {
  if (request.url.endsWith("/api/admin-password")) return handleAdminPasswordChange(request);
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const config = getServerConfig();
  if (!config.adminPasswordHash && !config.adminPassword) {
    return json({ error: "Admin password is not configured" }, 503);
  }

  const body = await request.json().catch(() => ({})) as { password?: string };
  if (!body.password || body.password.length > 256) return json({ error: "Password is required" }, 400);

  const stored = await queryOne<{ password_hash: string }>(`SELECT password_hash FROM admin_credentials WHERE id=1`).catch(() => null);
  const valid = stored?.password_hash
    ? await bcrypt.compare(body.password, stored.password_hash)
    : config.adminPasswordHash
      ? await bcrypt.compare(body.password, config.adminPasswordHash)
      : body.password === config.adminPassword;
  if (!valid) return json({ error: "Invalid admin credentials" }, 401);

  const role = process.env.ADMIN_ROLE === "support_admin" ? "support_admin" : "super_admin";
  return json({ accessToken: await signAdminToken(role), role, expiresIn: 7200 });
}

async function handleAdminPasswordChange(request: Request): Promise<Response> {
  if (request.method !== "PUT") return json({ error: "Method not allowed" }, 405);
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : auth;
  if (!(await verifyAdminToken(token))) return json({ error: "Unauthorized" }, 401);
  const body = await request.json().catch(() => ({})) as { password?: string; confirmation?: string };
  if (!body.password || body.password.length < 10 || body.password.length > 256) return json({ error: "Password must be 10 to 256 characters" }, 400);
  if (body.password !== body.confirmation) return json({ error: "Passwords do not match" }, 400);
  const passwordHash = await bcrypt.hash(body.password, 12);
  await execute(`INSERT INTO admin_credentials(id, password_hash, updated_at) VALUES(1,$1,NOW()) ON CONFLICT (id) DO UPDATE SET password_hash=EXCLUDED.password_hash, updated_at=NOW()`, [passwordHash]);
  return json({ ok: true, message: "Admin password changed. Other sessions remain valid until they expire." });
}
