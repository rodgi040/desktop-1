/**
 * Per-agent browser profiles (fork patch, OP#3545).
 *
 * Upstream creates every session's WebContentsView on `session.defaultSession`,
 * so all agents share one cookie jar (the one Chrome cookies get imported
 * into). With profiles, each session runs in a persistent partition
 * `persist:bu-profile-<name>`: agents with different profile names do not see
 * each other's cookies or storage, and logins survive app restarts.
 *
 * The session -> profile mapping lives in a JSON sidecar next to sessions.db
 * instead of a SessionDb column, so the fork carries no schema migration that
 * could collide with upstream's DB_SCHEMA_VERSION.
 *
 * Note: partitions separate well-behaved agents. They are not a security
 * boundary: a CDP call without a browser context (e.g. Storage.getCookies({}))
 * still reaches the default store.
 *
 * Switch off with AGB_AGENT_PROFILES=0 to restore upstream behaviour.
 */

import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_PROFILE = 'default';
export const PROFILE_STORE_FILE = 'agent-profiles.json';
const PARTITION_PREFIX = 'persist:bu-profile-';
const PROFILE_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;

export function agentProfilesEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = env.AGB_AGENT_PROFILES?.trim().toLowerCase();
  return !(raw === '0' || raw === 'false' || raw === 'off');
}

/**
 * Validate a profile name. Lowercases and trims; returns null for anything
 * outside [a-z0-9-]{1,40} (no leading dash) so callers can reject it.
 */
export function normalizeProfileName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.trim().toLowerCase();
  return PROFILE_RE.test(name) ? name : null;
}

export function partitionForProfile(name: string): string {
  const normalized = normalizeProfileName(name);
  if (!normalized) throw new Error(`invalid profile name: ${name}`);
  return `${PARTITION_PREFIX}${normalized}`;
}

export class AgentProfileStore {
  private map: Record<string, string> = {};

  constructor(private readonly filePath: string) {
    this.load();
  }

  static inDir(userDataPath: string): AgentProfileStore {
    return new AgentProfileStore(path.join(userDataPath, PROFILE_STORE_FILE));
  }

  private load(): void {
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
      for (const [sessionId, profile] of Object.entries(parsed as Record<string, unknown>)) {
        const name = normalizeProfileName(profile);
        if (name) this.map[sessionId] = name;
      }
    } catch {
      // Missing or corrupt file: start empty, every session uses the default profile.
    }
  }

  private save(): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.map, null, 2), 'utf-8');
    fs.renameSync(tmp, this.filePath);
  }

  /** Profile of a session; sessions without an entry use DEFAULT_PROFILE. */
  get(sessionId: string): string {
    return this.map[sessionId] ?? DEFAULT_PROFILE;
  }

  delete(sessionId: string): void {
    if (!(sessionId in this.map)) return;
    delete this.map[sessionId];
    this.save();
  }

  set(sessionId: string, profile: string): void {
    const name = normalizeProfileName(profile);
    if (!name) throw new Error(`invalid profile name: ${profile}`);
    if (name === DEFAULT_PROFILE) {
      if (!(sessionId in this.map)) return;
      delete this.map[sessionId];
    } else {
      if (this.map[sessionId] === name) return;
      this.map[sessionId] = name;
    }
    this.save();
  }
}
