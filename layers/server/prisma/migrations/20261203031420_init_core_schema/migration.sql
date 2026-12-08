-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "vector";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('GUEST', 'MEMBER', 'CONTRIBUTOR', 'ADMIN');

-- CreateEnum
CREATE TYPE "TemplateStatus" AS ENUM ('APPROVED', 'PENDING_REVIEW', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "SyncSource" AS ENUM ('GOOGLE_SHEETS', 'GOOGLE_DRIVE', 'GITHUB_TELEMETRY');

-- CreateEnum
CREATE TYPE "SyncStatus" AS ENUM ('SUCCESS', 'FAILED', 'ROLLED_BACK');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "github_id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "email" TEXT,
    "avatar_url" TEXT,
    "role" "Role" NOT NULL DEFAULT 'MEMBER',
    "github_access_token_encrypted" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registry_snapshots" (
    "id" UUID NOT NULL,
    "version_hash" TEXT NOT NULL,
    "raw_payload_json" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "synced_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registry_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tech_stacks" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "layer" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "language" TEXT,
    "repo_url" TEXT,
    "default_port" INTEGER,
    "by_color" TEXT,
    "arch_type" TEXT,
    "scale_tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "rating_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "stars" INTEGER NOT NULL DEFAULT 0,
    "last_commit_at" TIMESTAMP(3),
    "is_stale" BOOLEAN NOT NULL DEFAULT false,
    "status" "TemplateStatus" NOT NULL DEFAULT 'APPROVED',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tech_stacks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "presets" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "field" TEXT,
    "domain" TEXT,
    "scale" TEXT NOT NULL,
    "selected_layers_json" JSONB NOT NULL,
    "generated_env" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "presets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "skill_nodes" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "pillar" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "by_color" TEXT,
    "source_path" TEXT,
    "content_md" TEXT NOT NULL,
    "parent_id" UUID,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "skill_nodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_skill_progress" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "node_id" UUID NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_skill_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_logs" (
    "id" UUID NOT NULL,
    "source" "SyncSource" NOT NULL,
    "status" "SyncStatus" NOT NULL,
    "triggered_by_id" UUID,
    "snapshot_id" UUID,
    "records_processed" INTEGER NOT NULL DEFAULT 0,
    "error_details_json" JSONB,
    "duration_ms" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sync_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_logs" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "prompt" TEXT NOT NULL,
    "response_json" JSONB NOT NULL,
    "tokens_used" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_chunks" (
    "id" UUID NOT NULL,
    "source_path" TEXT NOT NULL,
    "pillar" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "by_color" TEXT,
    "content" TEXT NOT NULL,
    "embedding" vector(768),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_chunks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_github_id_key" ON "users"("github_id");

-- CreateIndex
CREATE UNIQUE INDEX "registry_snapshots_version_hash_key" ON "registry_snapshots"("version_hash");

-- CreateIndex
CREATE INDEX "registry_snapshots_is_active_idx" ON "registry_snapshots"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "tech_stacks_slug_key" ON "tech_stacks"("slug");

-- CreateIndex
CREATE INDEX "tech_stacks_layer_is_active_status_idx" ON "tech_stacks"("layer", "is_active", "status");

-- CreateIndex
CREATE INDEX "presets_owner_id_idx" ON "presets"("owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "skill_nodes_slug_key" ON "skill_nodes"("slug");

-- CreateIndex
CREATE INDEX "skill_nodes_pillar_category_idx" ON "skill_nodes"("pillar", "category");

-- CreateIndex
CREATE INDEX "skill_nodes_parent_id_idx" ON "skill_nodes"("parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_skill_progress_user_id_node_id_key" ON "user_skill_progress"("user_id", "node_id");

-- CreateIndex
CREATE INDEX "sync_logs_source_status_idx" ON "sync_logs"("source", "status");

-- CreateIndex
CREATE INDEX "ai_logs_owner_id_idx" ON "ai_logs"("owner_id");

-- CreateIndex
CREATE INDEX "knowledge_chunks_pillar_category_idx" ON "knowledge_chunks"("pillar", "category");

-- AddForeignKey
ALTER TABLE "registry_snapshots" ADD CONSTRAINT "registry_snapshots_synced_by_id_fkey" FOREIGN KEY ("synced_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "presets" ADD CONSTRAINT "presets_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "skill_nodes" ADD CONSTRAINT "skill_nodes_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "skill_nodes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_skill_progress" ADD CONSTRAINT "user_skill_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_skill_progress" ADD CONSTRAINT "user_skill_progress_node_id_fkey" FOREIGN KEY ("node_id") REFERENCES "skill_nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_logs" ADD CONSTRAINT "sync_logs_triggered_by_id_fkey" FOREIGN KEY ("triggered_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_logs" ADD CONSTRAINT "sync_logs_snapshot_id_fkey" FOREIGN KEY ("snapshot_id") REFERENCES "registry_snapshots"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_logs" ADD CONSTRAINT "ai_logs_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- pgvector HNSW Cosine Similarity Index
CREATE INDEX IF NOT EXISTS "knowledge_chunks_embedding_idx"
  ON "knowledge_chunks" USING hnsw ("embedding" vector_cosine_ops);

-- Enable Row Level Security (RLS) on all 9 core tables to block direct Supabase PostgREST public access
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "registry_snapshots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tech_stacks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "presets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "skill_nodes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_skill_progress" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sync_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "knowledge_chunks" ENABLE ROW LEVEL SECURITY;

