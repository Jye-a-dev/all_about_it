import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_API_URL, DEFAULT_WEB_URL, resolveCliConfig } from '../src/config/cli-env.js';

describe('resolveCliConfig', () => {
  const originalApiUrl = process.env.ALLABOUTIT_API_URL;
  const originalWebUrl = process.env.ALLABOUTIT_WEB_URL;
  const originalHome = process.env.ALLABOUTIT_HOME;
  const originalCacheDir = process.env.ALLABOUTIT_CACHE_DIR;

  beforeEach(() => {
    delete process.env.ALLABOUTIT_API_URL;
    delete process.env.ALLABOUTIT_WEB_URL;
    delete process.env.ALLABOUTIT_HOME;
    delete process.env.ALLABOUTIT_CACHE_DIR;
  });

  afterEach(() => {
    if (originalApiUrl !== undefined) {
      process.env.ALLABOUTIT_API_URL = originalApiUrl;
    } else {
      delete process.env.ALLABOUTIT_API_URL;
    }
    if (originalWebUrl !== undefined) {
      process.env.ALLABOUTIT_WEB_URL = originalWebUrl;
    } else {
      delete process.env.ALLABOUTIT_WEB_URL;
    }
    if (originalHome !== undefined) {
      process.env.ALLABOUTIT_HOME = originalHome;
    } else {
      delete process.env.ALLABOUTIT_HOME;
    }
    if (originalCacheDir !== undefined) {
      process.env.ALLABOUTIT_CACHE_DIR = originalCacheDir;
    } else {
      delete process.env.ALLABOUTIT_CACHE_DIR;
    }
  });

  it('defaults to http://localhost and http://localhost:5000 when flags and envs are absent', () => {
    const cfg = resolveCliConfig({ skipDotenv: true });
    expect(cfg.apiUrl).toBe('http://localhost');
    expect(cfg.apiUrl).toBe(DEFAULT_API_URL);
    expect(cfg.webUrl).toBe('http://localhost:5000');
    expect(cfg.webUrl).toBe(DEFAULT_WEB_URL);
    expect(cfg.cacheDir).toBe(cfg.homeDir);
  });

  it('uses ALLABOUTIT_API_URL, ALLABOUTIT_WEB_URL, ALLABOUTIT_HOME, and ALLABOUTIT_CACHE_DIR', () => {
    process.env.ALLABOUTIT_API_URL = 'https://staging.example.com/';
    process.env.ALLABOUTIT_WEB_URL = 'https://portal.example.com/';
    process.env.ALLABOUTIT_HOME = '/tmp/allaboutit-home-test';
    process.env.ALLABOUTIT_CACHE_DIR = '/tmp/allaboutit-cache-test';

    const cfg = resolveCliConfig({ skipDotenv: true });
    expect(cfg.apiUrl).toBe('https://staging.example.com');
    expect(cfg.webUrl).toBe('https://portal.example.com');
    expect(cfg.homeDir).toBe(path.resolve('/tmp/allaboutit-home-test'));
    expect(cfg.cacheDir).toBe(path.resolve('/tmp/allaboutit-cache-test'));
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
    expect(() => resolveCliConfig({ webUrl: 'ftp://portal.example.com', skipDotenv: true })).toThrow();
  });
});
