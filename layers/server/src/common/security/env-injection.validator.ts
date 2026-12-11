import { BadRequestException } from '@nestjs/common';
import {
  registerDecorator,
  type ValidationArguments,
  type ValidationError,
  type ValidationOptions,
} from 'class-validator';

export const ENV_INJECTION_ERROR_CODE = 'ENV_INJECTION_BLOCKED';
export const NO_ENV_OR_COMMAND_INJECTION_CONSTRAINT = 'noEnvOrCommandInjection';

/**
 * Execution-hijacking environment variables. Compared case-insensitively.
 * Any of these inside a generated `.env` could load attacker code into Node, Python,
 * Ruby, Perl, JVM, .NET, the dynamic linker, Git or the shell itself.
 */
export const DANGEROUS_ENV_KEYS: ReadonlySet<string> = new Set([
  'NODE_OPTIONS',
  'LD_PRELOAD',
  'LD_LIBRARY_PATH',
  'PATH',
  'PYTHONPATH',
  'PYTHONSTARTUP',
  'PERL5OPT',
  'RUBYOPT',
  'JAVA_TOOL_OPTIONS',
  '_JAVA_OPTIONS',
  'BASH_ENV',
  'ENV',
  'IFS',
  'SHELL',
  'COMSPEC',
  'PROMPT_COMMAND',
  'ZDOTDIR',
  'DYLD_INSERT_LIBRARIES',
  'DYLD_LIBRARY_PATH',
  'SSLKEYLOGFILE',
  'GIT_SSH_COMMAND',
  'GIT_EXEC_PATH',
  'NPM_CONFIG_SCRIPT_SHELL',
  'DOTNET_STARTUP_HOOKS',
]);

export const ENV_LINE_PATTERN = /^[A-Z][A-Z0-9_]{0,63}=[^\r\n\0]*$/;

// Null byte (raw or URL-encoded), command substitution, backticks, ${...} expansion.
const SUBSTITUTION_PATTERNS: readonly RegExp[] = [/\0/, /%00/i, /\$\(/, /`/, /\$\{/];
const LINE_BREAK_PATTERN = /[\r\n]/;
// Shell operators & command chaining: ; && || | > <
const SHELL_OPERATOR_PATTERN = /[;|<>]|&&/;

export type InjectionScanMode = 'text' | 'layers' | 'env';

export class EnvInjectionBlockedException extends BadRequestException {
  constructor(field = 'payload') {
    // Never echo the offending value back to the caller.
    super({
      message: `${field} contains a forbidden environment variable or command injection sequence`,
      error: ENV_INJECTION_ERROR_CODE,
    });
  }
}

function hasSubstitutionOrNullByte(value: string): boolean {
  return SUBSTITUTION_PATTERNS.some((pattern) => pattern.test(value));
}

/** Free text (title/field/domain): no null bytes, substitutions or line injection. */
export function isSafeTextValue(value: string): boolean {
  return !hasSubstitutionOrNullByte(value) && !LINE_BREAK_PATTERN.test(value);
}

/** Identifiers (layer keys / stack slugs): text rules + no shell operators. */
export function isSafeShellToken(value: string): boolean {
  return isSafeTextValue(value) && !SHELL_OPERATOR_PATTERN.test(value);
}

export function isDangerousEnvKey(key: string): boolean {
  return DANGEROUS_ENV_KEYS.has(key.trim().toUpperCase());
}

/** Returns true when every non-comment line is `KEY=VALUE` and free of injection sequences. */
export function isSafeGeneratedEnv(rawEnv: string): boolean {
  if (/\0/.test(rawEnv) || /%00/i.test(rawEnv)) {
    return false;
  }

  for (const rawLine of rawEnv.split('\n')) {
    if (rawLine.includes('\r')) {
      return false;
    }
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    if (!ENV_LINE_PATTERN.test(line)) {
      return false;
    }

    const eqIndex = line.indexOf('=');
    const key = line.slice(0, eqIndex);
    const value = line.slice(eqIndex + 1);
    if (isDangerousEnvKey(key) || hasSubstitutionOrNullByte(value)) {
      return false;
    }
    if (SHELL_OPERATOR_PATTERN.test(value)) {
      return false;
    }
  }

  return true;
}

export function isSafeLayersMap(raw: unknown): boolean {
  if (raw === null || raw === undefined) {
    return true;
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    // Shape errors are reported by the regular validators.
    return true;
  }

  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!isSafeShellToken(key) || isDangerousEnvKey(key)) {
      return false;
    }
    const items = Array.isArray(value) ? value : [value];
    for (const item of items) {
      if (typeof item === 'string' && !isSafeShellToken(item)) {
        return false;
      }
    }
  }
  return true;
}

export function isSafeByMode(value: unknown, mode: InjectionScanMode): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  if (mode === 'layers') {
    return isSafeLayersMap(value);
  }
  if (typeof value !== 'string') {
    return true;
  }
  return mode === 'env' ? isSafeGeneratedEnv(value) : isSafeTextValue(value);
}

/**
 * class-validator decorator. Pair with `SecureValidationPipe` so violations surface as
 * `400 ENV_INJECTION_BLOCKED` instead of a generic validation error.
 */
export function NoEnvOrCommandInjection(
  mode: InjectionScanMode = 'text',
  validationOptions?: ValidationOptions,
): PropertyDecorator {
  return (target: object, propertyName: string | symbol) => {
    registerDecorator({
      name: NO_ENV_OR_COMMAND_INJECTION_CONSTRAINT,
      target: target.constructor,
      propertyName: propertyName.toString(),
      constraints: [mode],
      options: validationOptions,
      validator: {
        validate(value: unknown, args: ValidationArguments): boolean {
          return isSafeByMode(value, args.constraints[0] as InjectionScanMode);
        },
        defaultMessage(args: ValidationArguments): string {
          return `${args.property} contains a forbidden environment variable or command injection sequence`;
        },
      },
    });
  };
}

export function hasInjectionViolation(errors: readonly ValidationError[]): boolean {
  return errors.some(
    (error) =>
      (error.constraints !== undefined &&
        NO_ENV_OR_COMMAND_INJECTION_CONSTRAINT in error.constraints) ||
      (error.children !== undefined && hasInjectionViolation(error.children)),
  );
}

export interface PresetPayloadLike {
  title?: unknown;
  field?: unknown;
  domain?: unknown;
  selectedLayersJson?: unknown;
  generatedEnv?: unknown;
}

/** Service-level defense in depth for every Preset create/update path. */
export function assertSafePresetPayload(payload: PresetPayloadLike): void {
  const textFields = ['title', 'field', 'domain'] as const;
  for (const field of textFields) {
    if (!isSafeByMode(payload[field], 'text')) {
      throw new EnvInjectionBlockedException(field);
    }
  }
  if (!isSafeByMode(payload.selectedLayersJson, 'layers')) {
    throw new EnvInjectionBlockedException('selectedLayersJson');
  }
  if (!isSafeByMode(payload.generatedEnv, 'env')) {
    throw new EnvInjectionBlockedException('generatedEnv');
  }
}
