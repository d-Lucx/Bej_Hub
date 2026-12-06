import { lstat, open, unlink } from 'node:fs/promises';
import { join } from 'node:path';

const intervalMs = 5_000;
const staleAfterMs = 15_000;

function markerPath(directory: string, id: string) {
  if (!/^[a-f0-9]{32}$/.test(id)) throw new Error('Invalid worker heartbeat identifier.');
  return join(directory, `worker-heartbeat-${id}`);
}

/** A lease-owned empty file. Its modification time is observational evidence only. */
export async function startWorkerHeartbeat(directory: string, id: string) {
  const path = markerPath(directory, id);
  const handle = await open(path, 'wx', 0o600);
  let identity;
  try {
    identity = await handle.stat({ bigint: true });
  } catch (error) {
    await handle.close();
    throw error;
  }

  let stopping = false;
  let timer: ReturnType<typeof setTimeout>;
  let pending: Promise<void> | undefined;
  const schedule = () => {
    timer = setTimeout(() => {
      const now = new Date();
      pending = handle.utimes(now, now).then(() => {
        if (!stopping) schedule();
      }, () => {});
    }, intervalMs);
    timer.unref();
  };
  schedule();

  return async (remove: boolean) => {
    stopping = true;
    clearTimeout(timer);
    await pending;
    await handle.close();
    if (!remove || identity.ino === 0n) return;

    const current = await lstat(path, { bigint: true });
    if (current.isFile() && current.nlink === 1n && current.size === 0n &&
        current.dev === identity.dev && current.ino === identity.ino) {
      await unlink(path);
    }
  };
}

export async function readWorkerHeartbeat(directory: string, id: string, leaseStartedAt: number, now?: number) {
  const unavailable = { state: 'unavailable', lastHeartbeatAt: null } as const;
  try {
    const info = await lstat(markerPath(directory, id), { bigint: true });
    if (!info.isFile() || info.nlink !== 1n || info.ino === 0n || info.size !== 0n) return unavailable;

    const last = Number(info.mtimeMs);
    const age = (now ?? Date.now()) - last;
    const lastHeartbeatAt = new Date(last).toISOString();
    if (last < leaseStartedAt || age < 0) return { state: 'clock_unverified', lastHeartbeatAt } as const;
    if (age >= staleAfterMs) return { state: 'stale', lastHeartbeatAt } as const;
    return { state: 'recent', lastHeartbeatAt } as const;
  } catch {
    return unavailable;
  }
}
