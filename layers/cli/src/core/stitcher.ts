import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { LOCKED_PORTS, RESERVED_PORTS } from '@allaboutit/shared';

export type StitchLayer = 'client' | 'server' | 'ai' | 'cli';

export interface StitchWorkspaceOptions {
  projectDir: string;
  projectName?: string;
  layers?: StitchLayer[];
  scale?: string;
  generatedEnv?: string;
}

export interface StitchWorkspaceResult {
  layers: StitchLayer[];
  generatedFiles: string[];
}

export const CLI_PORT_MATRIX = {
  GATEWAY_HTTP_PORT: LOCKED_PORTS.GATEWAY_HTTP_PORT,
  GATEWAY_HTTPS_PORT: LOCKED_PORTS.GATEWAY_HTTPS_PORT,
  CLIENT_PORT: LOCKED_PORTS.CL_USER_PORT,
  SERVER_PORT: LOCKED_PORTS.SERVER_PORT,
  AI_PORT: LOCKED_PORTS.AI_PORT,
  POSTGRES_PORT: LOCKED_PORTS.POSTGRES_PORT,
  REDIS_PORT: LOCKED_PORTS.REDIS_PORT,
} as const;

const KNOWN_LAYERS: readonly StitchLayer[] = ['client', 'server', 'ai', 'cli'];

function assertNoReservedServicePorts(): void {
  const activePorts = Object.values(CLI_PORT_MATRIX);
  for (const port of activePorts) {
    if (RESERVED_PORTS.includes(port)) {
      throw new Error(`Port ${port} is reserved for v_0.1.0+ and cannot be used in v_0.0.1`);
    }
  }
}

export async function detectWorkspaceLayers(projectDir: string): Promise<StitchLayer[]> {
  const layersDir = path.join(projectDir, 'layers');
  if (!existsSync(layersDir)) {
    return [];
  }
  const entries = await readdir(layersDir, { withFileTypes: true });
  const detected: StitchLayer[] = [];
  for (const layer of KNOWN_LAYERS) {
    if (entries.some((e) => e.isDirectory() && e.name === layer)) {
      detected.push(layer);
    }
  }
  return detected;
}

export function renderCaddyfile(layers: StitchLayer[]): string {
  const hasClient = layers.includes('client');
  const hasServer = layers.includes('server');
  const hasAi = layers.includes('ai');

  const blocks: string[] = [
    `{`,
    `\temail {$ACME_EMAIL:admin@allaboutit.local}`,
    `}`,
    ``,
    `{$SITE_ADDRESS:localhost} {`,
    `\tencode zstd gzip`,
    ``,
    `\theader {`,
    `\t\tStrict-Transport-Security "max-age=31536000; includeSubDomains; preload"`,
    `\t\tX-Content-Type-Options "nosniff"`,
    `\t\tX-Frame-Options "DENY"`,
    `\t\tReferrer-Policy "strict-origin-when-cross-origin"`,
    `\t\tPermissions-Policy "camera=(), microphone=(), geolocation=()"`,
    `\t\t-Server`,
    `\t}`,
    ``,
    `\thandle /edge/health {`,
    `\t\theader Content-Type application/json`,
    `\t\trespond \`{"status":"ok","layer":"edge"}\` 200`,
    `\t}`,
  ];

  if (hasServer) {
    blocks.push(
      ``,
      `\thandle /api/* {`,
      `\t\treverse_proxy server:{$SERVER_PORT} {`,
      `\t\t\tflush_interval -1`,
      `\t\t}`,
      `\t}`,
    );
  }

  if (hasAi) {
    blocks.push(
      ``,
      `\thandle /ai/* {`,
      `\t\treverse_proxy ai:{$AI_PORT} {`,
      `\t\t\tflush_interval -1`,
      `\t\t}`,
      `\t}`,
    );
  }

  if (hasClient) {
    blocks.push(
      ``,
      `\thandle /* {`,
      `\t\treverse_proxy client:{$CLIENT_PORT}`,
      `\t}`,
    );
  }

  blocks.push(`}`, ``);
  return blocks.join('\n');
}

