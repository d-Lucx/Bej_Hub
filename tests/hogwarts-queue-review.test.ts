import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reviewQueueTask } from '../src/hogwarts/queue-review.ts';
import { bindingDigest, policyBinding, taskBinding } from '../src/hogwarts/execution-binding.ts';
import type { ExecutionApproval } from '../src/hogwarts/execution-policy.ts';
import type { ProjectState, ProjectTask } from '../src/hogwarts/project-contracts.ts';
import { emptyRunLedger, type LedgerState } from '../src/hogwarts/run-ledger-contracts.ts';

const id = '1'.repeat(24), taskId = '2'.repeat(24), prerequisiteId = '3'.repeat(24);
const at = new Date('2026-11-20T12:00:00.000Z');
const policy = { model: 'owner-model', allowedPaths: ['src/a.ts'], tools: ['read_files' as const], maxMinutes: 2,
  maxCostUsd: 0, tokenBudget: 100 };

function fixture() {
  const task: ProjectTask = { id: taskId, title: 'Private title', brief: 'Private brief', acceptance: 'Private acceptance',
    status: 'planned', development: [], reviews: [] };
  const prerequisite: ProjectTask = { ...task, id: prerequisiteId, workState: 'completed' };
  task.coordination = { assignee: 'hermione', plannedDate: null, dueDate: null, priority: 'normal', dependencies: [prerequisiteId] };
  const body = { version: 1 as const, projectId: id, taskId, taskRevision: taskBinding(id, task), policyDigest: policyBinding(policy),
    repositoryIdentity: 'a'.repeat(64), vaultBoundaryDigest: 'b'.repeat(64), files: [
      { path: 'src/a.ts', digest: 'c'.repeat(64), identity: 'd'.repeat(64), bytes: 10 },
    ] };
  const approval: ExecutionApproval = { version: 2, approvalId: 'approved-grant-01', projectId: id, taskId, state: 'approved',
    policy, approvedAt: at.toISOString(), expiresAt: new Date(at.getTime() + 86400000).toISOString(), developmentRevision: 0,
    network: false, vault: false, externalChanges: false, inputManifest: { ...body, digest: bindingDigest(body) } };
  task.executionApproval = approval;
  const state: ProjectState = { version: 1, revision: 8, projects: [{ id, name: 'Private project', repository: 'Private repo',
    memoryScope: 'Private memory', tasks: [task, prerequisite] }] };
  return { state, task, prerequisite, approval, ledger: emptyRunLedger() };
}

test('queue review binds a prospective intent to the exact scope and ledger snapshot', () => {
  const { state, ledger, approval } = fixture();
  const report = reviewQueueTask(state, ledger, id, taskId, at);
  assert.equal(report.state, 'reviewable');
  assert.deepEqual(report.blockers, []);
  assert.equal(report.intent?.approvalId, approval.approvalId);
  assert.equal(report.intent?.inputManifestDigest, approval.inputManifest?.digest);
  assert.notEqual(report.intent?.digest, reviewQueueTask(state, { ...ledger, revision: 1 }, id, taskId, at).intent?.digest);
  assert.doesNotMatch(JSON.stringify(report), /Private|src\/a.ts|owner-model/);
});

test('queue review refuses reopened prerequisites, used scopes, expired approval and changed task bindings', () => {
  const { state, task, prerequisite, ledger, approval } = fixture();
  prerequisite.workState = 'open';
  const unready = reviewQueueTask(state, ledger, id, taskId, at);
  assert.deepEqual(unready.unresolvedPrerequisites, [prerequisiteId]);
  assert.equal(unready.intent, null);
  prerequisite.workState = 'completed';
  const runs = [{ start: { runId: 'prior-run', projectId: id, taskId, approvalId: approval.approvalId }, state: 'recovered' }] as LedgerState['runs'];
  const used = reviewQueueTask(state, { ...ledger, runs }, id, taskId, new Date(approval.expiresAt));
  assert.match(used.blockers.join(' '), /expired/);
  assert.match(used.blockers.join(' '), /already used/);
  assert.equal(used.intent, null);
  task.brief += ' changed';
  assert.match(reviewQueueTask(state, ledger, id, taskId, at).blockers.join(' '), /no longer matches/);
});

test('an uncertain office reservation blocks review without leaking another task identity', () => {
  const { state, ledger } = fixture();
  const activeRunId = 'other-project-run';
  const runs = [{ start: { runId: activeRunId, projectId: '4'.repeat(24), taskId }, state: 'unknown' }] as LedgerState['runs'];
  const report = reviewQueueTask(state, { ...ledger, activeRunId, runs }, id, taskId, at);
  assert.equal(report.worker, 'uncertain');
  assert.equal(report.intent, null);
  assert.doesNotMatch(JSON.stringify(report), /other-project-run/);
});
