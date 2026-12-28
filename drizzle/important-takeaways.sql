ALTER TABLE "trades"
  ADD COLUMN IF NOT EXISTS "important_takeaway" boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "takeaway_note" text;
