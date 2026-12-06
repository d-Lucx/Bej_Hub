import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRedactedAuditExport,
  redactAuditText,
} from '../src/hogwarts/audit-export.ts';

test('audit export redacts bearer tokens, API keys, private paths, and strips sensitive payload keys with deterministic digest', () => {
  const sample = redactAuditText(
    'Failed with Bearer abcdef1234567890xyz and sk-proj-9876543210secret near C:\\Users\\Renelyn\\.codex\\auth.json',
  );
  assert.doesNotMatch(sample, /abcdef1234567890xyz|sk-proj-|auth\.json/);
  assert.match(sample, /\[REDACTED\]/);

  const exported = buildRedactedAuditExport({
    exportedAt: '2026-11-26T00:00:00Z',
    entries: [
      {
        revision: 440,
        type: 'run.finished',
        at: '2026-11-26T00:00:00Z',
        runId: 'research-' + '1'.repeat(32),
        role: 'research',
        state: 'completed',
        note: 'token=super_secret_token_999',
        secretRefs: ['secret:codex-chatgpt'],
        approvalDigest: 'a'.repeat(64),
        brief: 'Private owner brief text that must not appear',
      },
    ],
  });

  assert.equal(exported.version, 1);
  assert.equal(exported.entries.length, 1);
  assert.match(exported.digest, /^[a-f0-9]{64}$/);
  assert.ok(exported.redactedFieldCount >= 3);
  const serialized = JSON.stringify(exported);
  assert.doesNotMatch(serialized, /super_secret_token_999|Private owner brief|secret:codex-chatgpt/);
  assert.equal(exported.entries[0].secretRefCount, 1);
  assert.equal(exported.entries[0].note, '[REDACTED]');
});
