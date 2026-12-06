export const runnerFailureModes = ['context_exhausted', 'rate_limited', 'truncated'] as const;
export type RunnerFailureMode = (typeof runnerFailureModes)[number];

export class RunnerFaultError extends Error {
  constructor(readonly kind: RunnerFailureMode) { super(`Runner fault: ${kind}.`); }
}

const guidance = {
  context_exhausted: 'Review the selected context before authorizing a continuation.',
  rate_limited: 'Review the provider retry time before authorizing another attempt.',
  truncated: 'Review the partial output before authorizing a continuation.',
} satisfies Record<RunnerFailureMode, string>;

interface RunnerFailureEvidence {
  kind: RunnerFailureMode;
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
