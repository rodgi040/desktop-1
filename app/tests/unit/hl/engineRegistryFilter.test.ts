import { describe, it, expect } from 'vitest';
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
