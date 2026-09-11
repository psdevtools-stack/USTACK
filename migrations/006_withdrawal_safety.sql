-- Canonical withdrawal identity and durable ambiguous-outcome handling.
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS provider TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_withdrawal_idempotency
  ON transactions(user_id, idempotency_key)
  WHERE type IN ('withdraw', 'send') AND idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_withdrawal_reconciliation
  ON transactions(type, status, updated_at)
  WHERE type IN ('withdraw', 'send') AND status IN ('initiated', 'processing', 'pending', 'unknown');