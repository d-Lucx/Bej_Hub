export const runnerFailureModes = ['context_exhausted', 'rate_limited', 'truncated'] as const;
export type RunnerFailureMode = (typeof runnerFailureModes)[number];

export const runnerSettlementKinds = [...runnerFailureModes, 'declined_by_owner', 'incomplete_run'] as const;
export type RunnerSettlementKind = (typeof runnerSettlementKinds)[number];

export class RunnerFaultError extends Error {
  constructor(readonly kind: RunnerSettlementKind) { super(`Runner fault: ${kind}.`); }
}

const guidance = {
  context_exhausted: 'Review the selected context before authorizing a continuation.',
  rate_limited: 'Review the provider retry time before authorizing another attempt.',
  truncated: 'Review the partial output before authorizing a continuation.',
  declined_by_owner: 'The owner declined the Development check. No change set was published.',
  incomplete_run: 'The worker terminated before it could publish a verified result.'
} satisfies Record<RunnerSettlementKind, string>;

interface RunnerFailureEvidence {
  kind: RunnerSettlementKind;
  runId?: string;
  partialArtifactRefs?: readonly string[];
  retryAfter?: string;
  reportedTokens?: number | null;
  reportedCostUsd?: number | null;
}

function nonnegative(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

/** Describe controller-provided evidence without changing the run, admission or lease. */
export function describeRunnerFailure(evidence: RunnerFailureEvidence) {
  return {
    kind: evidence.kind,
    state: 'incomplete' as const,
    runId: evidence.runId ?? null,
    partialArtifactRefs: [...(evidence.partialArtifactRefs ?? [])],
    retryAfter: evidence.retryAfter ?? null,
    reportedTokens: nonnegative(evidence.reportedTokens),
    reportedCostUsd: nonnegative(evidence.reportedCostUsd),
    guidance: guidance[evidence.kind],
  };
}
