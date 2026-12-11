-- AlterTable
ALTER TABLE "tech_stacks"
  ADD COLUMN IF NOT EXISTS "architecture_overview" TEXT,
  ADD COLUMN IF NOT EXISTS "when_to_use" TEXT,
  ADD COLUMN IF NOT EXISTS "when_to_avoid" TEXT,
  ADD COLUMN IF NOT EXISTS "source_type" TEXT NOT NULL DEFAULT 'SHEETS_SYNC',
  ADD COLUMN IF NOT EXISTS "is_admin_edited" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "skill_nodes"
  ADD COLUMN IF NOT EXISTS "source_type" TEXT NOT NULL DEFAULT 'DRIVE_SYNC',
  ADD COLUMN IF NOT EXISTS "is_admin_edited" BOOLEAN NOT NULL DEFAULT false;

-- Ensure Row Level Security remains enabled on updated tables
ALTER TABLE "tech_stacks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "skill_nodes" ENABLE ROW LEVEL SECURITY;
