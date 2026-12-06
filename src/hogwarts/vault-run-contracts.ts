import {z} from 'zod';

export const runLessonSummaries={
 'stale-input':'Root cause: reviewed inputs can change before execution. Fix: bind the current revision to the approval. Verify: change a reviewed input and confirm the stale request is refused.',
 'regression-check':'Root cause: a passing smoke check can miss the original failure. Fix: keep a focused regression case. Verify: reproduce the original failure and run the same check after the fix.',
 'context-exhausted':'Root cause: the session exhausted its context. Fix: narrow the evidence selection and preserve partial work. Verify: review a new bounded scope before continuation.',
 'rate-limited':'Root cause: the provider rate-limited the session. Fix: preserve evidence and defer until the limit clears. Verify: confirm availability before requesting a new run.',
 'truncated-output':'Root cause: the run output exceeded its capture limit. Fix: request smaller, independently verifiable results. Verify: check for a complete terminal result before accepting the artifact.',
} as const;
export type RunLessonCode=keyof typeof runLessonSummaries;

const hash=z.string().regex(/^[a-f0-9]{64}$/);
export const RunVaultReview=z.object({
 grantDigest:hash,contextDigest:hash,contextCount:z.number().int().min(0).max(3),
}).strict();
export const RunVaultAudit=z.discriminatedUnion('outcome',[
 z.object({outcome:z.enum(['saved','deduplicated']),lesson:z.enum(runLessonSummariesKeys())}).strict(),
 z.object({outcome:z.enum(['no_insight','policy_denied','unavailable'])}).strict(),
]);
export type RunVaultAuditRecord=z.infer<typeof RunVaultAudit>;

function runLessonSummariesKeys(){
 return Object.keys(runLessonSummaries) as RunLessonCode[];
}
