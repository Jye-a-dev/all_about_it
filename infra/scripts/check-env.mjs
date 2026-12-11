#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');
const CONTRACT_PATH = path.join(REPO_ROOT, 'packages', 'shared', 'env-contract.json');

function loadContract() {
  if (!fs.existsSync(CONTRACT_PATH)) {
    console.error(`[FAIL] Missing env contract at ${path.relative(REPO_ROOT, CONTRACT_PATH)}`);
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(CONTRACT_PATH, 'utf8'));
}

function parseEnvFile(filePath) {
  const entries = new Map();
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const key = line.slice(0, eqIndex).trim();
    if (!/^[A-Z0-9_]+$/.test(key)) {
      continue;
    }
    let val = line.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    entries.set(key, val);
  }
  return entries;
}

function hasPlaceholder(value, patterns) {
  const lower = value.trim().toLowerCase();
  return patterns.some((pattern) => lower.includes(pattern.toLowerCase()));
}

function validateLayer(layerName, envPath, examplePath, contract) {
  const errors = [];
  const rows = [];

  if (!fs.existsSync(examplePath)) {
    errors.push(`Missing template file: ${path.relative(REPO_ROOT, examplePath)}`);
    return { errors, rows };
  }
  if (!fs.existsSync(envPath)) {
    if (layerName === 'cli') {
      rows.push({ key: '(env file)', status: 'OPTIONAL-ABSENT (.env.example verified)' });
      return { errors, rows };
    }
    errors.push(`Missing env file: ${path.relative(REPO_ROOT, envPath)}`);
    return { errors, rows };
  }

  const exampleMap = parseEnvFile(examplePath);
  const fileMap = parseEnvFile(envPath);
  const effectiveMap = new Map(fileMap);

  // Allow explicit shell env overrides (supports fail-fast negative tests without editing .env)
  for (const key of new Set([...exampleMap.keys(), ...fileMap.keys()])) {
    if (Object.prototype.hasOwnProperty.call(process.env, key)) {
      effectiveMap.set(key, process.env[key] ?? '');
    }
  }

  const layerContract = contract.layers[layerName] ?? { required: [], optional_until_feature: {} };
  const requiredSet = new Set(layerContract.required ?? []);
  const optionalSet = new Set(Object.values(layerContract.optional_until_feature ?? {}).flat());
  const localDevOnlySet = new Set([
    ...(contract.local_dev_only ?? []),
    ...(layerContract.local_dev_only ?? []),
  ]);
  const nodeEnv = effectiveMap.get('NODE_ENV') ?? 'development';

  // 1. Key sync check (.env vs .env.example)
  for (const key of exampleMap.keys()) {
    if (!effectiveMap.has(key)) {
      if (localDevOnlySet.has(key)) {
        rows.push({ key, status: 'LOCAL-ONLY-ABSENT (masked)' });
        continue;
      }
      errors.push(`[${layerName}] Missing key in .env (present in .env.example): ${key}`);
      rows.push({ key, status: 'MISSING / INVALID (missing key)' });
    }
  }

  // 2. Required & placeholder check
  for (const key of effectiveMap.keys()) {
    const val = effectiveMap.get(key) ?? '';
    if (localDevOnlySet.has(key)) {
      if (nodeEnv === 'production' && val.trim().length > 0) {
        errors.push(`[${layerName}] Security violation: ${key} must NOT be set in production`);
        rows.push({ key, status: 'FORBIDDEN IN PRODUCTION (masked)' });
      } else {
        rows.push({
          key,
          status: val.trim().length === 0 ? 'LOCAL-ONLY-EMPTY (masked)' : 'LOCAL-ONLY-SET (masked)',
        });
      }
      continue;
    }

    const isRequired =
      requiredSet.has(key) ||
      (nodeEnv === 'production' &&
        (layerContract.optional_until_feature?.['T-005_auth']?.includes(key) ||
          layerContract.optional_until_feature?.['T-006_T-007_cms_sync']?.includes(key)));

    if (isRequired) {
      if (val.trim().length === 0) {
        errors.push(`[${layerName}] Required variable is empty: ${key}`);
        rows.push({ key, status: 'MISSING / INVALID (empty)' });
        continue;
      }
      if (hasPlaceholder(val, contract.placeholderPatterns)) {
        errors.push(`[${layerName}] Required variable still uses placeholder: ${key}`);
        rows.push({ key, status: 'MISSING / INVALID (placeholder)' });
        continue;
      }
      rows.push({ key, status: 'OK (masked)' });
    } else if (optionalSet.has(key)) {
      rows.push({
        key,
        status: val.trim().length === 0 ? 'OPTIONAL-EMPTY (masked)' : 'OK (masked)',
      });
    } else {
      rows.push({ key, status: 'OK (masked)' });
    }
  }

  // 3. Locked ports & reserved ports check
  const reservedSet = new Set(contract.reservedPorts ?? [7000, 8000, 9000]);
  for (const [portKey, expectedPort] of Object.entries(contract.lockedPorts ?? {})) {
    if (!effectiveMap.has(portKey)) {
      continue;
    }
    const rawPort = effectiveMap.get(portKey) ?? '';
    const parsedPort = Number(rawPort);
    if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      errors.push(`[${layerName}] Invalid port number for ${portKey}`);
      continue;
    }
    if (reservedSet.has(parsedPort)) {
      errors.push(`[${layerName}] ${portKey} must NOT use reserved v_0.1.0+ port`);
      continue;
    }
    if (parsedPort !== expectedPort) {
      errors.push(`[${layerName}] ${portKey} violates locked port contract (expected ${expectedPort})`);
    }
  }

  return { errors, rows };
}

