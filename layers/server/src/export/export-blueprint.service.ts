import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { TechStack } from '@prisma/client';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { assertOwnership } from '../auth/helpers/ownership.helper.js';
import {
  assertSafePresetPayload,
  EnvInjectionBlockedException,
  isSafeGeneratedEnv,
} from '../common/security/env-injection.validator.js';
import { LOCKED_ENV_PORTS } from '../presets/presets.constants.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { BlueprintFile, GeneratedBlueprint } from './export.types.js';

const LAYER_PORT_MAP: Readonly<Record<string, number>> = {
  gateway: 80,
  edge: 80,
  client: 5000,
  web: 5000,
  server: 3000,
  api: 3000,
  ai: 3100,
  db: 5432,
  database: 5432,
  postgres: 5432,
  cache: 6379,
  redis: 6379,
  desktop: 7000,
  mobile: 8000,
  blockchain: 9000,
};

@Injectable()
export class ExportBlueprintService {
  constructor(private readonly prisma: PrismaService) {}

  async generateBlueprint(
    presetId: string,
    user: AuthenticatedUser,
  ): Promise<GeneratedBlueprint> {
    const preset = await this.prisma.preset.findUnique({ where: { id: presetId } });
    if (!preset) {
      throw new NotFoundException(`Preset "${presetId}" not found`);
    }

    assertOwnership(preset.ownerId, user, false);

    assertSafePresetPayload({
      title: preset.title,
      field: preset.field,
      domain: preset.domain,
      selectedLayersJson: preset.selectedLayersJson,
      generatedEnv: preset.generatedEnv,
    });

    const sanitizedEnv = this.normalizeAndValidateEnv(preset.generatedEnv);
    const layersMap = this.normalizeLayersMap(preset.selectedLayersJson);
    const slugs = this.extractSlugs(layersMap);

    const activeStacks =
      slugs.length > 0
        ? await this.prisma.techStack.findMany({
            where: { slug: { in: slugs }, isActive: true },
          })
        : [];
    const stackBySlug = new Map(activeStacks.map((stack) => [stack.slug, stack]));

    const files: BlueprintFile[] = [
      {
        path: 'README.md',
        driveName: 'README.md',
        content: this.buildReadme({
          presetId: preset.id,
          title: preset.title,
          field: preset.field,
          domain: preset.domain,
          scale: preset.scale,
          layersMap,
          stackBySlug,
        }),
        contentType: 'text/markdown',
      },
      {
        path: 'AGENTS.md',
        driveName: 'AGENTS.md',
        content: this.buildAgentsMd(preset.title, preset.scale),
        contentType: 'text/markdown',
      },
      {
        path: 'docker-compose.yml',
        driveName: 'docker-compose.yml',
        content: this.buildDockerCompose(layersMap),
        contentType: 'application/x-yaml',
      },
      {
        path: 'gateway/Caddyfile',
        driveName: 'Caddyfile',
        content: this.buildCaddyfile(),
        contentType: 'text/plain',
      },
      {
        path: '.env.example',
        driveName: '.env.example',
        content: sanitizedEnv,
        contentType: 'text/plain',
      },
    ];

    return {
      presetId: preset.id,
      title: preset.title,
      field: preset.field,
      domain: preset.domain,
      scale: preset.scale,
      files,
    };
  }

  private normalizeAndValidateEnv(rawEnv: string): string {
    if (!isSafeGeneratedEnv(rawEnv)) {
      throw new EnvInjectionBlockedException('generatedEnv');
    }

    const lines: string[] = [];
    for (const rawLine of rawEnv.split('\n')) {
      const line = rawLine.trim();
      if (!line) {
        continue;
      }
      if (line.startsWith('#')) {
        lines.push(line);
        continue;
      }
      const eqIndex = line.indexOf('=');
      const key = line.slice(0, eqIndex);
      const value = line.slice(eqIndex + 1).trim();

      const lockedPort = LOCKED_ENV_PORTS[key];
      if (lockedPort !== undefined) {
        const parsed = Number.parseInt(value, 10);
        if (!Number.isInteger(parsed) || String(parsed) !== value || parsed !== lockedPort) {
          throw new BadRequestException(
            `generatedEnv port mismatch for ${key}: expected ${lockedPort}`,
          );
        }
      }
      lines.push(`${key}=${value}`);
    }

    if (lines.length === 0) {
      return [
        '# AllAboutIT v_0.0.1 Locked Ports',
        'CL_USER_PORT=5000',
        'SERVER_PORT=3000',
        'AI_PORT=3100',
        'POSTGRES_PORT=5432',
        'REDIS_PORT=6379',
        '',
      ].join('\n');
    }

    return `${lines.join('\n')}\n`;
  }

