import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  AgentProfileStore,
  DEFAULT_PROFILE,
  PROFILE_STORE_FILE,
  agentProfilesEnabled,
  normalizeProfileName,
  partitionForProfile,
} from '../../../src/main/sessions/agentProfiles';

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-profiles-'));
  tempDirs.push(dir);
  return dir;
}

describe('agentProfiles (OP#3545)', () => {
  afterEach(() => {
    for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
  });

  it('normalizes valid profile names and rejects the rest', () => {
    expect(normalizeProfileName('James')).toBe('james');
    expect(normalizeProfileName('  research-2 ')).toBe('research-2');
    expect(normalizeProfileName('a'.repeat(40))).toBe('a'.repeat(40));
    for (const bad of ['', '-lead', 'a'.repeat(41), '../x', 'a b', 'ä', 'x/y', 'x:y', 42, null, undefined]) {
      expect(normalizeProfileName(bad)).toBeNull();
    }
  });

  it('maps a profile to a persistent partition and refuses invalid names', () => {
    expect(partitionForProfile('James')).toBe('persist:bu-profile-james');
    expect(() => partitionForProfile('../evil')).toThrow(/invalid profile/);
  });

  it('is enabled unless AGB_AGENT_PROFILES switches it off', () => {
    expect(agentProfilesEnabled({})).toBe(true);
    expect(agentProfilesEnabled({ AGB_AGENT_PROFILES: '1' })).toBe(true);
    for (const off of ['0', 'false', 'OFF']) {
      expect(agentProfilesEnabled({ AGB_AGENT_PROFILES: off })).toBe(false);
    }
  });

  it('returns the default profile for unknown sessions', () => {
    const store = AgentProfileStore.inDir(makeTempDir());
    expect(store.get('nope')).toBe(DEFAULT_PROFILE);
  });

  it('persists session profiles across instances', () => {
    const dir = makeTempDir();
    const store = AgentProfileStore.inDir(dir);
    store.set('s1', 'James');
    store.set('s2', 'research');
    const reloaded = AgentProfileStore.inDir(dir);
    expect(reloaded.get('s1')).toBe('james');
    expect(reloaded.get('s2')).toBe('research');
    expect(JSON.parse(fs.readFileSync(path.join(dir, PROFILE_STORE_FILE), 'utf-8'))).toEqual({
      s1: 'james',
      s2: 'research',
    });
  });

  it('does not store the default profile and drops an existing entry for it', () => {
    const dir = makeTempDir();
    const store = AgentProfileStore.inDir(dir);
    store.set('s1', DEFAULT_PROFILE);
    expect(fs.existsSync(path.join(dir, PROFILE_STORE_FILE))).toBe(false);
    store.set('s1', 'james');
    store.set('s1', DEFAULT_PROFILE);
    expect(AgentProfileStore.inDir(dir).get('s1')).toBe(DEFAULT_PROFILE);
  });

  it('deletes a session entry and persists the removal', () => {
    const dir = makeTempDir();
    const store = AgentProfileStore.inDir(dir);
    store.set('s1', 'james');
    store.delete('s1');
    store.delete('unknown');
    expect(AgentProfileStore.inDir(dir).get('s1')).toBe(DEFAULT_PROFILE);
  });

  it('rejects invalid names on set', () => {
    const store = AgentProfileStore.inDir(makeTempDir());
    expect(() => store.set('s1', 'no/slash')).toThrow(/invalid profile/);
  });

  it('ignores a corrupt sidecar file and invalid entries', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, PROFILE_STORE_FILE), '{not json');
    expect(AgentProfileStore.inDir(dir).get('s1')).toBe(DEFAULT_PROFILE);
    fs.writeFileSync(path.join(dir, PROFILE_STORE_FILE), JSON.stringify({ s1: '../x', s2: 'ok' }));
    const store = AgentProfileStore.inDir(dir);
    expect(store.get('s1')).toBe(DEFAULT_PROFILE);
    expect(store.get('s2')).toBe('ok');
  });
});
