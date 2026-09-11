ALTER TABLE treasury_state
  ADD COLUMN IF NOT EXISTS operations_frozen BOOLEAN NOT NULL DEFAULT false;