  private normalizeLayersMap(raw: unknown): Record<string, string[]> {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return {};
    }
    const result: Record<string, string[]> = {};
    for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
      const layer = key.trim().toLowerCase();
      if (typeof val === 'string' && val.trim()) {
        result[layer] = [val.trim()];
      } else if (Array.isArray(val)) {
        const items = val
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim());
        if (items.length > 0) {
          result[layer] = items;
        }
      }
    }
    return result;
  }

  private extractSlugs(layersMap: Record<string, string[]>): string[] {
    const set = new Set<string>();
    for (const slugs of Object.values(layersMap)) {
      for (const slug of slugs) {
        set.add(slug);
      }
    }
    return Array.from(set);
  }

  private buildReadme(input: {
    presetId: string;
    title: string;
    field: string | null;
    domain: string | null;
    scale: string;
    layersMap: Record<string, string[]>;
    stackBySlug: Map<string, TechStack>;
  }): string {
    const rows = Object.entries(input.layersMap).map(([layer, slugs]) => {
      const resolvedNames = slugs.map((slug) => {
        const stack = input.stackBySlug.get(slug);
        return stack ? `${stack.name} (\`${stack.slug}\`)` : `\`${slug}\``;
      });
      const firstStack = input.stackBySlug.get(slugs[0] ?? '');
      const port = firstStack?.defaultPort ?? LAYER_PORT_MAP[layer] ?? '—';
      return `| ${layer} | ${resolvedNames.join(', ')} | ${port} |`;
    });

    const tableContent =
      rows.length > 0
        ? ['| Layer | Tech Stack | Locked Port |', '| :--- | :--- | :--- |', ...rows].join('\n')
        : '| Layer | Tech Stack | Locked Port |\n| :--- | :--- | :--- |\n| client | `client-nextjs` | 5000 |\n| server | `server-nestjs` | 3000 |';

    return [
      `# ${input.title}`,
      '',
      'Generated by **AllAboutIT v_0.0.1** Architecture Blueprint Exporter.',
      '',
      '## Project Metadata',
      '',
      `- **Preset ID:** \`${input.presetId}\``,
      `- **Scale:** \`${input.scale}\``,
      `- **Field:** ${input.field ?? 'General'}`,
      `- **Domain:** ${input.domain ?? 'General'}`,
      '',
      '## Architecture Layer & Port Matrix',
      '',
      tableContent,
      '',
      '## Quick Start (allaboutit-cli)',
      '',
      '```bash',
      `npx allaboutit init --preset ${input.presetId}`,
      'cp .env.example .env',
      'docker compose up -d',
      '```',
      '',
      '## Network Security',
      '',
      '- Only `caddy` binds host ports `80` and `443`.',
      '- PostgreSQL (`5432`) and Redis (`6379`) run strictly inside `data_net` (`internal: true`).',
      '',
    ].join('\n');
  }

  private buildAgentsMd(title: string, scale: string): string {
    return [
      `# AGENTS.md — ${title}`,
      '',
      '## Architecture & Port Governance (AllAboutIT v_0.0.1)',
      '',
      `- **Target Scale:** \`${scale}\``,
      '- **Locked Port Matrix:**',
      '  - Edge Gateway (Caddy): `80` / `443` (Public entry only)',
      '  - Client Web Portal: `5000` (Internal `edge_net`)',
      '  - Server Core API: `3000` (Internal `edge_net` + `data_net`)',
      '  - AI Copilot: `3100` (Reserved for `v_0.0.2`, internal `edge_net` + `data_net`)',
      '  - PostgreSQL + pgvector: `5432` (Internal `data_net` only)',
      '  - Redis: `6379` (Internal `data_net` only)',
      '  - Reserved Ports (`v_0.1.0+`): `7000` (Desktop), `8000` (Mobile), `9000` (Blockchain)',
      '',
      '## Mandatory Rules for AI Coding Agents',
      '',
      '1. Never bind host `ports:` for `client`, `server`, `ai`, `postgres`, or `redis` in `docker-compose.yml`.',
      '2. Never attach `caddy` or `client` to `data_net`.',
      '3. Never hardcode secrets, API keys, or `localhost:3000` inside Client components.',
      '4. Validate all environment variables at startup and enforce ownership checks (`owner_id === user.id`).',
      '',
    ].join('\n');
  }

  private buildDockerCompose(layersMap: Record<string, string[]>): string {
    const hasAi = Object.prototype.hasOwnProperty.call(layersMap, 'ai');
    const lines = [
      'services:',
      '  caddy:',
      '    image: caddy:2-alpine',
      '    restart: unless-stopped',
      '    ports:',
      '      - "80:80"',
      '      - "443:443"',
      '    volumes:',
      '      - ./gateway/Caddyfile:/etc/caddy/Caddyfile:ro',
      '    depends_on:',
      '      - client',
      '      - server',
      '    networks:',
      '      - edge_net',
      '',
      '  client:',
      '    build:',
      '      context: ./layers/client',
      '    restart: unless-stopped',
      '    expose:',
      '      - "5000"',
      '    env_file:',
      '      - .env',
      '    depends_on:',
      '      - server',
      '    networks:',
      '      - edge_net',
      '',
      '  server:',
      '    build:',
      '      context: ./layers/server',
      '    restart: unless-stopped',
      '    expose:',
      '      - "3000"',
      '    env_file:',
      '      - .env',
      '    depends_on:',
      '      - postgres',
      '      - redis',
      '    networks:',
      '      - edge_net',
      '      - data_net',
      '',
    ];

    if (hasAi) {
      lines.push(
        '  # Reserved for v_0.0.2 AI Copilot activation',
        '  ai:',
        '    build:',
        '      context: ./layers/ai',
        '    restart: unless-stopped',
        '    expose:',
        '      - "3100"',
        '    env_file:',
        '      - .env',
        '    depends_on:',
        '      - postgres',
        '      - redis',
        '    networks:',
        '      - edge_net',
        '      - data_net',
        '',
      );
    }

    lines.push(
      '  postgres:',
      '    image: pgvector/pgvector:pg16',
      '    restart: unless-stopped',
      '    expose:',
      '      - "5432"',
      '    environment:',
      '      POSTGRES_USER: ${POSTGRES_USER:-postgres}',
      '      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-postgres}',
      '      POSTGRES_DB: ${POSTGRES_DB:-allaboutit}',
      '    volumes:',
      '      - pg_data:/var/lib/postgresql/data',
      '    networks:',
      '      - data_net',
      '',
      '  redis:',
      '    image: redis:7-alpine',
      '    restart: unless-stopped',
      '    expose:',
      '      - "6379"',
      '    networks:',
      '      - data_net',
      '',
      'networks:',
      '  edge_net:',
      '    driver: bridge',
      '  data_net:',
      '    driver: bridge',
      '    internal: true',
      '',
      'volumes:',
      '  pg_data:',
      '',
    );

    return lines.join('\n');
  }

  private buildCaddyfile(): string {
    return [
      '{$SITE_ADDRESS:localhost} {',
      '  header {',
      '    X-Content-Type-Options "nosniff"',
      '    X-Frame-Options "DENY"',
      '    Referrer-Policy "strict-origin-when-cross-origin"',
      '    -Server',
      '  }',
      '',
      '  handle /api/* {',
      '    reverse_proxy server:3000 {',
      '      flush_interval -1',
      '    }',
      '  }',
      '',
      '  # Reserved for v_0.0.2 AI Copilot (:3100)',
      '  handle /ai/* {',
      '    respond "AI Copilot is reserved for v_0.0.2" 503',
      '  }',
      '',
      '  handle /* {',
      '    reverse_proxy client:5000',
      '  }',
      '}',
      '',
    ].join('\n');
  }
}
