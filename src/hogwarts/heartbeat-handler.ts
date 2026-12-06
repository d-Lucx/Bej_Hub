import { join } from 'node:path';
import { z } from 'zod';
import { hostedOffice } from './connection.ts';
import { privateLaunchOwnerAccess } from './codex-launch-operator.ts';
import { trustedLocal } from './local-owner.ts';
import {
  evaluateHeartbeatHealth,
  readHeartbeatHealth,
  recordVerifiedHeartbeat,
  SignedHeartbeatSchema,
} from './remote-heartbeat.ts';

export interface HeartbeatDeps {
  localMode?: () => boolean;
  authorize?: (request: Request) => Promise<boolean>;
  directory?: string;
  readSecret?: () => string | null;
  now?: () => Date;
}

const json = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });

async function parseJson(request: Request) {
  if (!/^application\/json(?:\s*;.*)?$/i.test(request.headers.get('content-type') ?? '')) throw Error('JSON required.');
  const text = await request.text();
  if (Buffer.byteLength(text, 'utf8') > 4096) throw Error('Payload too large.');
  return JSON.parse(text);
}

/** Authenticated loopback + HMAC-verified laptop heartbeat endpoint (`/api/hogwarts/heartbeat`). */
export function createHeartbeatHandlers(deps: HeartbeatDeps = {}) {
  const authorize = deps.authorize ?? privateLaunchOwnerAccess;
  const dir = () => deps.directory ?? join(process.cwd(), 'data', 'diagnostics');
  const getSecret = () => deps.readSecret ? deps.readSecret() : (process.env.HOGWARTS_HEARTBEAT_SECRET?.trim() || null);
  const now = () => deps.now?.() ?? new Date();

  const checkOwner = async (request: Request, mutation: boolean) => {
    if (!(deps.localMode?.() ?? !hostedOffice()) || !trustedLocal(request, mutation)) {
      return json({ error: 'Heartbeat controls require the local office and same origin.' }, 403);
    }
    if (!(await authorize(request))) {
      return json({ error: 'Reconnect a current owner session before inspecting laptop heartbeats.' }, 401);
    }
    return null;
  };

  return {
    async GET(request: Request) {
      if (request.method !== 'GET') return json({ error: 'Use GET to read heartbeat status.' }, 405);
      const denied = await checkOwner(request, false);
      if (denied) return denied;
      const health = await readHeartbeatHealth(dir(), now);
      return json({ version: 1, health }, health.status === 'unavailable' ? 503 : 200);
    },

    async POST(request: Request) {
      if (request.method !== 'POST') return json({ error: 'Use POST to submit a signed heartbeat.' }, 405);
      const denied = await checkOwner(request, true);
      if (denied) return denied;

      const secret = getSecret();
      if (!secret) {
        return json({ error: 'HOGWARTS_HEARTBEAT_SECRET is not configured on this host.' }, 503);
      }

      let payload: z.infer<typeof SignedHeartbeatSchema>;
      try {
        payload = SignedHeartbeatSchema.parse(await parseJson(request));
      } catch {
        return json({ error: 'Invalid signed heartbeat payload.' }, 400);
      }

      try {
        const saved = await recordVerifiedHeartbeat(payload, secret, { directory: dir(), now });
        return json({ ok: true, health: evaluateHeartbeatHealth(saved, now()) });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Heartbeat rejected.';
        const status = /signature|hmac/i.test(msg) ? 403 : 409;
        return json({ error: msg }, status);
      }
    },
  };
}
