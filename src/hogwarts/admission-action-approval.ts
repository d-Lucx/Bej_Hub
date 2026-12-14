import { consumeActionApproval, previewActionApproval } from './action-approval.ts';
import { projectDirectory } from './projects.ts';
import { ProjectError } from './project-contracts.ts';
import { ledgerDigest } from './run-ledger-contracts.ts';
import { decideAdmissionCard, readAdmissionCards, reviewWorkerAdmission } from './worker-admission.ts';

type Card = ReturnType<typeof readAdmissionCards>[number];
type Decision = 'approve' | 'deny';
type Source = 'hub' | 'discord';

export function previewAdmissionCardApproval(card: Card, decision: Decision, actorSource: Source) {
  return previewActionApproval({
    domain: 'worker_admission', action: decision + '_admission_card', actorSource, resourceId: card.id,
    expectedRevision: card.revision,
    policyDigest: ledgerDigest({ version: 1, surface: 'owner_admission_card', preserveNativeGuards: true }),
    payload: { cardDigest: card.digest, decision },
  }, () => new Date(Date.parse(card.expiresAt) - 300_000));
}

export async function consumeAdmissionCardApproval(
  input: { id: string; decision: Decision; digest?: string; approvalDigest?: string },
  { actorSource, directory = projectDirectory(), authorize }: {
    actorSource: Source; directory?: string; authorize: () => Promise<boolean>;
  },
) {
  if (!await authorize()) throw new ProjectError('Reconnect your owner session.', 403);
  const card = readAdmissionCards(directory).find(candidate => candidate.id === input.id && candidate.status === 'pending');
  if (!card || (input.digest !== undefined && input.digest !== card.digest)) {
    throw new ProjectError('Admission card is no longer current.');
  }
  const current = reviewWorkerAdmission(card.action, directory);
  if (current.digest !== card.payloadDigest) throw new ProjectError('Admission transition changed.');
  const preview = previewAdmissionCardApproval(card, input.decision, actorSource);
  const receipt = await consumeActionApproval({
    preview, approvedDigest: input.approvalDigest ?? preview.digest, actualRevision: current.expectedRevision,
    actualPolicyDigest: preview.policyDigest, idempotencyKey: 'admission-card-' + card.id,
  }, { directory });
  if (receipt.replayed) throw new ProjectError('Admission card was already consumed.');
  return decideAdmissionCard({ ...input, digest: card.digest }, { directory, authorize });
}
