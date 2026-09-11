import { query, withTransaction } from "../db/index.server";

export async function recoverStuckWithdrawals(userId?: string): Promise<void> {
  try {
    const stuck = await query<{ id: string; user_id: string; amount_sats: string }>(
      `SELECT id, user_id, amount_sats FROM transactions
       WHERE type IN ('withdraw','send') AND status IN ('initiated','processing','pending')
         AND created_at < NOW() - INTERVAL '5 minutes'
        AND ($1::uuid IS NULL OR user_id = $1)`,
      [userId ?? null],
    );

    if (stuck.length === 0) {
      console.log("[recovery] No stuck withdrawals found");
      return;
    }

    console.warn(`[recovery] Found ${stuck.length} unresolved withdrawal(s) — marking unknown for reconciliation`);

    for (const tx of stuck) {
      const amountSats = Number(tx.amount_sats);
      await withTransaction(async (db) => {
        const claimed = await db.queryOne<{ id: string }>(
          `UPDATE transactions SET status = 'processing', updated_at = NOW()
           WHERE id = $1 AND status IN ('initiated','processing','pending') RETURNING id`,
          [tx.id],
        );
        if (!claimed) return;

        await db.execute(
          `UPDATE transactions SET status = 'unknown', metadata = COALESCE(metadata,'{}')::jsonb || $1::jsonb,
           updated_at = NOW() WHERE id = $2`,
          [JSON.stringify({ outcome: "requires_reconciliation", amount_sats: amountSats }), tx.id],
        );
        await db.execute(
          `INSERT INTO activity_logs(user_id, action, title, meta) VALUES($1,'withdrawal_reconciliation_required',$2,$3)`,
          [
            tx.user_id,
            `Withdrawal of ${amountSats.toLocaleString()} sats needs reconciliation`,
            JSON.stringify({ reason: "withdrawal_recovery_unknown", original_tx_id: tx.id }),
          ],
        );
        console.log(`[recovery] Marked ${amountSats} sats unknown for user ${tx.user_id} (tx ${tx.id})`);
      });
    }
  } catch (err) {
    console.error("[recovery] recoverStuckWithdrawals failed:", err);
  }
}
