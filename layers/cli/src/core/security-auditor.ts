import { existsSync } from 'node:fs';
import { chmod, readdir, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { LOCKED_PORTS, RESERVED_PORTS } from '@allaboutit/shared';
import { getAuthFilePath, maskSecret } from './auth-store.js';
import { CLI_PORT_MATRIX } from './stitcher.js';

export type AuditCategory = 'context' | 'infra-ports' | 'security-scan' | 'env-git';
export type AuditSeverity = 'error' | 'warn' | 'pass';

export interface AuditFinding {
  id: string;
  category: AuditCategory;
  severity: AuditSeverity;
  file?: string;
  line?: number;
  message: string;
  fixable?: boolean;
}

export interface AuditSummary {
  errors: number;
  warnings: number;
  passed: number;
  fixable: number;
}

export interface AuditReport {
  projectDir: string;
  findings: AuditFinding[];
  summary: AuditSummary;
  appliedFixes: string[];
}

export interface RunDoctorAuditOptions {
  projectDir: string;
  homeDir: string;
  fix?: boolean;
}

const SKIP_DIRS = new Set(['node_modules', 'dist', '.next', 'coverage', '.git']);
const ALLOWED_CONFIG_FILES = new Set([
  'cli-env.ts',
  'stitcher.ts',
  'security-auditor.ts',
  'env.ts',
  'env.validation.ts',
]);
const CODE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);

const PORT_KEY_EXPECTATIONS: Record<string, number> = {
  GATEWAY_HTTP_PORT: LOCKED_PORTS.GATEWAY_HTTP_PORT,
  GATEWAY_HTTPS_PORT: LOCKED_PORTS.GATEWAY_HTTPS_PORT,
  CL_USER_PORT: LOCKED_PORTS.CL_USER_PORT,
  CLIENT_PORT: CLI_PORT_MATRIX.CLIENT_PORT,
  CL_ADMIN_PORT: LOCKED_PORTS.CL_ADMIN_PORT,
  SERVER_PORT: LOCKED_PORTS.SERVER_PORT,
  PORT: LOCKED_PORTS.PORT,
  AI_PORT: LOCKED_PORTS.AI_PORT,
  POSTGRES_PORT: LOCKED_PORTS.POSTGRES_PORT,
  REDIS_PORT: LOCKED_PORTS.REDIS_PORT,
};

const HARDCODED_URL_PATTERNS: readonly RegExp[] = [
  /https?:\/\/localhost:(3000|5000|3100)\b/i,
  /https?:\/\/127\.0\.0\.1:(3000|5000|3100)\b/i,
  /\b127\.0\.0\.1:(3000|5000|3100)\b/,
];

