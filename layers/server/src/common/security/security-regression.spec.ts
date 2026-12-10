import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { AuthController } from '../../auth/auth.controller.js';
import { CalculatorController } from '../../calculator/calculator.controller.js';

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('Server Security Regression Audit', () => {
  const srcRoot = join(process.cwd(), 'src');

  it('enforces strict @Throttle limits on sensitive auth and calculator endpoints', () => {
    const reflector = new Reflector();

    // T-017 policy: brute-force/OTP endpoints 5-10/min, OAuth redirects & refresh 20/min.
    const authLimits: Record<string, number> = {
      login: 5,
      requestEmailCode: 5,
      verifyEmailCode: 10,
      githubDeviceStart: 10,
      githubRedirect: 20,
      googleRedirect: 20,
      refresh: 20,
    };
    for (const [handlerName, limit] of Object.entries(authLimits)) {
      const handler = Object.getOwnPropertyDescriptor(AuthController.prototype, handlerName)
        ?.value as (...args: unknown[]) => unknown;
      expect(handler).toBeDefined();
      expect(reflector.get<number>('THROTTLER:LIMITdefault', handler)).toBe(limit);
      expect(reflector.get<number>('THROTTLER:TTLdefault', handler)).toBe(60000);
    }

    const estimateHandler = Object.getOwnPropertyDescriptor(
      CalculatorController.prototype,
      'estimate',
    )?.value as (...args: unknown[]) => unknown;
    expect(estimateHandler).toBeDefined();
    expect(reflector.get<number>('THROTTLER:LIMITdefault', estimateHandler)).toBe(30);
    expect(reflector.get<number>('THROTTLER:TTLdefault', estimateHandler)).toBe(60000);
  });

  it('contains zero githubAccessTokenEncrypted leaks, zero $queryRawUnsafe, and zero forbidden keywords in src/', () => {
    const files = collectTsFiles(srcRoot);
    expect(files.length).toBeGreaterThan(0);

    const tokenFieldViolations: string[] = [];
    const rawSqlViolations: string[] = [];
    const forbiddenKeywordViolations: string[] = [];

    const forbiddenPatterns = [
      /\bCheckpointGate\b/,
      /\bcheckpoint_results\b/,
      /\bInviteCode\b/,
      /\bMentor\b/i,
      /\bCollab\b/i,
      /\bLecturer\b/i,
      /\bClassroom\b/i,
      /\bnew Function\s*\(/,
      /origin\s*:\s*['"]\*['"]/,
    ];

    for (const filePath of files) {
      const content = readFileSync(filePath, 'utf8');
      const normalizedPath = filePath.replace(/\\/g, '/');

      if (/\$queryRawUnsafe|\$executeRawUnsafe/.test(content)) {
        rawSqlViolations.push(normalizedPath);
      }

      if (content.includes('githubAccessTokenEncrypted')) {
        const isAllowedWriteOnly = normalizedPath.endsWith('/auth/auth.service.ts');
        if (!isAllowedWriteOnly || /githubAccessTokenEncrypted\s*:\s*true/.test(content)) {
          tokenFieldViolations.push(normalizedPath);
        }
      }

      for (const pattern of forbiddenPatterns) {
        if (pattern.test(content)) {
          forbiddenKeywordViolations.push(`${normalizedPath} (${pattern.source})`);
        }
      }
    }

    expect(tokenFieldViolations).toEqual([]);
    expect(rawSqlViolations).toEqual([]);
    expect(forbiddenKeywordViolations).toEqual([]);
  });
});
