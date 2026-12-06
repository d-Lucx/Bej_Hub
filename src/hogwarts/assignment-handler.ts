import { AssignmentCommand, type AssignCommand } from './assignment-contracts.ts';
import { assignTask, AssignmentError } from './assignments.ts';
import { localOwnerAccess, trustedLocal } from './local-owner.ts';
import { hostedOffice } from './connection.ts';
import { privateResponse } from './access.ts';
import { fetchSecretarySnapshot } from './secretary-client.ts';

export function createAssignmentHandler(dependencies: {
  localMode?: () => boolean;
  authorize?: (request: Request) => Promise<boolean>;
  save?: (command: AssignCommand) => Promise<unknown>;
} = {}) {
  return async (request: Request): Promise<Response> => {
    if (!(dependencies.localMode?.() ?? !hostedOffice()) || !trustedLocal(request, true)) return privateResponse({ error: 'Assignments can only be changed from the local office.' }, 403);
    if (!await (dependencies.authorize ?? localOwnerAccess)(request)) return privateResponse({ error: 'Connect your local owner session.' }, 401);
    if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return privateResponse({ error: 'JSON required.' }, 415);
    const reader = request.body?.getReader();
    if (!reader) return privateResponse({ error: 'Assignment details required.' }, 400);
    let bytes = 0;
    const chunks: Uint8Array[] = [];
    let body: unknown;
    try {
      for (;;) { const { done, value } = await reader.read(); if (done) break; bytes += value.byteLength; if (bytes > 4096) { await reader.cancel(); return privateResponse({ error: 'Assignment request is too large.' }, 413); } chunks.push(value); }
      body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
    } catch { return privateResponse({ error: 'Invalid assignment details.' }, 400); }
    finally { reader.releaseLock(); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return privateResponse({ error: 'Assignment details required.' }, 400);
    const parsed = AssignmentCommand.safeParse({ ...body, idempotencyKey: request.headers.get('idempotency-key') });
    if (!parsed.success) return privateResponse({ error: 'Check the task, assignee, version and request key.' }, 400);
    try {
      const result = await (dependencies.save ?? (command => assignTask(command, { loadSnapshot: () => fetchSecretarySnapshot(command.date) })))(parsed.data);
      return privateResponse(result);
    } catch (error) {
      if (error instanceof AssignmentError) return privateResponse({ error: error.message }, error.status);
      return privateResponse({ error: 'Assignment could not be saved. Check the local connection and retry.' }, 503);
    }
  };
}
