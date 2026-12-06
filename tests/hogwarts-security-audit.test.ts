import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runHogwartsSecurityAudit } from '../src/hogwarts/security-audit.ts';

test('security audit reports pass when local isolation, chamber gate, codex readiness, and admission hold', () => {
  const report = runHogwartsSecurityAudit({
    hosted: false,
    codexExecutableConfigured: true,
    codexReady: true,
    chamberDefaultEnabled: false,
    admissionState: 'open',
    hasUnknownOrStuckLock: false,
    vaultConfigured: true,
    agentSecretCountTotal: 0,
    now: new Date('2026-11-26T09:00:00Z'),
  });

  assert.equal(report.version, 1);
  assert.equal(report.overall, 'pass');
  assert.equal(report.checks.length, 6);
  assert.ok(report.checks.every(c => c.status === 'pass'));
});

test('security audit flags attention when Chamber of Secrets is enabled, lock is stuck, or Codex pin is unavailable', () => {
  const report = runHogwartsSecurityAudit({
    hosted: false,
    codexExecutableConfigured: true,
    codexReady: false,
    chamberDefaultEnabled: true,
    admissionState: 'paused',
    hasUnknownOrStuckLock: true,
    vaultConfigured: true,
    agentSecretCountTotal: 1,
    now: new Date('2026-11-26T09:00:00Z'),
  });

  assert.equal(report.overall, 'attention');
  const warnIds = report.checks.filter(c => c.status === 'warn').map(c => c.id);
  assert.ok(warnIds.includes('codex-pin'));
  assert.ok(warnIds.includes('chamber-disabled'));
  assert.ok(warnIds.includes('ledger-lock'));
});
