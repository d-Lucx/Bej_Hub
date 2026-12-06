import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultEngineMatrix,
  EngineDescriptorSchema,
  evaluateEngineDispatchPolicy,
} from '../src/hogwarts/engine-matrix.ts';

test('defaultEngineMatrix distinguishes verified, experimental, unavailable, and unsupported engines without fallback', () => {
  const matrix = defaultEngineMatrix();
  assert.ok(matrix.length >= 13);
  const codex = matrix.find(e => e.engineId === 'codex')!;
  const ollama = matrix.find(e => e.engineId === 'ollama')!;
  assert.equal(codex.authKind, 'subscription_login');
  assert.equal(codex.allowCloudFallback, false);
  assert.equal(ollama.authKind, 'local_none');
  assert.equal(ollama.allowCloudFallback, false);

  // Promoting an engine to 'verified' without probeEvidenceRef or version fails schema validation.
  assert.throws(() =>
    EngineDescriptorSchema.parse({
      ...codex,
      status: 'verified',
      probeEvidenceRef: null,
    }),
  );

  // Verified engine with probe evidence passes.
  const verified = EngineDescriptorSchema.parse({
    ...codex,
    status: 'verified',
    executableVersion: '0.169.0-alpha.11.1',
    probeEvidenceRef: 'evidence:' + 'a'.repeat(64),
  });
  assert.equal(verified.status, 'verified');
});

test('evaluateEngineDispatchPolicy blocks cloud fallback, auth substitution, and unverified engines', () => {
  const matrix = defaultEngineMatrix();
  const codex = matrix.find(e => e.engineId === 'codex')!;
  const ollama = matrix.find(e => e.engineId === 'ollama')!;
  const grok = matrix.find(e => e.engineId === 'grok')!;

  assert.throws(() => evaluateEngineDispatchPolicy(grok, { requestedAuthKind: 'byok_api_key', allowPaidFallback: false }), /unavailable|unsupported/i);
  assert.throws(() => evaluateEngineDispatchPolicy(ollama, { requestedAuthKind: 'local_none', allowPaidFallback: true }), /fallback/i);
  assert.throws(() => evaluateEngineDispatchPolicy(codex, { requestedAuthKind: 'subscription_login', allowPaidFallback: false }), /experimental/i);
  assert.throws(() => evaluateEngineDispatchPolicy(codex, { requestedAuthKind: 'byok_api_key', allowPaidFallback: false, allowExperimental: true }), /auth|subscription/i);

  const verifiedCodex = EngineDescriptorSchema.parse({
    ...codex,
    status: 'verified',
    executableVersion: '0.169.0-alpha.11.1',
    probeEvidenceRef: 'evidence:' + 'b'.repeat(64),
  });
  assert.equal(
    evaluateEngineDispatchPolicy(verifiedCodex, { requestedAuthKind: 'subscription_login', allowPaidFallback: false }).allowed,
    true,
  );
});
