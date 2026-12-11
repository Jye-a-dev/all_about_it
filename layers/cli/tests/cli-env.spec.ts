import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_API_URL, resolveCliConfig } from '../src/config/cli-env.js';

describe('resolveCliConfig', () => {
  const originalApiUrl = process.env.ALLABOUTIT_API_URL;
  const originalHome = process.env.ALLABOUTIT_HOME;

  beforeEach(() => {
    delete process.env.ALLABOUTIT_API_URL;
    delete process.env.ALLABOUTIT_HOME;
  });

  afterEach(() => {
    if (originalApiUrl !== undefined) {
      process.env.ALLABOUTIT_API_URL = originalApiUrl;
    } else {
      delete process.env.ALLABOUTIT_API_URL;
    }
    if (originalHome !== undefined) {
      process.env.ALLABOUTIT_HOME = originalHome;
    } else {
      delete process.env.ALLABOUTIT_HOME;
    }
  });

  it('defaults to http://localhost:3000 when flag and env are absent', () => {
    const cfg = resolveCliConfig({ skipDotenv: true });
    expect(cfg.apiUrl).toBe('http://localhost:3000');
    expect(cfg.apiUrl).toBe(DEFAULT_API_URL);
  });

  it('uses ALLABOUTIT_API_URL when --api-url flag is not passed', () => {
    process.env.ALLABOUTIT_API_URL = 'https://staging.example.com/';
    const cfg = resolveCliConfig({ skipDotenv: true });
    expect(cfg.apiUrl).toBe('https://staging.example.com');
  });

  it('prioritizes --api-url flag over ALLABOUTIT_API_URL and default', () => {
    process.env.ALLABOUTIT_API_URL = 'https://env.example.com';
    const cfg = resolveCliConfig({
      apiUrl: 'http://localhost:3000/',
      skipDotenv: true,
    });
    expect(cfg.apiUrl).toBe('http://localhost:3000');
  });

  it('rejects malformed URLs and non-http protocols', () => {
    expect(() => resolveCliConfig({ apiUrl: 'not-a-url', skipDotenv: true })).toThrow();
    expect(() => resolveCliConfig({ apiUrl: 'ftp://example.com', skipDotenv: true })).toThrow();
  });
});
