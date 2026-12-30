ALTER TABLE "trades"
  ADD COLUMN IF NOT EXISTS "import_group_id" uuid,
  ADD COLUMN IF NOT EXISTS "import_order" integer;