export function renderDockerCompose(layers: StitchLayer[], projectName = 'allaboutit'): string {
  const hasClient = layers.includes('client');
  const hasServer = layers.includes('server');
  const hasAi = layers.includes('ai');
  const needsDataNet = hasServer || hasAi;

  const lines: string[] = [
    `name: ${projectName.toLowerCase().replace(/[^a-z0-9_-]/g, '-') || 'allaboutit'}`,
    ``,
    `networks:`,
    `  edge_net:`,
    `    driver: bridge`,
  ];

  if (needsDataNet) {
    lines.push(`  data_net:`, `    driver: bridge`, `    internal: true`);
  }

  lines.push(
    ``,
    `services:`,
    `  caddy:`,
    `    image: caddy:2.11-alpine`,
    `    restart: unless-stopped`,
    `    ports:`,
    `      - "${CLI_PORT_MATRIX.GATEWAY_HTTP_PORT}:80"`,
    `      - "${CLI_PORT_MATRIX.GATEWAY_HTTPS_PORT}:443"`,
    `    environment:`,
    `      SITE_ADDRESS: \${SITE_ADDRESS:-localhost}`,
    `      ACME_EMAIL: \${ACME_EMAIL:-admin@allaboutit.local}`,
    `      CLIENT_PORT: \${CLIENT_PORT:-${CLI_PORT_MATRIX.CLIENT_PORT}}`,
    `      SERVER_PORT: \${SERVER_PORT:-${CLI_PORT_MATRIX.SERVER_PORT}}`,
    `      AI_PORT: \${AI_PORT:-${CLI_PORT_MATRIX.AI_PORT}}`,
    `    volumes:`,
    `      - ./gateway/Caddyfile:/etc/caddy/Caddyfile:ro`,
    `    networks:`,
    `      - edge_net`,
  );

  if (hasClient) {
    lines.push(
      ``,
      `  client:`,
      `    build: ./layers/client`,
      `    expose:`,
      `      - "\${CLIENT_PORT:-${CLI_PORT_MATRIX.CLIENT_PORT}}"`,
      `    environment:`,
      `      CLIENT_PORT: \${CLIENT_PORT:-${CLI_PORT_MATRIX.CLIENT_PORT}}`,
      `    networks:`,
      `      - edge_net`,
    );
  }

  if (hasServer) {
    lines.push(
      ``,
      `  server:`,
      `    build: ./layers/server`,
      `    expose:`,
      `      - "\${SERVER_PORT:-${CLI_PORT_MATRIX.SERVER_PORT}}"`,
      `    environment:`,
      `      SERVER_PORT: \${SERVER_PORT:-${CLI_PORT_MATRIX.SERVER_PORT}}`,
      `      DATABASE_URL: \${DATABASE_URL}`,
      `      REDIS_URL: \${REDIS_URL}`,
      `    networks:`,
      `      - edge_net`,
      `      - data_net`,
    );
  }

  if (hasAi) {
    lines.push(
      ``,
      `  ai:`,
      `    build: ./layers/ai`,
      `    expose:`,
      `      - "\${AI_PORT:-${CLI_PORT_MATRIX.AI_PORT}}"`,
      `    environment:`,
      `      AI_PORT: \${AI_PORT:-${CLI_PORT_MATRIX.AI_PORT}}`,
      `      DATABASE_URL: \${DATABASE_URL}`,
      `    networks:`,
      `      - edge_net`,
      `      - data_net`,
    );
  }

  if (needsDataNet) {
    lines.push(
      ``,
      `  postgres:`,
      `    image: pgvector/pgvector:pg16`,
      `    expose:`,
      `      - "\${POSTGRES_PORT:-${CLI_PORT_MATRIX.POSTGRES_PORT}}"`,
      `    environment:`,
      `      POSTGRES_DB: \${POSTGRES_DB:-app_db}`,
      `      POSTGRES_USER: \${POSTGRES_USER:-postgres}`,
      `      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD:-change_me}`,
      `    networks:`,
      `      - data_net`,
      ``,
      `  redis:`,
      `    image: redis:7-alpine`,
      `    expose:`,
      `      - "\${REDIS_PORT:-${CLI_PORT_MATRIX.REDIS_PORT}}"`,
      `    networks:`,
      `      - data_net`,
    );
  }

  lines.push(``);
  return lines.join('\n');
}

