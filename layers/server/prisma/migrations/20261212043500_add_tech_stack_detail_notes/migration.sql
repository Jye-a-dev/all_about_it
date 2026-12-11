-- AlterTable
ALTER TABLE "tech_stacks"
  ADD COLUMN IF NOT EXISTS "detail_notes" TEXT;

-- Ensure Row Level Security remains enabled on tech_stacks
ALTER TABLE "tech_stacks" ENABLE ROW LEVEL SECURITY;
