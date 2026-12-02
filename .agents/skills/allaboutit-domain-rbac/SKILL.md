---
name: allaboutit-domain-rbac
description: Enforces AllAboutIT v_0.0.1 immutable product boundaries (no Quiz, Checkpoint Gate, Mentor, Collab, or Class), 4-role RBAC (Guest, Member, Contributor, Admin), mandatory owner_id == user.id checks, and Scale-aware anti-over-engineering rules. Trigger when designing Prisma schemas, migrations, API guards, presets, or calculator rules. Do NOT use for Docker or CSS.
---

# AllAboutIT Domain Guardrails, 4-Role RBAC & Ownership

## Global Target & Constraints
Inherits and complies with [target.md](../../.skills/target.md) and [contraint.md](../../.skills/contraint.md).

## 1. Domain Exclusions & Core Entities
- **Zero Tolerance Exclusions:** Never create `Quiz`, `Checkpoint Gate` (`SCR-04`, `DB-05`), `Mentor`, `Lecturer`, `Class`, `InviteCode`, or team sharing entities/routes.
- **Core PostgreSQL Tables:** `users`, `registry_snapshots`, `templates`, `presets`, `skill_nodes`, `user_skill_progress` (self-marked only), `ai_logs`, `knowledge_chunks`.
- **Scale Guardrails:** Recommend Modular Monolith (`Client :5000` + `Server :3000`) for `Solo`/`ĐAMH`; allow `Client + Server + AI (:3100)` behind Caddy for `ĐATN`/`Start Up`. Warn against microservices/K8s bloat.

## 2. Unified Auth, 4-Role RBAC & Ownership
- **Auth:** GitHub OAuth (Web) + Device Flow (CLI) -> JWT `{ sub, role }`. Default role is strictly `member`; block self-assigning `admin`/`contributor`.
- **Roles:**
  - `Guest`: Read `status = 'published'` content/registry, use Calculator & local CLI. Denied Presets (`401`), `ask` (`401`), Export (`401`), `/admin` (`403`).
  - `Member`: `Guest` + CRUD own `presets`, `POST /api/v1/ai/ask` (daily Redis quota), 1-Click Export to Drive (`drive.file`) / GitHub (`public_repo`/`repo`, 10/day quota).
  - `Contributor`: `Member` + submit draft articles/templates to `pending_review` (cannot mutate live records).
  - `Admin`: Full Registry governance, trigger `/api/v1/admin/sync` & `/telemetry/sync`, approve `pending_review`.
- **Mandatory Ownership Check:** Every read/write on `presets`, `ai_logs`, or `export-*` MUST enforce `resource.owner_id === currentUser.id` in the service layer, returning `403 Forbidden` on mismatch.
