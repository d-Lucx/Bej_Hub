'use client';

import { useEffect, useState } from 'react';
import type { CastleDevelopmentActivity } from '../../src/hogwarts/castle-roster-status.ts';

export function useCastleDevelopmentActivity(enabled: boolean) {
  const [activity, setActivity] = useState<CastleDevelopmentActivity | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ownerDenied = false;

    async function poll() {
      try {
        const response = await fetch('/api/hogwarts/castle-roster?view=development', {
          credentials: 'same-origin', cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
        });
        ownerDenied = response.status === 401 || response.status === 403;
        const current = response.ok ? (await response.json() as { activity: CastleDevelopmentActivity | null }).activity : null;
        if (!controller.signal.aborted) setActivity(previous =>
          previous?.agentId === current?.agentId && previous?.projectId === current?.projectId &&
          previous?.taskId === current?.taskId ? previous : current ?? null);
      } catch {
        if (!controller.signal.aborted) setActivity(null);
      } finally {
        if (!ownerDenied && !controller.signal.aborted) timer = setTimeout(poll, 2500);
      }
    }

    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [enabled]);

  return enabled ? activity : null;
}
