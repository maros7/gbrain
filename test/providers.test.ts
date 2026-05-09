import { describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { buildProviderTestGatewayConfig } from '../src/commands/providers.ts';
import { saveConfig } from '../src/core/config.ts';

describe('providers test gateway override config', () => {
  test('embedding override preserves configured provider base URLs', () => {
    const originalEnv = process.env;
    const tmp = mkdtempSync(join(tmpdir(), 'gbrain-providers-test-'));
    process.env = {
      ...originalEnv,
      GBRAIN_HOME: tmp,
      VERTEX_API_KEY: 'vertex-token',
    };

    try {
      saveConfig({
        engine: 'pglite',
        database_path: join(tmp, '.gbrain', 'brain.pglite'),
        provider_base_urls: { vertex: 'https://vertex.example/inference' },
      });

      const cfg = buildProviderTestGatewayConfig('vertex:gemini-embedding-001', 'embedding');
      expect(cfg.embedding_model).toBe('vertex:gemini-embedding-001');
      expect(cfg.embedding_dimensions).toBe(768);
      expect(cfg.base_urls).toEqual({ vertex: 'https://vertex.example/inference' });
    } finally {
      process.env = originalEnv;
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
