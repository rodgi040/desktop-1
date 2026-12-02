import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLocalTaskServer } from '../../src/main/localTaskServer';

const handles: Array<{ close(): Promise<void> }> = [];
const tempDirs: string[] = [];

async function startServer(seen: unknown[]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'local-task-profile-'));
  tempDirs.push(dir);
  const handle = await createLocalTaskServer({
    userDataPath: dir,
    submitTask: async (payload) => {
      seen.push(payload);
      return { id: 'session-1', started: true };
    },
  });
  handles.push(handle);
  return handle;
}

function post(handle: { url: string; token: string }, body: unknown) {
  return fetch(`${handle.url}/tasks`, {
    method: 'POST',
    headers: { authorization: `Bearer ${handle.token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('localTaskServer — profile (OP#3545)', () => {
  afterEach(async () => {
    await Promise.all(handles.splice(0).map((h) => h.close()));
    for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
  });

  it('passes a normalized profile to submitTask', async () => {
    const seen: unknown[] = [];
    const handle = await startServer(seen);
    const res = await post(handle, { prompt: 'p', profile: 'James' });
    expect(res.status).toBe(200);
    expect(seen).toEqual([{ prompt: 'p', engine: undefined, profile: 'james' }]);
  });

  it('omits profile when not given', async () => {
    const seen: unknown[] = [];
    const handle = await startServer(seen);
    await post(handle, { prompt: 'p' });
    expect(seen).toEqual([{ prompt: 'p', engine: undefined }]);
  });

  it('rejects an invalid profile without submitting', async () => {
    const seen: unknown[] = [];
    const handle = await startServer(seen);
    const res = await post(handle, { prompt: 'p', profile: '../etc' });
    expect(res.status).toBe(400);
    expect(seen).toEqual([]);
  });
});
