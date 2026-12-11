# AGENTS.md — commandercli

## Overview
Production-ready TypeScript CLI template built with Commander.js (ESM, Node 22+, strict TypeScript).

## Architecture Rules
- **Thin Entry**: `src/main.ts` wires `new Command()`, global options, hooks, `CommanderError` (exit 2), `ZodError` (exit 2), and `SIGINT` (exit 130). No global `program` singleton, no `require()`.
- **Command-Based Hybrid**: Each subcommand lives in `src/commands/<name>/` with `command.ts` (CLI wiring), `schemas.ts` (Zod validation), and `services.ts` (pure business logic).
- **Never call `process.exit()` inside `services/`**. Return results or throw typed errors; let `src/main.ts` set `process.exitCode`.
- **Stream Discipline**: Data and `--json` go to `stdout`; logs, warnings, errors, and `--verbose` debug output go to `stderr`. Respect `NO_COLOR=1` and `--quiet`.
- **Config Precedence**: CLI flags > OS env / `.env` > local `.commanderclirc.json` / `config.json` > Zod defaults.

## Commands & Quality Gates
- `npm run dev -- <args>` — Run CLI via `tsx` without building
- `npm run build` — Bundle ESM output with `tsup` (`dist/main.js` + `.d.ts`)
- `npm run type-check` — Run `tsc --noEmit` (`strict`, `noUncheckedIndexedAccess`)
- `npm run lint` — Run ESLint v9 flat config
- `npm run format` — Format with Prettier
- `npm test` — Run Vitest integration tests against built `dist/main.js`

## Conventions
- Use ESM `.js` extensions in relative TypeScript imports.
- Validate all external inputs, env vars, and config files with `zod`.
- Follow Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `test:`, `refactor:`).