export function renderEnvExample(layers: StitchLayer[], generatedEnv?: string): string {
  if (generatedEnv && generatedEnv.trim().length > 0) {
    return `${generatedEnv.trim()}\n`;
  }

  const lines: string[] = [
    `# AllAboutIT Multi-Layer Environment Contract (v_0.0.1)`,
    `SITE_ADDRESS=localhost`,
    `ACME_EMAIL=admin@allaboutit.local`,
    `GATEWAY_HTTP_PORT=${CLI_PORT_MATRIX.GATEWAY_HTTP_PORT}`,
    `GATEWAY_HTTPS_PORT=${CLI_PORT_MATRIX.GATEWAY_HTTPS_PORT}`,
    `CORS_ALLOWED_ORIGINS=http://localhost,http://localhost:${CLI_PORT_MATRIX.CLIENT_PORT}`,
  ];

  if (layers.includes('client')) {
    lines.push(
      ``,
      `# Layer: client`,
      `CLIENT_PORT=${CLI_PORT_MATRIX.CLIENT_PORT}`,
      `NEXT_PUBLIC_API_BASE_URL=/api`,
    );
  }

  if (layers.includes('server')) {
    lines.push(
      ``,
      `# Layer: server`,
      `SERVER_PORT=${CLI_PORT_MATRIX.SERVER_PORT}`,
      `POSTGRES_PORT=${CLI_PORT_MATRIX.POSTGRES_PORT}`,
      `POSTGRES_DB=app_db`,
      `POSTGRES_USER=postgres`,
      `POSTGRES_PASSWORD=change_me`,
      `DATABASE_URL=postgresql://postgres:change_me@postgres:${CLI_PORT_MATRIX.POSTGRES_PORT}/app_db`,
      `REDIS_PORT=${CLI_PORT_MATRIX.REDIS_PORT}`,
      `REDIS_URL=redis://redis:${CLI_PORT_MATRIX.REDIS_PORT}`,
      `JWT_SECRET=change_me_jwt_secret`,
    );
  }

  if (layers.includes('ai')) {
    lines.push(
      ``,
      `# Layer: ai`,
      `AI_PORT=${CLI_PORT_MATRIX.AI_PORT}`,
      `AI_SERVICE_URL=http://ai:${CLI_PORT_MATRIX.AI_PORT}`,
      `LLM_API_KEY=`,
    );
  }

  if (layers.includes('cli')) {
    lines.push(``, `# Layer: cli`, `ALLABOUTIT_API_URL=http://localhost:${CLI_PORT_MATRIX.SERVER_PORT}`);
  }

  lines.push(``);
  return lines.join('\n');
}

export async function renderRootAgentsMd(
  projectDir: string,
  layers: StitchLayer[],
  scale?: string,
): Promise<string> {
  const sections: string[] = [
    `# Project AGENTS.md (Stitched by AllAboutIT CLI)`,
    ``,
    scale ? `- **Target Scale:** \`${scale}\`` : `- **Topology:** AllAboutIT v_0.0.1 7-Layer Architecture`,
    `- **Active Layers:** ${layers.length > 0 ? layers.map((l) => `\`${l}\``).join(', ') : 'none'}`,
    ``,
    `## Locked Port Matrix`,
    `- Edge Gateway (Caddy): \`${CLI_PORT_MATRIX.GATEWAY_HTTP_PORT}\` / \`${CLI_PORT_MATRIX.GATEWAY_HTTPS_PORT}\``,
    `- Client: \`${CLI_PORT_MATRIX.CLIENT_PORT}\``,
    `- Server: \`${CLI_PORT_MATRIX.SERVER_PORT}\``,
    `- AI Copilot: \`${CLI_PORT_MATRIX.AI_PORT}\``,
    `- PostgreSQL: \`${CLI_PORT_MATRIX.POSTGRES_PORT}\` (internal \`data_net\`)`,
    `- Redis: \`${CLI_PORT_MATRIX.REDIS_PORT}\` (internal \`data_net\`)`,
    ``,
    `## Cross-Layer Governance`,
    `- Only Caddy binds host ports 80/443; internal services use \`expose:\` only.`,
    `- Never hardcode ports, URLs, or secrets; load all configuration via \`.env\`.`,
  ];

  for (const layer of layers) {
    const layerAgentsPath = path.join(projectDir, 'layers', layer, 'AGENTS.md');
    if (existsSync(layerAgentsPath)) {
      const content = (await readFile(layerAgentsPath, 'utf8')).trim();
      if (content.length > 0) {
        sections.push(``, `---`, ``, `## Layer: ${layer}`, ``, content);
      }
    }
  }

  sections.push(``);
  return sections.join('\n');
}

export async function stitchWorkspace(
  options: StitchWorkspaceOptions,
): Promise<StitchWorkspaceResult> {
  assertNoReservedServicePorts();

  const detected = await detectWorkspaceLayers(options.projectDir);
  const mergedSet = new Set<StitchLayer>([...detected, ...(options.layers ?? [])]);
  const layers = KNOWN_LAYERS.filter((layer) => mergedSet.has(layer));

  const gatewayDir = path.join(options.projectDir, 'gateway');
  await mkdir(gatewayDir, { recursive: true });

  const caddyPath = path.join(gatewayDir, 'Caddyfile');
  const composePath = path.join(options.projectDir, 'docker-compose.yml');
  const envExamplePath = path.join(options.projectDir, '.env.example');
  const agentsPath = path.join(options.projectDir, 'AGENTS.md');

  await writeFile(caddyPath, renderCaddyfile(layers), 'utf8');
  await writeFile(composePath, renderDockerCompose(layers, options.projectName), 'utf8');
  await writeFile(envExamplePath, renderEnvExample(layers, options.generatedEnv), 'utf8');
  await writeFile(agentsPath, await renderRootAgentsMd(options.projectDir, layers, options.scale), 'utf8');

  return {
    layers,
    generatedFiles: ['gateway/Caddyfile', 'docker-compose.yml', '.env.example', 'AGENTS.md'],
  };
}
