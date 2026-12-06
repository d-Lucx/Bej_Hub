import { randomBytes } from 'node:crypto';
import { lstat, mkdir, open, realpath, rename, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { hostedOffice } from './connection.ts';
import { reviewIndependentQaDisposition } from './independent-qa-disposition.ts';
import { projectDirectory, readProjects, withProjectWriteLock } from './projects.ts';
import { readRunLedger } from './run-ledger.ts';

const id = z.string().regex(/^[a-f0-9]{24}$/);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const developmentRun = z.string().regex(/^development-[a-f0-9]{32}$/);
const qaRun = z.string().regex(/^qa-[a-f0-9]{32}$/);
const manifestRef = z.string().regex(/^manifest:[a-f0-9]{64}$/);
const revision = z.number().int().nonnegative().safe();
const Selection = z.object({ projectId: id, taskId: id, runId: developmentRun, changeDigest: digest,
  qaRunId: qaRun, approvedDigest: digest }).strict();
const HistoricalEvidence = z.object({
  version: z.literal(1), projectId: id, taskId: id, reviewedProjectRevision: revision, reviewedLedgerRevision: revision,
  dispositionDigest: digest, recordedAt: z.iso.datetime(),
  development: z.object({ runId: developmentRun, changeDigest: digest, artifactManifestRef: manifestRef }).strict(),
  qa: z.object({ runId: qaRun, reportRef: manifestRef, verdict: z.enum(['passed', 'changes_requested']),
    checkOutcome: z.enum(['passed', 'failed', 'output_limit', 'timeout', 'interrupted']) }).strict(),
}).strict();
const maxBytes = 4096;
type Review = Awaited<ReturnType<typeof reviewIndependentQaDisposition>>;
type ReviewFacts = Pick<Review, 'digest' | 'projectId' | 'projectRevision' | 'ledgerRevision'> & {
  development: Pick<Review['development'], 'runId' | 'taskId' | 'changeDigest' | 'artifactManifestRef'>;
  qa: Pick<Review['qa'], 'runId' | 'reportRef' | 'verdict' | 'checkOutcome'>;
};

function paths(directory: string, projectId: string, taskId: string) {
  const store = join(resolve(directory), 'historical-evidence');
  return { store, target: join(store, `${id.parse(projectId)}-${id.parse(taskId)}.json`) };
}

async function checkDirectory(path: string) {
  const entry = await lstat(path);
  const actual = await realpath(path);
  const matches = process.platform === 'win32' ? actual.toLowerCase() === path.toLowerCase() : actual === path;
  if (!entry.isDirectory() || entry.isSymbolicLink() || !matches) throw new Error('Invalid historical evidence directory.');
}

export async function readHistoricalEvidence(projectId: string, taskId: string, directory = projectDirectory()) {
  if (hostedOffice()) throw new Error('Historical evidence is available only in the local Hub terminal.');
  const { store, target } = paths(directory, projectId, taskId);
  try {
    await checkDirectory(store);
    const before = await lstat(target, { bigint: true });
    if (!before.isFile() || before.nlink !== 1n || before.ino === 0n || before.size > BigInt(maxBytes)) {
      throw new Error('Invalid historical evidence file.');
    }
    const file = await open(target, 'r');
    try {
      const opened = await file.stat({ bigint: true });
      if (opened.dev !== before.dev || opened.ino !== before.ino || opened.ctimeNs !== before.ctimeNs) {
        throw new Error('Historical evidence changed during the read.');
      }
      const bytes = Buffer.alloc(maxBytes + 1);
      const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
      const after = await lstat(target, { bigint: true });
      if (BigInt(bytesRead) !== before.size || after.dev !== before.dev || after.ino !== before.ino || after.ctimeNs !== before.ctimeNs) {
        throw new Error('Historical evidence changed during the read.');
      }
      const link = HistoricalEvidence.parse(JSON.parse(bytes.subarray(0, bytesRead).toString('utf8')));
      if (link.projectId !== projectId || link.taskId !== taskId) throw new Error('Historical evidence belongs to another task.');
      return link;
    } finally {
      await file.close();
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

export async function attachHistoricalEvidence(input: unknown, options: {
  directory?: string;
  review?: (selection: { runId: string; changeDigest: string }, qaRunId: string) => Promise<ReviewFacts>;
  ledger?: () => Promise<{ revision: number; activeRunId: string | null }>;
} = {}) {
  if (hostedOffice()) throw new Error('Historical evidence can only be attached from the local Hub terminal.');
  const { projectId, taskId, runId, changeDigest, qaRunId, approvedDigest } = Selection.parse(input);
  const directory = resolve(options.directory ?? projectDirectory());
  const { store, target } = paths(directory, projectId, taskId);
  const existing = async () => {
    const link = await readHistoricalEvidence(projectId, taskId, directory);
    if (link && (link.dispositionDigest !== approvedDigest || link.development.runId !== runId ||
        link.development.changeDigest !== changeDigest || link.qa.runId !== qaRunId)) {
      throw new Error('This task already has a different historical evidence link.');
    }
    return link;
  };
  const prior = await existing();
  if (prior) return { link: prior, replayed: true };

  const review = await (options.review ?? reviewIndependentQaDisposition)({ runId, changeDigest }, qaRunId);
  if (review.digest !== approvedDigest || review.projectId !== projectId || review.development.taskId !== taskId ||
      review.development.runId !== runId || review.development.changeDigest !== changeDigest || review.qa.runId !== qaRunId) {
    throw new Error('Historical evidence requires the exact owner-approved review.');
  }

  await checkDirectory(directory);
  return withProjectWriteLock(directory, async () => {
    const prior = await existing();
    if (prior) return { link: prior, replayed: true };
    const projects = await readProjects(directory);
    const project = projects.projects.find(project => project.id === projectId);
    if (projects.revision !== review.projectRevision || !project?.tasks.some(task => task.id === taskId)) {
      throw new Error('The saved project task changed since review.');
    }
    const ledger = await (options.ledger ?? readRunLedger)();
    if (ledger.revision !== review.ledgerRevision || ledger.activeRunId !== null) throw new Error('The run ledger changed since review.');

    const link = HistoricalEvidence.parse({ version: 1, projectId, taskId, reviewedProjectRevision: review.projectRevision,
      reviewedLedgerRevision: review.ledgerRevision, dispositionDigest: approvedDigest, recordedAt: new Date().toISOString(),
      development: { runId, changeDigest, artifactManifestRef: review.development.artifactManifestRef },
      qa: { runId: qaRunId, reportRef: review.qa.reportRef, verdict: review.qa.verdict, checkOutcome: review.qa.checkOutcome },
    });
    await mkdir(store, { mode: 0o700 }).catch(error => {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    });
    await checkDirectory(store);
    const temp = join(store, `pending-${randomBytes(12).toString('hex')}.tmp`);
    const file = await open(temp, 'wx', 0o600);
    try {
      try {
        await file.writeFile(JSON.stringify(link));
        await file.sync();
      } finally {
        await file.close();
      }
      await rename(temp, target);
    } finally {
      await unlink(temp).catch(() => {});
    }
    return { link, replayed: false };
  });
}
