import { queryOne, execute } from "../db/index.server";

const MAX_OTP_ATTEMPTS = 5;

export async function assertAndConsumeOtp(email: string, code: string): Promise<void> {
  const otp = await queryOne<{ id: string; code: string; attempt_count: number | null }>(
    `SELECT id, code, COALESCE(attempt_count, 0) AS attempt_count
     FROM otp_codes
     WHERE email=$1 AND used=false AND expires_at > NOW()
     ORDER BY created_at DESC LIMIT 1`,
    [email]
  );

  if (!otp) throw new Error("Invalid or expired code.");

  if (otp.code !== code) {
    const attempts = Number(otp.attempt_count ?? 0) + 1;
    if (attempts >= MAX_OTP_ATTEMPTS) {
      await execute(`DELETE FROM otp_codes WHERE id=$1`, [otp.id]);
    } else {
      await execute(`UPDATE otp_codes SET attempt_count=$1 WHERE id=$2`, [attempts, otp.id]);
    }
    throw new Error("Invalid or expired code.");
  }

  await execute(`DELETE FROM otp_codes WHERE email=$1`, [email]);
}