const SECRET_PATTERNS: readonly { name: string; regex: RegExp }[] = [
  { name: 'OpenAI/Anthropic-style API key', regex: /\bsk-[A-Za-z0-9_-]{16,}\b/ },
  { name: 'GitHub PAT', regex: /\bghp_[A-Za-z0-9]{20,}\b/ },
  { name: 'GitHub OAuth token', regex: /\bgho_[A-Za-z0-9]{20,}\b/ },
  { name: 'AWS Access Key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Private Key block', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  {
    name: 'Hardcoded JWT_SECRET',
    regex: /\bJWT_SECRET\s*=\s*["']([^"'\s]{8,})["']/,
  },
  {
    name: 'Hardcoded DATABASE_URL credential',
    regex: /\bDATABASE_URL\s*=\s*["']postgres(?:ql)?:\/\/[^:\s"']+:[^@\s"']+@(?!\[)[^"']+["']/i,
  },
];

function isTestFile(fileName: string): boolean {
  return (
    fileName.endsWith('.spec.ts') ||
    fileName.endsWith('.spec.tsx') ||
    fileName.endsWith('.test.ts') ||
    fileName.endsWith('.test.tsx')
  );
}

function toRelPath(projectDir: string, targetPath: string): string {
  return path.relative(projectDir, targetPath).replace(/\\/g, '/') || '.';
}

async function listLayerDirs(projectDir: string): Promise<string[]> {
  const layersDir = path.join(projectDir, 'layers');
  if (!existsSync(layersDir)) {
    return [];
  }
  const entries = await readdir(layersDir, { withFileTypes: true });
  return entries.filter((e) => e.isDirectory()).map((e) => e.name);
}

async function collectScanFiles(dir: string, results: string[] = []): Promise<string[]> {
  if (!existsSync(dir)) {
    return results;
  }
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await collectScanFiles(fullPath, results);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (CODE_EXTENSIONS.has(ext) && !isTestFile(entry.name) && !ALLOWED_CONFIG_FILES.has(entry.name)) {
        results.push(fullPath);
      }
    }
  }
  return results;
}

async function auditContext(projectDir: string, layers: string[]): Promise<AuditFinding[]> {
  const findings: AuditFinding[] = [];
  const agentsPath = path.join(projectDir, 'AGENTS.md');

  if (!existsSync(agentsPath)) {
    findings.push({
      id: 'ctx-agents-missing',
      category: 'context',
      severity: 'error',
      file: 'AGENTS.md',
      message: 'Missing root AGENTS.md governance file.',
    });
  } else {
    const content = await readFile(agentsPath, 'utf8');
    const missingRefs = layers.filter((layer) => !content.toLowerCase().includes(layer.toLowerCase()));
    if (layers.length > 0 && missingRefs.length > 0 && !content.includes('7-layer') && !content.includes('7 tầng')) {
      findings.push({
        id: 'ctx-agents-layers',
        category: 'context',
        severity: 'warn',
        file: 'AGENTS.md',
        message: `AGENTS.md does not reference active layer(s): ${missingRefs.join(', ')}.`,
      });
    } else {
      findings.push({
        id: 'ctx-agents-ok',
        category: 'context',
        severity: 'pass',
        file: 'AGENTS.md',
        message: 'Root AGENTS.md governance file verified.',
      });
    }
  }

  if (layers.length > 0) {
    const caddyPath = path.join(projectDir, 'gateway', 'Caddyfile');
    const composePath = path.join(projectDir, 'docker-compose.yml');
    if (!existsSync(caddyPath)) {
      findings.push({
        id: 'ctx-caddy-missing',
        category: 'context',
        severity: 'error',
        file: 'gateway/Caddyfile',
        message: 'Missing gateway/Caddyfile in multi-layer workspace.',
      });
    }
    if (!existsSync(composePath)) {
      findings.push({
        id: 'ctx-compose-missing',
        category: 'context',
        severity: 'error',
        file: 'docker-compose.yml',
        message: 'Missing docker-compose.yml in multi-layer workspace.',
      });
    }
  }

  return findings;
}

function parseEnvLines(content: string): Array<{ key: string; value: string; line: number }> {
  const rows: Array<{ key: string; value: string; line: number }> = [];
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i]?.trim() ?? '';
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    if (!/^[A-Z0-9_]+$/.test(key)) continue;
    let value = trimmed.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    rows.push({ key, value, line: i + 1 });
  }
  return rows;
}

function extractYamlServiceBlock(content: string, serviceName: string): string | null {
  const lines = content.split(/\r?\n/);
  const headerRegex = new RegExp(`^\\s{2}${serviceName}:\\s*$`);
  const nextServiceRegex = /^\s{2}[a-zA-Z0-9_-]+:\s*$/;
  const topLevelRegex = /^[a-zA-Z0-9_-]+:\s*$/;

  let startIdx = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (headerRegex.test(lines[i] ?? '')) {
      startIdx = i;
      break;
    }
  }
  if (startIdx === -1) return null;

  const blockLines: string[] = [lines[startIdx] ?? ''];
  for (let i = startIdx + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    if (line.trim().startsWith('#')) continue;
    if (topLevelRegex.test(line) || nextServiceRegex.test(line)) {
      break;
    }
    blockLines.push(line);
  }
  return blockLines.join('\n');
}

