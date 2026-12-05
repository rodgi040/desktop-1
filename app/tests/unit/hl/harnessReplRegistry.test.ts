import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import {
  resetHarnessReplPortsForTests,
  stopTrackedHarnessRepls,
  trackHarnessReplPort,
  trackedHarnessReplPorts,
} from '../../../src/main/hl/harnessReplRegistry';
import { applyBrowserHarnessEnv } from '../../../src/main/hl/engines/browserHarnessEnv';

type Fake = { port: number; quitCalls: number; close: () => Promise<void> };

function startServer(health: unknown): Promise<Fake> {
  const fake = { port: 0, quitCalls: 0, close: async () => {} } as Fake;
  const server = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/health') {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(health));
      return;
    }
    if (req.method === 'POST' && req.url === '/quit') {
      fake.quitCalls += 1;
      res.end('{"ok":true}');
      return;
    }
    res.statusCode = 404;
    res.end();
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      fake.port = (server.address() as AddressInfo).port;
      fake.close = () => new Promise((r) => server.close(() => r()));
      resolve(fake);
    });
  });
}

describe('harnessReplRegistry (OP#3634)', () => {
  const fakes: Fake[] = [];
  afterEach(async () => {
    resetHarnessReplPortsForTests();
    await Promise.all(fakes.splice(0).map((f) => f.close()));
  });

  it('tracks only valid ports, deduplicated', () => {
    trackHarnessReplPort('18123');
    trackHarnessReplPort(18123);
    trackHarnessReplPort('nope');
    trackHarnessReplPort(0);
    trackHarnessReplPort(70_000);
    trackHarnessReplPort(undefined);
    expect(trackedHarnessReplPorts()).toEqual([18123]);
  });

  it('applyBrowserHarnessEnv tracks the REPL port it assigns', () => {
    const env = applyBrowserHarnessEnv(
      { sessionId: 's-1', targetId: 't-1', harnessDir: '/tmp/h' } as never,
      {},
    );
    expect(trackedHarnessReplPorts()).toEqual([Number(env.CDP_REPL_PORT)]);
  });

  it('sends /quit to a live harness REPL and forgets the port', async () => {
    const repl = await startServer({ ok: true, uptime: 12, connected: true, sessionId: null });
    fakes.push(repl);
    trackHarnessReplPort(repl.port);

    const results = await stopTrackedHarnessRepls();

    expect(results).toEqual([{ port: repl.port, stopped: true }]);
    expect(repl.quitCalls).toBe(1);
    expect(trackedHarnessReplPorts()).toEqual([]);
  });

  it('leaves a foreign service on a tracked port alone', async () => {
    const other = await startServer({ status: 'fine' });
    fakes.push(other);
    trackHarnessReplPort(other.port);

    const results = await stopTrackedHarnessRepls();

    expect(results).toEqual([{ port: other.port, stopped: false, reason: 'not-a-harness-repl' }]);
    expect(other.quitCalls).toBe(0);
  });

  it('treats a closed port as already down', async () => {
    const gone = await startServer({ ok: true, uptime: 1 });
    await gone.close();
    trackHarnessReplPort(gone.port);

    const results = await stopTrackedHarnessRepls({ timeoutMs: 300 });

    expect(results[0]).toMatchObject({ port: gone.port, stopped: false, reason: 'down' });
    expect(trackedHarnessReplPorts()).toEqual([]);
  });
});
