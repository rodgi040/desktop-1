/**
 * Engine adapter registry. Adapters self-register at module load time so
 * adding a new engine is a single import + `register()` call — no central
 * switch/enum to edit.
 */

import { mainLogger } from '../../logger';
import type { EngineAdapter } from './types';

const adapters = new Map<string, EngineAdapter>();

/** Preferred default when a session has no engine set. */
export const DEFAULT_ENGINE_ID = 'claude-code';

/**
 * Fork patch (OP#3545): limit the registered engines. AGB_ENABLED_ENGINES is
 * a comma list of engine ids; unset means only the default engine
 * (claude-code), `all` keeps every adapter (upstream behaviour).
 */
export function enabledEngineIds(env: NodeJS.ProcessEnv = process.env): Set<string> | null {
  const raw = env.AGB_ENABLED_ENGINES?.trim().toLowerCase();
  if (raw === 'all') return null;
  if (!raw) return new Set([DEFAULT_ENGINE_ID]);
  const ids = raw.split(',').map((id) => id.trim()).filter(Boolean);
  return new Set(ids.length > 0 ? ids : [DEFAULT_ENGINE_ID]);
}

export function register(adapter: EngineAdapter): void {
  const enabled = enabledEngineIds();
  if (enabled && !enabled.has(adapter.id)) {
    mainLogger.info('engines.registry.disabled', { id: adapter.id });
    return;
  }
  if (adapters.has(adapter.id)) {
    mainLogger.warn('engines.registry.duplicateId', { id: adapter.id });
    return;
  }
  adapters.set(adapter.id, adapter);
  mainLogger.info('engines.registry.register', { id: adapter.id, displayName: adapter.displayName });
}

export function get(id: string): EngineAdapter | undefined {
  return adapters.get(id);
}

export function list(): EngineAdapter[] {
  return Array.from(adapters.values());
}