async function auditInfraPorts(projectDir: string, layers: string[]): Promise<AuditFinding[]> {
  const findings: AuditFinding[] = [];

  for (const envFile of ['.env', '.env.example']) {
    const envPath = path.join(projectDir, envFile);
    if (!existsSync(envPath)) continue;
    const content = await readFile(envPath, 'utf8');
    for (const row of parseEnvLines(content)) {
      const expected = PORT_KEY_EXPECTATIONS[row.key];
      if (expected === undefined) continue;
      const parsed = Number(row.value);
      if (!Number.isInteger(parsed)) {
        findings.push({
          id: `infra-env-invalid-${row.key}`,
          category: 'infra-ports',
          severity: 'error',
          file: envFile,
          line: row.line,
          message: `Invalid port value for ${row.key} in ${envFile}.`,
        });
      } else if (RESERVED_PORTS.includes(parsed)) {
        findings.push({
          id: `infra-env-reserved-${row.key}`,
          category: 'infra-ports',
          severity: 'error',
          file: envFile,
          line: row.line,
          message: `${row.key} must not use reserved v_0.1.0+ port ${parsed}.`,
        });
      } else if (parsed !== expected) {
        findings.push({
          id: `infra-env-mismatch-${row.key}`,
          category: 'infra-ports',
          severity: 'error',
          file: envFile,
          line: row.line,
          message: `${row.key}=${parsed} violates locked port contract (expected ${expected}).`,
        });
      }
    }
  }

  const composePath = path.join(projectDir, 'docker-compose.yml');
  if (existsSync(composePath)) {
    const composeContent = await readFile(composePath, 'utf8');
    const composeLines = composeContent.split(/\r?\n/);

    for (const reserved of RESERVED_PORTS) {
      const reservedRegex = new RegExp(`(?<![0-9])${reserved}(?![0-9])`);
      composeLines.forEach((line, idx) => {
        if (!line.trim().startsWith('#') && reservedRegex.test(line)) {
          findings.push({
            id: `infra-compose-reserved-${reserved}-${idx + 1}`,
            category: 'infra-ports',
            severity: 'error',
            file: 'docker-compose.yml',
            line: idx + 1,
            message: `docker-compose.yml references reserved v_0.1.0+ port ${reserved}.`,
          });
        }
      });
    }

    let hasDataService = false;
    for (const dataSvc of ['postgres', 'redis']) {
      const block = extractYamlServiceBlock(composeContent, dataSvc);
      if (!block) continue;
      hasDataService = true;
      if (/^\s+ports:\s*$/m.test(block)) {
        findings.push({
          id: `infra-compose-host-port-${dataSvc}`,
          category: 'infra-ports',
          severity: 'error',
          file: 'docker-compose.yml',
          message: `Service "${dataSvc}" must not expose host ports; use internal data_net with expose: only.`,
        });
      }
    }

    if (hasDataService) {
      const hasInternalDataNet = /data_net:[\s\S]*?internal:\s*true/m.test(composeContent);
      if (!hasInternalDataNet) {
        findings.push({
          id: 'infra-compose-data-net',
          category: 'infra-ports',
          severity: 'error',
          file: 'docker-compose.yml',
          message: 'docker-compose.yml must define data_net with internal: true for database/cache isolation.',
        });
      }
    }

    findings.push({
      id: 'infra-compose-checked',
      category: 'infra-ports',
      severity: 'pass',
      file: 'docker-compose.yml',
      message: 'docker-compose.yml network and port matrix checked.',
    });
  }

  const caddyPath = path.join(projectDir, 'gateway', 'Caddyfile');
  if (existsSync(caddyPath)) {
    const caddyContent = await readFile(caddyPath, 'utf8');
    const requiredDirectives = [
      'Strict-Transport-Security',
      'X-Frame-Options',
      'X-Content-Type-Options',
      '-Server',
    ];
    for (const directive of requiredDirectives) {
      if (!caddyContent.includes(directive)) {
        findings.push({
          id: `infra-caddy-missing-${directive.toLowerCase()}`,
          category: 'infra-ports',
          severity: 'error',
          file: 'gateway/Caddyfile',
          message: `gateway/Caddyfile is missing required security directive "${directive}".`,
        });
      }
    }

    const hasApiRoute = caddyContent.includes('handle /api/*') || layers.includes('server');
    if (hasApiRoute && !caddyContent.includes('flush_interval -1')) {
      findings.push({
        id: 'infra-caddy-flush-interval',
        category: 'infra-ports',
        severity: 'error',
        file: 'gateway/Caddyfile',
        message: 'gateway/Caddyfile must configure "flush_interval -1" on /api/* for SSE streaming.',
      });
    }

    for (const reserved of RESERVED_PORTS) {
      const reservedRegex = new RegExp(`(?<![0-9])${reserved}(?![0-9])`);
      const caddyLines = caddyContent.split(/\r?\n/);
      caddyLines.forEach((line, idx) => {
        if (!line.trim().startsWith('#') && reservedRegex.test(line)) {
          findings.push({
            id: `infra-caddy-reserved-${reserved}-${idx + 1}`,
            category: 'infra-ports',
            severity: 'error',
            file: 'gateway/Caddyfile',
            line: idx + 1,
            message: `gateway/Caddyfile references reserved v_0.1.0+ port ${reserved}.`,
          });
        }
      });
    }

    findings.push({
      id: 'infra-caddy-checked',
      category: 'infra-ports',
      severity: 'pass',
      file: 'gateway/Caddyfile',
      message: 'gateway/Caddyfile edge hardening directives checked.',
    });
  }

  return findings;
}