function checkGitSecretGuardrail() {
  const errors = [];
  let trackedFiles = [];
  try {
    const output = execFileSync('git', ['ls-files', '-z'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
    trackedFiles = output.split('\0').filter(Boolean);
  } catch (error) {
    errors.push(`Failed to run git ls-files: ${error instanceof Error ? error.message : String(error)}`);
    return { errors, checkedCount: 0 };
  }

  const forbiddenPatterns = [
    {
      name: 'tracked .env file',
      test: (filePath) =>
        /(^|\/)\.env($|[._])/i.test(filePath) && !/\.env\.example$/i.test(filePath),
    },
    {
      name: 'tracked certificate/key file',
      test: (filePath) => /\.(crt|pem|key)$/i.test(filePath),
    },
    {
      name: 'tracked credential JSON',
      test: (filePath) => /(service-account|credentials).*\.json$/i.test(filePath),
    },
  ];

  for (const filePath of trackedFiles) {
    for (const rule of forbiddenPatterns) {
      if (rule.test(filePath)) {
        errors.push(`Git Secret Guardrail violation (${rule.name}): ${filePath}`);
      }
    }
  }

  return { errors, checkedCount: trackedFiles.length };
}

function resolveTargets(layerArg) {
  if (layerArg) {
    if (layerArg === 'root') {
      return [
        {
          name: 'root',
          envPath: path.join(REPO_ROOT, '.env'),
          examplePath: path.join(REPO_ROOT, '.env.example'),
        },
      ];
    }
    const layerDir = path.join(REPO_ROOT, 'layers', layerArg);
    return [
      {
        name: layerArg,
        envPath: path.join(layerDir, '.env'),
        examplePath: path.join(layerDir, '.env.example'),
      },
    ];
  }

  const targets = [
    {
      name: 'root',
      envPath: path.join(REPO_ROOT, '.env'),
      examplePath: path.join(REPO_ROOT, '.env.example'),
    },
  ];

  const layersDir = path.join(REPO_ROOT, 'layers');
  if (fs.existsSync(layersDir)) {
    for (const entry of fs.readdirSync(layersDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) {
        continue;
      }
      const dir = path.join(layersDir, entry.name);
      if (fs.existsSync(path.join(dir, '.env')) || fs.existsSync(path.join(dir, '.env.example'))) {
        targets.push({
          name: entry.name,
          envPath: path.join(dir, '.env'),
          examplePath: path.join(dir, '.env.example'),
        });
      }
    }
  }

  return targets;
}

function main() {
  const args = process.argv.slice(2);
  const layerFlag = args.find((arg) => arg.startsWith('--layer='));
  const layerArg = layerFlag ? layerFlag.split('=')[1]?.trim() : undefined;

  const contract = loadContract();
  const targets = resolveTargets(layerArg);
  const allErrors = [];

  console.log(`=== AllAboutIT Env & Secret Guardrail (v${contract.version}) ===`);

  for (const target of targets) {
    const { errors, rows } = validateLayer(target.name, target.envPath, target.examplePath, contract);
    console.log(`\n[Layer: ${target.name}]`);
    for (const row of rows) {
      console.log(`  - ${row.key}: ${row.status}`);
    }
    allErrors.push(...errors);
  }

  const gitResult = checkGitSecretGuardrail();
  console.log(`\n[Git Secret Guardrail] Checked ${gitResult.checkedCount} tracked files.`);
  allErrors.push(...gitResult.errors);

  if (allErrors.length > 0) {
    console.error('\n[FAIL] Environment / Secret Guardrail checks failed:');
    for (const err of allErrors) {
      console.error(`  x ${err}`);
    }
    process.exit(1);
  }

  console.log('\n[PASS] All environment and secret guardrail checks passed (values masked).');
}

main();
