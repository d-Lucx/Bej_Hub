export interface SecurityAuditCheck {
  id:
    | 'hosted-isolation'
    | 'codex-pin'
    | 'chamber-disabled'
    | 'vault-write-guard'
    | 'worker-admission'
    | 'ledger-lock';
  label: string;
  status: 'pass' | 'warn';
  detail: string;
}

export interface HogwartsSecurityAudit {
  version: 1;
  overall: 'pass' | 'attention';
  checkedAt: string;
  checks: SecurityAuditCheck[];
}

export interface SecurityAuditInput {
  hosted: boolean;
  codexExecutableConfigured: boolean;
  codexReady: boolean;
  chamberDefaultEnabled: boolean;
  admissionState: 'open' | 'paused' | 'unavailable';
  hasUnknownOrStuckLock: boolean | null;
  vaultConfigured: boolean;
  agentSecretCountTotal: number;
  now?: Date;
}

/** Deterministic read-only security posture audit for Defense Against the Dark Arts & Operator Console. */
export function runHogwartsSecurityAudit(input: SecurityAuditInput): HogwartsSecurityAudit {
  const checkedAt = (input.now ?? new Date()).toISOString();
  const checks: SecurityAuditCheck[] = [
    {
      id: 'hosted-isolation',
      label: 'Hosted fallback disabled locally',
      status: input.hosted ? 'warn' : 'pass',
      detail: input.hosted
        ? 'Hosted mode active: local execution and private routes stay disabled.'
        : 'Local owner runtime active with remote/hosted fallback disabled.',
    },
    {
      id: 'codex-pin',
      label: 'Pinned native Codex readiness',
      status: input.codexExecutableConfigured && input.codexReady ? 'pass' : 'warn',
      detail:
        input.codexExecutableConfigured && input.codexReady
          ? 'A recorded no-model control and termination check matches the configured executable.'
          : 'A matching no-model control and termination check is unavailable for the configured executable.',
    },
    {
      id: 'chamber-disabled',
      label: 'Chamber of Secrets gate',
      status: input.chamberDefaultEnabled ? 'warn' : 'pass',
      detail: input.chamberDefaultEnabled
        ? 'Adversarial sandbox flag must remain disabled by default.'
        : 'Chamber of Secrets remains disabled by default with zero silent escalation.',
    },
    {
      id: 'vault-write-guard',
      label: 'Vault boundary & secret redaction',
      status: input.vaultConfigured ? 'pass' : 'warn',
      detail: input.vaultConfigured
        ? `Configured Obsidian vault root keeps policy/source writes read/preview-only; ${input.agentSecretCountTotal} secret ref(s) withheld from UI.`
        : 'Obsidian vault root is unavailable in this environment.',
    },
    {
      id: 'worker-admission',
      label: 'Durable worker admission control',
      status: input.admissionState === 'unavailable' ? 'warn' : 'pass',
      detail:
        input.admissionState === 'unavailable'
          ? 'Worker admission control state is unavailable.'
          : `Single-worker admission control active (state: ${input.admissionState}).`,
    },
    {
      id: 'ledger-lock',
      label: 'Worker lock & ledger recovery posture',
      status: input.hasUnknownOrStuckLock === false ? 'pass' : 'warn',
      detail: input.hasUnknownOrStuckLock === null
        ? 'The worker lock or ledger observation is unavailable.'
        : input.hasUnknownOrStuckLock
        ? 'Active unknown or unmatched worker lock detected; operator recovery review needed.'
        : 'No unknown or stuck worker lock detected.',
    },
  ];

  return {
    version: 1,
    overall: checks.every(c => c.status === 'pass') ? 'pass' : 'attention',
    checkedAt,
    checks,
  };
}
