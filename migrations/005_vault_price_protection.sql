-- User-controlled vault alerts. This is intentionally separate from treasury PriceShield.
CREATE TABLE IF NOT EXISTS vault_price_protection (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vault_id UUID NOT NULL UNIQUE REFERENCES vaults(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT false,
  threshold_type TEXT NOT NULL DEFAULT 'none' CHECK (threshold_type IN ('none', 'preset', 'custom')),
  threshold_percent NUMERIC(5,2) CHECK (threshold_percent IS NULL OR threshold_percent > 0 AND threshold_percent <= 50),
  reference_price_usd NUMERIC(20,8),
  reference_timestamp TIMESTAMPTZ,
  reference_price_source TEXT,
  status TEXT NOT NULL DEFAULT 'DISABLED' CHECK (status IN ('DISABLED', 'ARMED', 'TRIGGERED', 'ACTION_PENDING', 'ACTION_COMPLETED', 'DISMISSED')),
  last_triggered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((enabled = false AND status = 'DISABLED') OR (enabled = true AND threshold_percent IS NOT NULL AND reference_price_usd IS NOT NULL AND reference_timestamp IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS vault_price_protection_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  protection_id UUID NOT NULL REFERENCES vault_price_protection(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vault_id UUID NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
  reference_price_usd NUMERIC(20,8) NOT NULL,
  trigger_price_usd NUMERIC(20,8) NOT NULL,
  current_price_usd NUMERIC(20,8) NOT NULL,
  threshold_percent NUMERIC(5,2) NOT NULL,
  triggered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notification_sent_at TIMESTAMPTZ,
  UNIQUE (protection_id)
);

CREATE INDEX IF NOT EXISTS idx_vault_price_protection_armed
  ON vault_price_protection(status, enabled);
CREATE INDEX IF NOT EXISTS idx_vault_price_protection_events_user
  ON vault_price_protection_events(user_id, triggered_at DESC);