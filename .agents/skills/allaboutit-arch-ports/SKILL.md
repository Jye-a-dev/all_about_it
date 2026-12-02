---
name: allaboutit-arch-ports
description: Enforces AllAboutIT v_0.0.1 7-layer topology, locked ports (Caddy 80/443, Web 5000, Server 3000, AI 3100, DB 5432, Redis 6379, reserved 7000/8000/9000), Docker internal network isolation, and allaboutit-cli multi-layer scaffolding standards. Trigger when editing Docker, Caddyfile, .env, network bindings, or cli/ commands. Do NOT use for UI styling or business logic.
---

# AllAboutIT Infrastructure, Ports & CLI Stitcher

## Global Target & Constraints
Inherits and complies with [target.md](../../.skills/target.md) and [contraint.md](../../.skills/contraint.md).

## 1. Network & Port Governance
- **Public Entry Only:** Bind host ports ONLY on `caddy` (`80`, `443`). Internal services (`cl_user:5000`, `cl_admin:5100`, `server:3000`, `ai:3100`, `postgres:5432`, `redis:6379`) use `expose:` only.
- **Network Split:** `edge_net` connects `caddy`, `cl_user`, `cl_admin`, `server`, `ai`. `data_net` (`internal: true`) connects ONLY `server`, `ai`, `postgres`, `redis`.
- **Caddy Streaming:** Set `flush_interval -1` on `/api/*` and `/ai/*` proxies so SSE/LLM streams never buffer.
- **Startup Validation:** Validate all `.env` ports and URLs at startup via `Zod` or `Pydantic`.
- **Mandatory Framework-Clone & Task Scope:** Never hand-roll/stub `cl_user`, `cl_admin`, `server`, `ai`, or `cli`. Always `git clone` from the `Framework` `*_Template` repo, remove inner `.git`, and strictly respect task boundaries (`T-001` = Edge/Caddy only; `T-002+` = DB/Redis/Apps).

## 2. `allaboutit-cli` Scaffolding & DX Rules
- **Offline Guest Commands:** `init`, `add <layer>`, `env sync`, `doctor` must work without login using ETag cache at `~/.allaboutit/cache.json`.
- **Auth Commands:** `login` (GitHub Device Flow -> `~/.allaboutit/auth.json` chmod `0600`) and `ask` (calls Server `/api/v1/ai/ask`, never `:3100` directly).
- **Stitching Output:** `init` refuses non-empty dirs without `--force`, strips template `.git`, runs fresh `git init`, and auto-generates `/gateway/Caddyfile`, `docker-compose.yml`, `.env.example`, and merged root `AGENTS.md`. `doctor` exits with code `1` on hardcoded ports/secrets or missing `AGENTS.md`.
