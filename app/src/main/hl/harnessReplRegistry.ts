/**
 * Fork patch (OP#3634): browser-harness-js REPL daemons are started by the
 * agent via `nohup bun repl.ts`, so they are not children of the app and
 * survive a normal quit. The app records every REPL port it hands to an agent
 * and asks each REPL to shut down (POST /quit) before quitting.
 */

const trackedPorts = new Set<number>();

export function trackHarnessReplPort(port: string | number | undefined): void {
  const n = typeof port === 'number' ? port : Number.parseInt(String(port ?? ''), 10);
  if (Number.isInteger(n) && n > 0 && n < 65_536) trackedPorts.add(n);
}

export function trackedHarnessReplPorts(): number[] {
  return [...trackedPorts];
}

export function resetHarnessReplPortsForTests(): void {
  trackedPorts.clear();
}

export interface HarnessReplStopResult {
  port: number;
  stopped: boolean;
  reason?: string;
}

type FetchLike = (input: string, init?: { method?: string; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  json(): Promise<unknown>;
}>;

/**
 * Stop every tracked REPL that answers its /health check like a harness REPL.
 * Never throws; each port gets at most `timeoutMs` per request.
 */
export async function stopTrackedHarnessRepls(
  opts: { fetchImpl?: FetchLike; timeoutMs?: number } = {},
): Promise<HarnessReplStopResult[]> {
  const fetchImpl = opts.fetchImpl ?? (globalThis.fetch as unknown as FetchLike);
  const timeoutMs = opts.timeoutMs ?? 800;
  const ports = trackedHarnessReplPorts();
  const results = await Promise.all(ports.map(async (port): Promise<HarnessReplStopResult> => {
    const base = `http://127.0.0.1:${port}`;
    try {
      const health = await fetchImpl(`${base}/health`, { signal: AbortSignal.timeout(timeoutMs) });
      if (!health.ok) return { port, stopped: false, reason: 'health-not-ok' };
      const body = await health.json() as { ok?: unknown; uptime?: unknown } | null;
      if (body?.ok !== true || typeof body.uptime !== 'number') {
        return { port, stopped: false, reason: 'not-a-harness-repl' };
      }
      await fetchImpl(`${base}/quit`, { method: 'POST', signal: AbortSignal.timeout(timeoutMs) });
      return { port, stopped: true };
    } catch (err) {
      return { port, stopped: false, reason: (err as Error)?.name === 'TimeoutError' ? 'timeout' : 'down' };
    }
  }));
  for (const r of results) if (r.stopped || r.reason === 'down') trackedPorts.delete(r.port);
  return results;
}
