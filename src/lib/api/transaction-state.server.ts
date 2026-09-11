import { withTransaction } from "../db/index.server";

export type WithdrawalStatus = "initiated" | "processing" | "pending" | "completed" | "confirmed" | "reconciled" | "failed" | "unknown";

const transitions: Record<WithdrawalStatus, readonly WithdrawalStatus[]> = {
  initiated: ["processing", "unknown"],
  processing: ["pending", "completed", "confirmed", "reconciled", "failed", "unknown"],
  pending: ["completed", "confirmed", "failed", "unknown"],
  unknown: ["completed", "confirmed", "failed", "reconciled"],
  completed: [],
  confirmed: [],
  reconciled: [],
  failed: [],
};

export function canTransitionWithdrawal(from: WithdrawalStatus, to: WithdrawalStatus): boolean {
  return transitions[from]?.includes(to) ?? false;
}

export function assertWithdrawalTransition(from: WithdrawalStatus, to: WithdrawalStatus): void {
  if (!canTransitionWithdrawal(from, to)) {
    throw new Error(`Invalid withdrawal transition: ${from} -> ${to}`);
  }
}

export async function reconcileUnknownWithdrawal(
  transactionId: string,
  outcome: "provider_success" | "provider_failure" | "manual_reconciled",
  audit: { adminId: string; reason: string; evidence: string },
): Promise<{ status: WithdrawalStatus; releasedSats: number }> {
  return withTransaction(async (db) => {
    const transaction = await db.queryOne<{ id: string; user_id: string; amount_sats: string; status: WithdrawalStatus }>(
      `SELECT id, user_id, amount_sats, status FROM transactions WHERE id=$1 AND type IN ('withdraw','send') FOR UPDATE`,
      [transactionId],
    );
    if (!transaction) throw new Error("Withdrawal not found");
    if (transaction.status !== "unknown") throw new Error("Only UNKNOWN withdrawals can be reconciled");

    const nextStatus: WithdrawalStatus = outcome === "provider_failure" ? "failed" : outcome === "provider_success" ? "completed" : "reconciled";
    assertWithdrawalTransition(transaction.status, nextStatus);
    const releasedSats = nextStatus === "failed" ? Number(transaction.amount_sats) : 0;

    if (releasedSats > 0) {
      await db.execute(
        `UPDATE wallets SET available_sats=available_sats+$1, updated_at=NOW() WHERE user_id=$2`,
        [releasedSats, transaction.user_id],
      );
    }
    await db.execute(
      `UPDATE transactions SET status=$1, metadata=COALESCE(metadata,'{}')::jsonb || $2::jsonb, updated_at=NOW() WHERE id=$3`,
      [nextStatus, JSON.stringify({ reconciliation: { outcome, admin_id: audit.adminId, reason: audit.reason, evidence: audit.evidence, at: new Date().toISOString() } }), transactionId],
    );
    await db.execute(
      `INSERT INTO activity_logs(user_id, action, title, meta) VALUES($1,'withdrawal_reconciled',$2,$3)`,
      [transaction.user_id, `Withdrawal ${nextStatus}`, JSON.stringify({ transaction_id: transactionId, outcome, admin_id: audit.adminId, reason: audit.reason, evidence: audit.evidence })],
    );
    return { status: nextStatus, releasedSats };
  });
}