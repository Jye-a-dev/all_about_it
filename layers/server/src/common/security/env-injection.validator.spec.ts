import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CreatePresetDto, UpdatePresetDto } from '../../presets/dto/presets.dto.js';
import {
  assertSafePresetPayload,
  DANGEROUS_ENV_KEYS,
  ENV_INJECTION_ERROR_CODE,
  EnvInjectionBlockedException,
  isSafeGeneratedEnv,
  isSafeLayersMap,
  isSafeTextValue,
} from './env-injection.validator.js';
import { SecureValidationPipe } from './secure-validation.pipe.js';

const SAFE_ENV = [
  '# AllAboutIT v_0.0.1 Locked Ports (packages/shared/env-contract.json)',
  'CL_USER_PORT=5000',
  'SERVER_PORT=3000',
  'DATABASE_URL=postgresql://app:pw@postgres:5432/app?sslmode=disable&connect_timeout=5',
  'APP_NAME="AllAboutIT Preset"',
  'EMPTY_VALUE=',
  '',
].join('\n');

const MALICIOUS_ENVS = [
  'NODE_OPTIONS=--require=/tmp/evil.js',
  'LD_PRELOAD=/tmp/x.so',
  'PATH=/evil:$PATH',
  'node_options=--require=/tmp/evil.js',
  'export LD_PRELOAD=/tmp/x.so',
  'APP_NAME=$(whoami)',
  'APP_NAME=`id`',
  'APP_NAME=${HOME}',
  'APP_NAME=safe\0evil',
  'APP_NAME=safe%00evil',
  'APP_NAME=a;rm -rf /',
  'APP_NAME=a && curl evil',
  'APP_NAME=a || curl evil',
  'APP_NAME=a | sh',
  'APP_NAME=a > /etc/passwd',
  'APP_NAME=a < /etc/shadow',
  'APP_NAME=safe\r\nADMIN_SECRET=1',
  '1BAD=value',
  'NO_EQUALS_SIGN',
];

describe('EnvInjectionValidator (T-017)', () => {
  it('covers every mandated execution-hijacking env key', () => {
    const mandated = [
      'NODE_OPTIONS', 'LD_PRELOAD', 'LD_LIBRARY_PATH', 'PATH', 'PYTHONPATH', 'PYTHONSTARTUP',
      'PERL5OPT', 'RUBYOPT', 'JAVA_TOOL_OPTIONS', '_JAVA_OPTIONS', 'BASH_ENV', 'ENV', 'IFS',
      'SHELL', 'COMSPEC', 'PROMPT_COMMAND', 'ZDOTDIR', 'DYLD_INSERT_LIBRARIES',
      'DYLD_LIBRARY_PATH', 'SSLKEYLOGFILE', 'GIT_SSH_COMMAND', 'GIT_EXEC_PATH',
      'NPM_CONFIG_SCRIPT_SHELL', 'DOTNET_STARTUP_HOOKS',
    ];
    for (const key of mandated) {
      expect(DANGEROUS_ENV_KEYS.has(key)).toBe(true);
      expect(isSafeGeneratedEnv(`${key}=x`)).toBe(false);
    }
  });

  it('accepts a well-formed generatedEnv and rejects every injection vector', () => {
    expect(isSafeGeneratedEnv(SAFE_ENV)).toBe(true);
    for (const env of MALICIOUS_ENVS) {
      expect(isSafeGeneratedEnv(`SERVER_PORT=3000\n${env}\n`), env).toBe(false);
    }
  });

  it('blocks null bytes, substitution and CR/LF line injection in free-text fields', () => {
    expect(isSafeTextValue('SaaS E-Commerce | Modular & Fast')).toBe(true);
    for (const value of ['a\0b', 'a%00b', '$(whoami)', '`id`', '${HOME}', 'x\nADMIN_SECRET=1', 'x\rY']) {
      expect(isSafeTextValue(value), JSON.stringify(value)).toBe(false);
    }
  });

  it('blocks injection in selectedLayersJson keys and slugs', () => {
    expect(isSafeLayersMap({ client: 'client-nextjs', server: ['server-nestjs'] })).toBe(true);
    expect(isSafeLayersMap({ server: 'server-nestjs;id' })).toBe(false);
    expect(isSafeLayersMap({ server: ['ok', '$(whoami)'] })).toBe(false);
    expect(isSafeLayersMap({ 'server\nADMIN_SECRET=1': 'x' })).toBe(false);
    expect(isSafeLayersMap({ NODE_OPTIONS: 'x' })).toBe(false);
  });

  it('assertSafePresetPayload throws 400 ENV_INJECTION_BLOCKED without echoing the payload', () => {
    const payload = 'Preset\nADMIN_SECRET=1';
    let caught: unknown;
    try {
      assertSafePresetPayload({ title: payload });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(EnvInjectionBlockedException);
    const exception = caught as EnvInjectionBlockedException;
    expect(exception.getStatus()).toBe(400);
    const body = exception.getResponse() as Record<string, unknown>;
    expect(body.error).toBe(ENV_INJECTION_ERROR_CODE);
    expect(JSON.stringify(body)).not.toContain('ADMIN_SECRET');

    expect(() =>
      assertSafePresetPayload({
        title: 'Valid',
        field: 'Web',
        domain: 'SaaS',
        selectedLayersJson: { server: 'server-nestjs' },
        generatedEnv: SAFE_ENV,
      }),
    ).not.toThrow();
  });

  it('@NoEnvOrCommandInjection on Create/UpdatePresetDto surfaces as ENV_INJECTION_BLOCKED via SecureValidationPipe', async () => {
    const pipe = new SecureValidationPipe();
    const base = { title: 'Valid', scale: 'Solo', selectedLayersJson: { server: 'server-nestjs' } };

    await expect(
      pipe.transform(base, { type: 'body', metatype: CreatePresetDto }),
    ).resolves.toBeInstanceOf(CreatePresetDto);

    const hostile: Array<[typeof CreatePresetDto | typeof UpdatePresetDto, Record<string, unknown>]> = [
      [CreatePresetDto, { ...base, generatedEnv: 'NODE_OPTIONS=--require=/tmp/evil.js' }],
      [CreatePresetDto, { ...base, title: 'x$(whoami)' }],
      [CreatePresetDto, { ...base, domain: 'x\nADMIN_SECRET=1' }],
      [UpdatePresetDto, { field: '`id`' }],
      [UpdatePresetDto, { selectedLayersJson: { server: 'a&&b' } }],
    ];
    for (const [metatype, body] of hostile) {
      const error: unknown = await pipe
        .transform(body, { type: 'body', metatype })
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(EnvInjectionBlockedException);
    }

    // Non-injection validation errors keep the stock Nest message format.
    const plain: unknown = await new SecureValidationPipe()
      .transform({ ...base, title: 'x' }, { type: 'body', metatype: CreatePresetDto })
      .catch((e: unknown) => e);
    expect(plain).not.toBeInstanceOf(EnvInjectionBlockedException);
    expect(plain).toBeInstanceOf(BadRequestException);
  });
});
