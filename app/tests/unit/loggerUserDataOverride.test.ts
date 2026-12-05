import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoggerFactory } from '../../src/main/logger';

describe('LoggerFactory userData override (OP#3634)', () => {
  const dirs: string[] = [];
  afterEach(() => {
    vi.unstubAllEnvs();
    for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
  });

  it('logs into AGB_USER_DATA_DIR when no explicit path is passed', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bu-logger-'));
    dirs.push(dir);
    vi.stubEnv('AGB_USER_DATA_DIR', dir);

    const factory = new LoggerFactory();

    expect(factory.getLogsDir()).toBe(path.join(dir, 'logs'));
    expect(fs.existsSync(path.join(dir, 'logs'))).toBe(true);
  });

  it('an explicit path still wins over the override', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bu-logger-'));
    const explicit = fs.mkdtempSync(path.join(os.tmpdir(), 'bu-logger-explicit-'));
    dirs.push(dir, explicit);
    vi.stubEnv('AGB_USER_DATA_DIR', dir);

    expect(new LoggerFactory(explicit).getLogsDir()).toBe(path.join(explicit, 'logs'));
  });
});