async function auditSecurityScan(
  projectDir: string,
  layers: string[],
  homeDir: string,
): Promise<AuditFinding[]> {
  const findings: AuditFinding[] = [];
  const filesToScan: string[] = [];

  for (const layer of layers) {
    const srcDir = path.join(projectDir, 'layers', layer, 'src');
    await collectScanFiles(srcDir, filesToScan);

    for (const nextConfigName of ['next.config.ts', 'next.config.mjs', 'next.config.js']) {
      const nextConfigPath = path.join(projectDir, 'layers', layer, nextConfigName);
      if (existsSync(nextConfigPath)) {
        filesToScan.push(nextConfigPath);
      }
    }
  }

  for (const filePath of filesToScan) {
    const relPath = toRelPath(projectDir, filePath);
    const content = await readFile(filePath, 'utf8');
    const lines = content.split(/\r?\n/);
    const isClientSrc = relPath.startsWith('layers/client/src/');
    const isNextConfig = /next\.config\.(ts|mjs|js)$/.test(relPath);
    const isSecurityGuardFile = relPath === 'layers/client/src/lib/security-guard.ts';

    for (let i = 0; i < lines.length; i += 1) {
      const lineText = lines[i] ?? '';
      const lineNum = i + 1;

      for (const pattern of HARDCODED_URL_PATTERNS) {
        if (pattern.test(lineText)) {
          findings.push({
            id: `sec-hardcoded-url-${relPath}-${lineNum}`,
            category: 'security-scan',
            severity: 'error',
            file: relPath,
            line: lineNum,
            message: 'Hardcoded internal localhost/127.0.0.1 service URL/port detected.',
          });
          break;
        }
      }

      for (const secretPattern of SECRET_PATTERNS) {
        const match = secretPattern.regex.exec(lineText);
        if (match) {
          const rawSecret = match[1] ?? match[0];
          const masked = maskSecret(rawSecret);
          findings.push({
            id: `sec-secret-leak-${relPath}-${lineNum}`,
            category: 'security-scan',
            severity: 'error',
            file: relPath,
            line: lineNum,
            message: `Potential ${secretPattern.name} detected (${masked}).`,
          });
        }
      }

      if (isClientSrc) {
        if (lineText.includes('dangerouslySetInnerHTML')) {
          findings.push({
            id: `sec-xss-innerhtml-${relPath}-${lineNum}`,
            category: 'security-scan',
            severity: 'error',
            file: relPath,
            line: lineNum,
            message: 'Unsafe dangerouslySetInnerHTML usage detected in client source.',
          });
        }
        if (/\beval\s*\(/.test(lineText) || /\bnew\s+Function\s*\(/.test(lineText)) {
          findings.push({
            id: `sec-xss-eval-${relPath}-${lineNum}`,
            category: 'security-scan',
            severity: 'error',
            file: relPath,
            line: lineNum,
            message: 'Unsafe dynamic code execution (eval / new Function) detected.',
          });
        }
        if (!isSecurityGuardFile && /javascript:/i.test(lineText)) {
          findings.push({
            id: `sec-xss-js-uri-${relPath}-${lineNum}`,
            category: 'security-scan',
            severity: 'error',
            file: relPath,
            line: lineNum,
            message: 'Unsafe javascript: URI scheme detected in client source.',
          });
        }
      }

      if (isNextConfig && /productionBrowserSourceMaps\s*:\s*true/.test(lineText)) {
        findings.push({
          id: `sec-sourcemap-enabled-${relPath}-${lineNum}`,
          category: 'security-scan',
          severity: 'error',
          file: relPath,
          line: lineNum,
          message: 'productionBrowserSourceMaps must be false to prevent source code leakage.',
        });
      }
    }
  }

  const authFilePath = getAuthFilePath(homeDir);
  if (existsSync(authFilePath) && process.platform !== 'win32') {
    const info = await stat(authFilePath);
    if ((info.mode & 0o077) !== 0) {
      findings.push({
        id: 'sec-auth-file-perms',
        category: 'security-scan',
        severity: 'error',
        file: authFilePath,
        message: 'CLI auth.json has overly permissive file mode; expected 0600.',
        fixable: true,
      });
    }
  }

  if (findings.length === 0) {
    findings.push({
      id: 'sec-scan-clean',
      category: 'security-scan',
      severity: 'pass',
      message: `Scanned ${filesToScan.length} source files with zero security violations.`,
    });
  }

  return findings;
}

async function auditEnvGit(projectDir: string, layers: string[]): Promise<AuditFinding[]> {
  const findings: AuditFinding[] = [];
  const gitignorePath = path.join(projectDir, '.gitignore');

  if (!existsSync(gitignorePath)) {
    findings.push({
      id: 'env-gitignore-missing',
      category: 'env-git',
      severity: 'error',
      file: '.gitignore',
      message: 'Missing .gitignore file; .env secrets could be committed.',
    });
  } else {
    const content = await readFile(gitignorePath, 'utf8');
    const blocksEnv = content
      .split(/\r?\n/)
      .some((line) => line.trim() === '.env' || line.trim() === '.env*');
    if (!blocksEnv) {
      findings.push({
        id: 'env-gitignore-no-env',
        category: 'env-git',
        severity: 'error',
        file: '.gitignore',
        message: '.gitignore must explicitly ignore .env files.',
      });
    } else {
      findings.push({
        id: 'env-gitignore-ok',
        category: 'env-git',
        severity: 'pass',
        file: '.gitignore',
        message: '.gitignore properly ignores .env files.',
      });
    }
  }

  for (const layer of layers) {
    const nestedGit = path.join(projectDir, 'layers', layer, '.git');
    if (existsSync(nestedGit)) {
      findings.push({
        id: `env-nested-git-${layer}`,
        category: 'env-git',
        severity: 'warn',
        file: `layers/${layer}/.git`,
        message: `Nested .git metadata found in layers/${layer}/.git (must be stripped).`,
        fixable: true,
      });
    }
  }

  return findings;
}

async function applyAutoFixes(
  projectDir: string,
  layers: string[],
  homeDir: string,
): Promise<string[]> {
  const applied: string[] = [];

  for (const layer of layers) {
    const nestedGit = path.join(projectDir, 'layers', layer, '.git');
    if (existsSync(nestedGit)) {
      await rm(nestedGit, { recursive: true, force: true });
      applied.push(`Removed nested ${toRelPath(projectDir, nestedGit)}`);
    }
  }

  const authFilePath = getAuthFilePath(homeDir);
  if (existsSync(authFilePath) && process.platform !== 'win32') {
    const info = await stat(authFilePath);
    if ((info.mode & 0o077) !== 0) {
      await chmod(authFilePath, 0o600);
      applied.push(`Tightened permissions to 0600 on ${authFilePath}`);
    }
  }

  return applied;
}

function summarizeFindings(findings: AuditFinding[]): AuditSummary {
  let errors = 0;
  let warnings = 0;
  let passed = 0;
  let fixable = 0;

  for (const f of findings) {
    if (f.severity === 'error') errors += 1;
    else if (f.severity === 'warn') warnings += 1;
    else passed += 1;
    if (f.fixable) fixable += 1;
  }

  return { errors, warnings, passed, fixable };
}

export async function runDoctorAudit(options: RunDoctorAuditOptions): Promise<AuditReport> {
  const projectDir = path.resolve(options.projectDir);
  const layers = await listLayerDirs(projectDir);
  const appliedFixes = options.fix
    ? await applyAutoFixes(projectDir, layers, options.homeDir)
    : [];

  const findings: AuditFinding[] = [
    ...(await auditContext(projectDir, layers)),
    ...(await auditInfraPorts(projectDir, layers)),
    ...(await auditSecurityScan(projectDir, layers, options.homeDir)),
    ...(await auditEnvGit(projectDir, layers)),
  ];

  return {
    projectDir,
    findings,
    summary: summarizeFindings(findings),
    appliedFixes,
  };
}
