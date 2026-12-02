import { describe, it, expect, vi, afterEach } from 'vitest';
import { DEFAULT_ENGINE_ID, enabledEngineIds } from '../../../src/main/hl/engines/registry';

describe('engine registry filter (OP#3545)', () => {
  it('enables only the default engine when unset', () => {
    expect(DEFAULT_ENGINE_ID).toBe('claude-code');
    expect(enabledEngineIds({})).toEqual(new Set(['claude-code']));
    expect(enabledEngineIds({ AGB_ENABLED_ENGINES: '  ' })).toEqual(new Set(['claude-code']));
  });

  it('accepts a comma list', () => {
    expect(enabledEngineIds({ AGB_ENABLED_ENGINES: 'claude-code, Codex' })).toEqual(
      new Set(['claude-code', 'codex']),
    );
  });

  it('returns null (no filter) for all', () => {
    expect(enabledEngineIds({ AGB_ENABLED_ENGINES: 'ALL' })).toBeNull();
  });
});

describe('engine registry register() with the production default (OP#3545)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('registers only claude-code when AGB_ENABLED_ENGINES is unset', async () => {
    vi.stubEnv('AGB_ENABLED_ENGINES', '');
    vi.resetModules();
    const registry = await import('../../../src/main/hl/engines/registry');
    const fake = (id: string) => ({ id, displayName: id }) as unknown as Parameters<typeof registry.register>[0];
    registry.register(fake('claude-code'));
    registry.register(fake('codex'));
    registry.register(fake('browsercode'));
    expect(registry.list().map((a) => a.id)).toEqual(['claude-code']);
    expect(registry.get('codex')).toBeUndefined();
  });
});
