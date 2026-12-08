---
name: allaboutit-cms-rag
description: Governs 1-way readonly Google Sheets/Drive CMS sync into PostgreSQL + Redis (<150ms) and lean FastAPI (:3100) + pgvector RAG Copilot with Server quota proxying. Trigger when building CMS sync connectors, registry validators, Redis cache invalidation, or ai/ RAG endpoints. Do NOT use for local .xlsx files or frontend UI.
---

# AllAboutIT Readonly CMS Sync & Lean AI Copilot RAG

## Global Target & Constraints
Inherits and complies with [target.md](../../.skills/target.md) and [contraint.md](../../.skills/contraint.md).

## 1. 1-Way Readonly CMS Sync (`POST /api/v1/admin/sync`)
- **Readonly Scopes:** Use ONLY `spreadsheets.readonly` and `drive.readonly` on Service Account in Server (`:3000`). Never write back to Sheets/Drive.
- **Fault-Tolerant Parsing:** Map columns by normalized Header Name (never hardcoded `A/B/C`). Derive deterministic kebab-case `slug` from `(layer, name)` when ID is absent.
- **Atomic Rollback (`422`):** Validate GitHub URLs, locked ports, and unique slugs before committing. On error, abort transaction, preserve active `registry_snapshots`, and return `422` with exact `sheet_tab`, `row_number`, and `field_error`.
- **Redis Cache-Aside (`<150ms` p95):** Overwrite `registry:active` and `templates:approved` immediately on commit and trigger `POST http://ai:3100/reindex`.
- **Strict Sync-Only Data Population & Test Cleanup:** System data (`tech_stacks`, `skill_nodes`, `knowledge_chunks`) MUST ONLY be populated via `POST /api/v1/admin/sync` (zero auto-seeding). Integration/E2E sync tests MUST use only `TEST_ADMIN_GITHUB_ID` and roll back/clean up any generated `sync_logs`, `knowledge_chunks`, or temporary `registry_snapshots` immediately after execution.

## 2. Lean AI Architect Copilot (`:3100`)
- **No Framework Bloat:** Use Python 3.12 + `FastAPI` + direct `pgvector` SQL cosine search (`<=>`) + official LLM SDK (`google-genai` / `openai`). Do NOT add LangChain, Neo4j, or extra worker containers.
- **Quota & Streaming Boundary:** Client/CLI call Server `POST /api/v1/ai/ask` (validates JWT `Member+`, checks daily Redis quota -> `429` if exceeded, logs `ai_logs`, proxies to `:3100`).
- **Response Contract:** Return right-sized layers for `Scale`, grounded citations from synced `Knowledge`/`Framework`, copy-pasteable `allaboutit init` command, and tailored `AGENTS.md` snippet.
