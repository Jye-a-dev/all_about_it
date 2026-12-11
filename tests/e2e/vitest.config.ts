import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '../../layers/server/node_modules/vitest/dist/config.js';

const __dirname = resolve(fileURLToPath(import.meta.url), '..');
const serverDir = resolve(__dirname, '../../layers/server');

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      '@': resolve(serverDir, 'src'),
      vitest: resolve(serverDir, 'node_modules/vitest'),
      '@nestjs/common': resolve(serverDir, 'node_modules/@nestjs/common'),
      '@nestjs/config': resolve(serverDir, 'node_modules/@nestjs/config'),
      '@nestjs/testing': resolve(serverDir, 'node_modules/@nestjs/testing'),
    },
  },
  test: {
    globals: true,
    root: __dirname,
    include: ['v001-e2e.spec.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
