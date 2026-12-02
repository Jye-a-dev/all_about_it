# AGENTS.md

## Architecture & Coding Standards (`nest_template`)

- **ESM & TypeScript Strict:** Project uses `"type": "module"` (`module: "nodenext"`), `strict: true`, and `noUncheckedIndexedAccess: true`. Use `.js` extensions for relative imports and avoid `any`. Path alias `@/*` maps to `src/*`.
- **Feature-Based Modularity:** Place domain features under `src/modules/<feature>/` (`controllers/`, `services/`, `dto/`, `entities/`, `<feature>.module.ts`). Keep `main.ts` and `AppModule` free of business logic.
- **Thin Controllers & Injectable Services:** Controllers handle routing, validation, and OpenAPI metadata only. Put all business logic in `@Injectable()` Services.
- **Validation & Swagger:** Every DTO must use `class-validator` + `@nestjs/swagger` (`@ApiProperty` / `@ApiPropertyOptional`, `PartialType` from `@nestjs/swagger`). Every controller/endpoint must include `@ApiTags`, `@ApiOperation`, and `@ApiResponse` so `/docs` stays up to date.
- **Error Handling & Responses:** Never duplicate `try/catch` in controllers. Throw NestJS `HttpException` subclasses; `HttpExceptionFilter` formats errors and `TransformInterceptor` wraps success responses.
- **Environment & Commits:** Validate all env vars in `src/config/env.validation.ts` using Zod (fail-fast). Follow Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`).

## NestJS Platform & Testing Notes

- This repo uses NestJS v12, Zod v4, ESLint v10 Flat Config, SWC builder (`nest-cli.json`), and Vitest (`npm test`, `npm run test:e2e`, `vi.fn()`).
- Telemetry is wired via `@nestjs/observe` (`OBSERVE_APP_KEY` / `OBSERVE_APP_SECRET` in `.env`).
