import { z } from 'zod';
import { privateResponse } from './access.ts';
import { liveOutlookEnabled } from './connection.ts';
import { isoDay } from './contracts.ts';
import { secretaryCredential } from './credentials.ts';
import { localOwnerAccess, trustedLocal } from './local-owner.ts';
import { secretaryBridgeBase } from './secretary-client.ts';
import { boundedJSON } from './secretary-commands.ts';

const sha = z.string().regex(/^[a-f0-9]{64}$/);
const previewId = z.string().regex(/^[a-f0-9]{32}$/);
const plan = { date: isoDay, planId: z.string().min(1).max(64) };
const binding = { previewId, payloadDigest: sha, versionTag: sha };
const timestamp = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00$/);
const fields = {
  subject: z.string().min(1).max(510), start: timestamp, end: timestamp,
  providerTimeZone: z.literal('Singapore Standard Time'),
};
const requestSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('preview'), ...plan, snapshotVersion: sha }).strict(),
  z.object({ action: z.literal('approve'), ...binding }).strict(),
]);
const previewSchema = z.object({
  version: z.literal(1), ...plan, ...binding,
  expiresAt: z.string().datetime({ offset: true }),
  destination: z.literal('Bej'), timeZone: z.literal('Asia/Manila'),
  operations: z.array(z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('update'), fields: z.object(fields).strict() }).strict(),
    z.object({ kind: z.literal('create'), fields: z.object({
      ...fields, transactionId: z.string().uuid(), showAs: z.literal('busy'), isReminderOn: z.literal(false),
    }).strict() }).strict(),
  ])).min(1).max(200),
}).strict();
const receiptSchema = z.object({
  version: z.literal(1), previewId, state: z.enum(['complete', 'partial', 'review_required']),
  completedCount: z.number().int().nonnegative().max(200), failedCount: z.number().int().nonnegative().max(200),
}).strict();
const statusSchema = z.object({
  version: z.literal(1), configured: z.boolean(), connected: z.boolean(), calendarBound: z.boolean(),
}).strict();

export type OutlookPreview = z.infer<typeof previewSchema>;
export type OutlookReceipt = z.infer<typeof receiptSchema>;

export function createOutlookBridgeHandler(dependencies: {
  enabled?: () => boolean; authorize?: (request: Request) => Promise<boolean>;
  credential?: () => Promise<string>; request?: typeof fetch;
} = {}) {
  return async (request: Request) => {
    const method = request.method;
    const authorize = () => (dependencies.authorize ?? localOwnerAccess)(request);
    if (!trustedLocal(request, method === 'POST')) return privateResponse({ error: 'Use the local owner session.' }, 403);
    if (!await authorize()) return privateResponse({ error: 'Connect your local owner session.' }, 401);
    if (!(dependencies.enabled ?? liveOutlookEnabled)()) return privateResponse({ error: 'Live Outlook is disabled on this host.' }, 403);
    if (new URL(request.url).search) return privateResponse({ error: 'Unexpected query parameters.' }, 400);

    let input: z.infer<typeof requestSchema> | undefined;
    if (method === 'POST') {
      if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return privateResponse({ error: 'JSON is required.' }, 415);
      const parsed = requestSchema.safeParse(await boundedJSON(request.body, 4096).catch(() => undefined));
      if (!parsed.success) return privateResponse({ error: 'Check the exact Outlook preview details.' }, 400);
      input = parsed.data;
    }
    let token: string;
    try {
      token = await (dependencies.credential ?? (() => secretaryCredential('outlook')))();
    } catch {
      return privateResponse({ error: 'The local Outlook bridge scope is missing.' }, 503);
    }
    if (!await authorize()) return privateResponse({ error: 'Connect your local owner session.' }, 401);
    const { action, ...details } = input ?? { action: 'status' };
    try {
      const response = await (dependencies.request ?? fetch)(`${secretaryBridgeBase}/outlook/${action}`, {
        method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: input && JSON.stringify(details), redirect: 'error', cache: 'no-store',
        signal: AbortSignal.timeout(30_000),
      });
      if (response.status === 409) return privateResponse({ error: 'The approval, plan, or calendar changed. Review a fresh preview.' }, 409);
      if (!response.ok) throw new Error('Outlook bridge unavailable');
      const body = await boundedJSON(response.body, 262_144);
      if (input?.action === 'preview') {
        const preview = previewSchema.parse(body);
        if (preview.planId !== input.planId || preview.date !== input.date) throw new Error('Unexpected plan');
        return privateResponse(preview);
      }
      if (input?.action === 'approve') {
        const receipt = receiptSchema.parse(body);
        if (receipt.previewId !== input.previewId) throw new Error('Unexpected approval receipt');
        return privateResponse(receipt);
      }
      return privateResponse(statusSchema.parse(body));
    } catch {
      return privateResponse({ error: action === 'approve'
        ? 'The approval outcome is unconfirmed. Check Secretary before preparing another Outlook batch.'
        : 'The local Secretary Outlook bridge is unavailable.' }, 503);
    }
  };
}
