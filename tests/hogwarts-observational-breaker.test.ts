import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { PassThrough, Writable } from 'node:stream';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { executeApprovedTask, type ExecutionAccounting } from '../src/hogwarts/execution-lease.ts';
import { previewExecutionMigration, applyExecutionMigration } from '../src/hogwarts/execution-migration.ts';
import { createCodexResearchAdapter } from '../src/hogwarts/codex-research-adapter.ts';
import { createCodexDevelopmentAdapter } from '../src/hogwarts/codex-development-adapter.ts';
import { createCodexQaAdapter } from '../src/hogwarts/codex-qa-adapter.ts';
import { executionFileId } from '../src/hogwarts/execution-read-broker.ts';
import { ledgerDigest } from '../src/hogwarts/run-ledger-contracts.ts';
import { readRunLedger } from '../src/hogwarts/run-ledger.ts';
import { projectRunStatus, watchRunStatus } from '../src/hogwarts/run-status.ts';
import type { ExecutionApproval } from '../src/hogwarts/execution-policy.ts';
import type { WindowsJobCompletion } from '../src/hogwarts/windows-job.ts';

const hash = 'a'.repeat(64);
const projectId = '1'.repeat(24);
const taskId = '2'.repeat(24);
const now = new Date('2026-11-25T18:00:00Z');
const capabilities = { available: true, restrictedFiles: true, networkDenied: true, budgetEnforced: true, budgetObserved: true, processTreeTermination: true };

async function withTempExecution(fn: (directory: string) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), 'hw-breaker-'));
  try {
    applyExecutionMigration({ directory, reviewedDigest: previewExecutionMigration(directory).digest });
    await fn(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function makeApproval(overrides: Partial<ExecutionApproval['policy']> = {}): ExecutionApproval {
  const policy: ExecutionApproval['policy'] = {
    model: 'pinned-model',
    allowedPaths: ['src/a.ts'],
    tools: ['read_files'],
    maxMinutes: 6,
    tokenBudget: 100,
    maxCostUsd: 0,
    budgetControl: { mode: 'observational', hardStop: false, limits: { time: true, tokens: true, cost: false } },
    ...overrides,
  };
  return {
    version: 2,
    inputManifest: {
      version: 1,
      projectId,
      taskId,
      taskRevision: '3'.repeat(64),
      policyDigest: '4'.repeat(64),
      vaultBoundaryDigest: '5'.repeat(64),
      repositoryIdentity: '6'.repeat(64),
      files: [{ path: 'src/a.ts', digest: hash, identity: '8'.repeat(64), bytes: 5 }],
      digest: hash,
    },
    approvalId: 'breaker-approval-001',
    projectId,
    taskId,
    state: 'approved',
    approvedAt: now.toISOString(),
    expiresAt: '2026-11-26T18:00:00Z',
    developmentRevision: 0,
    network: false,
    vault: false,
    externalChanges: false,
    policy,
  };
}

function makeRpcFixture(
  role: 'research' | 'development' | 'qa',
  approval: ExecutionApproval,
  extraTools: Array<'read_files' | 'edit_files' | 'run_tests'> = [],
) {
  const policy = { ...approval.policy, tools: extraTools.length ? extraTools : approval.policy.tools };
  const runApproval = { ...approval, policy };
  const brief = 'Inspect approved files.';
  const run = {
    version: 1 as const,
    runId: `${role}-breaker-001`,
    requestId: `${role}-request-001`,
    agentId: `${role}-agent-001`,
    role,
    projectId,
    taskId,
    parentTaskId: taskId,
    profileRevision: hash,
    adapterId: `${role}-adapter-001`,
    adapterDescriptorDigest: hash,
    approvalId: runApproval.approvalId,
    approvalDigest: ledgerDigest(runApproval),
    taskRevision: runApproval.inputManifest!.taskRevision,
    workspaceRef: 'workspace:' + hash,
    inputManifestRef: 'manifest:' + runApproval.inputManifest!.digest,
    briefRef: 'brief:' + ledgerDigest(brief),
    policyRevision: 1,
    policy,
    remaining: { milliseconds: 360000, tokens: 100, costMicrousd: 0 },
    delegationDepth: 0 as const,
    maxOutputBytes: 2097152,
  };
  const toolReplies: Array<{ id: string; result: { success: boolean; contentItems: Array<{ type: string; text: string }> } }> = [];
  const output = new PassThrough();
  const stderr = new PassThrough();
  let complete!: (v: WindowsJobCompletion) => void;
  const completion = new Promise<WindowsJobCompletion>(resolve => { complete = resolve; });
  const input = new Writable({
    write(chunk, _encoding, callback) {
      const frame = JSON.parse(String(chunk));
      let result: unknown = {};
      if (frame.method === 'account/read') result = { account: { type: 'chatgpt' }, requiresOpenaiAuth: true, workspaceRouting: { chatgptAccountId: 'selected-account' } };
      else if (frame.method === 'model/list') result = { data: [{ id: 'pinned-model', model: 'pinned-model', hidden: false }], nextCursor: null };
      else if (frame.method === 'permissionProfile/list') result = { data: [{ id: 'bej-worker', allowed: true }], nextCursor: null };
      else if (frame.method === 'thread/start') result = { model: 'pinned-model', cwd: 'C:\\worker', activePermissionProfile: { id: 'bej-worker' }, approvalPolicy: 'never', thread: { id: 'fresh-thread', ephemeral: true, turns: [] } };
      else if (frame.method === 'turn/start') result = { turn: { id: 'fresh-turn' } };
      else if (!frame.method && frame.id) toolReplies.push(frame);
      if (frame.method && frame.id) output.write(JSON.stringify({ id: frame.id, result }) + '\n');
      callback();
    },
  });
  const job = {
    supervisorPid: 99,
    controlManifestPath: 'private',
    stdin: input,
    stdout: output,
    stderr,
    ready: Promise.resolve({ pid: 123 }),
    completion,
    terminate: async () => { complete({ confirmed: true, activeProcesses: 0, exitCode: 0, reason: 'cancel' }); return true; },
  };
  const store = {
    publishSession: async () => 'evidence:' + hash,
    publishTermination: async () => 'evidence:' + hash,
    publishReadResult: async () => ({ reference: 'tool:' + hash, evidenceRef: 'evidence:' + hash }),
    publishResearch: async () => ({
      reference: 'manifest:' + hash,
      manifest: {
        version: 1, artifactId: 'artifact-001', projectId, taskId, parentTaskId: taskId,
        producerRunId: run.runId, kind: 'research_brief', inputManifestDigest: hash,
        taskRevision: run.taskRevision, contentRef: 'artifact:' + hash, digest: hash, bytes: 5,
        mediaType: 'text/markdown', state: 'proposed',
      },
    }),
  };
  const options = {
    run,
    parentApproval: runApproval,
    context: {
      cwd: 'C:\\worker',
      model: 'pinned-model',
      accountRef: 'account:' + createHash('sha256').update('selected-account').digest('hex'),
      executableDigest: hash,
      configurationDigest: hash,
      brief,
    },
    authorize: async () => true,
    authorizeRun: () => true,
    jobFactory: async () => job,
    broker: { readFile: async () => ({ outcome: 'succeeded' as const, requestId: 'req-000000000001', fileId: hash, digest: hash, content: Buffer.from('hello') }) },
    store,
    credential: 'c'.repeat(32),
    grantRef: 'capability:' + hash,
    monotonicNow: () => 0,
  };
  return { options, output, toolReplies };
}

test('execution lease surfaces observational steer/constrain/stop transitions and run status projects parentBudgets', () => withTempExecution(async directory => {
  const authorizationDirectory = join(directory, 'authorization');
  const current = makeApproval({ budgetControl: { mode: 'observational', hardStop: true, limits: { time: true, tokens: true, cost: false } } });
  const task = { id: taskId, projectId, development: [], executionApproval: current };
  const reactions: string[] = [];
  let sequence = 0;
  const reportedTokens = [101, 102, 103];
  const sample = async () => ({
    version: 1,
    runId: 'synthetic-breaker-001',
    parentTaskId: taskId,
    sequence: ++sequence,
    kind: 'reported' as const,
    elapsedMilliseconds: sequence * 10,
    tokens: reportedTokens[sequence - 1] ?? 103,
    costMicrousd: null,
  });
  const accounting: ExecutionAccounting & { onBudgetReaction?: (reaction: 'none' | 'steer' | 'constrain' | 'stop') => void } = {
    run: {
      version: 1,
      runId: 'synthetic-breaker-001',
      requestId: 'synthetic-req-001',
      agentId: 'synthetic-agent-001',
      role: 'research',
      projectId,
      taskId,
      parentTaskId: taskId,
      profileRevision: 'a'.repeat(64),
      adapterId: 'synthetic-adapter-001',
      adapterDescriptorDigest: 'b'.repeat(64),
      approvalId: current.approvalId,
      approvalDigest: ledgerDigest(current),
      taskRevision: current.inputManifest!.taskRevision,
      workspaceRef: 'workspace:' + 'c'.repeat(64),
      inputManifestRef: 'manifest:' + current.inputManifest!.digest,
      briefRef: 'brief:' + 'd'.repeat(64),
      policyRevision: 1,
      policy: current.policy,
      remaining: { milliseconds: 360000, tokens: 100, costMicrousd: 0 },
      delegationDepth: 0,
      maxOutputBytes: 2097152,
    },
    parentApproval: current,
    sessionRef: 'evidence:' + 'e'.repeat(64),
    authorize: () => true,
    sample,
    collect: async () => ({ usage: await sample(), terminationEvidenceRef: 'evidence:' + 'f'.repeat(64), artifactManifestRef: 'manifest:' + 'a'.repeat(64) }),
    onBudgetReaction(reaction) { reactions.push(reaction); },
  };

  let stopWait!: () => void;
  const done = new Promise<void>(resolve => { stopWait = resolve; });
  await assert.rejects(
    executeApprovedTask({
      directory,
      authorizationDirectory,
      accounting,
      loadTask: async () => task,
      capabilities,
      verifyInputs: async () => {},
      now: () => now,
      monotonicNow: () => 0,
      run: async (_policy, signal) => {
        signal.addEventListener('abort', () => stopWait(), { once: true });
        await done;
        return { terminated: true, value: 'done' };
      },
      terminate: async () => true,
    }),
    /exceeds the reserved budget|budget/i,
  );

  assert.deepEqual(reactions, ['steer', 'constrain', 'stop']);
  const ledger = await readRunLedger({ directory: join(directory, 'ledger') });
  const status = projectRunStatus(ledger, 'absent') as ReturnType<typeof projectRunStatus> & {
    parentBudgets?: Array<{ projectId: string; taskId: string; reaction: string; breached: boolean; hardStop: boolean }>;
  };
  assert.equal(status.parentBudgets?.length, 1);
  assert.deepEqual(
    {
      projectId: status.parentBudgets![0].projectId,
      taskId: status.parentBudgets![0].taskId,
      reaction: status.parentBudgets![0].reaction,
      breached: status.parentBudgets![0].breached,
      hardStop: status.parentBudgets![0].hardStop,
    },
    { projectId, taskId, reaction: 'stop', breached: true, hardStop: true },
  );

  // watchRunStatus emits when parentBudgets reaction changes at the same lock/supervision state.
  const controller = new AbortController();
  const snapshots = [
    { ...status, ledgerRevision: 10, parentBudgets: [{ ...status.parentBudgets![0], reaction: 'none' as const }] },
    { ...status, ledgerRevision: 10, parentBudgets: [{ ...status.parentBudgets![0], reaction: 'steer' as const }] },
  ];
  let idx = 0;
  const stream = watchRunStatus(controller.signal, {
    intervalMs: 1,
    read: async () => snapshots[Math.min(idx++, snapshots.length - 1)],
  });
  const first = await stream.next();
  const second = await stream.next();
  controller.abort();
  assert.equal((first.value as typeof status)?.parentBudgets?.[0].reaction, 'none');
  assert.equal((second.value as typeof status)?.parentBudgets?.[0].reaction, 'steer');
}));

test('research adapter appends steer advisory and blocks new reads under constrain until recovery', async () => {
  const approval = makeApproval();
  const f = makeRpcFixture('research', approval);
  let brokerReads = 0;
  f.options.broker.readFile = async () => {
    brokerReads++;
    return { outcome: 'succeeded' as const, requestId: 'req-000000000001', fileId: hash, digest: hash, content: Buffer.from('hello') };
  };
  const adapter = createCodexResearchAdapter(f.options as never);
  const accounting = adapter.accounting as ExecutionAccounting & { onBudgetReaction?: (reaction: 'none' | 'steer' | 'constrain' | 'stop') => void };
  assert.equal(typeof accounting.onBudgetReaction, 'function');

  const signal = new AbortController().signal;
  await adapter.accounting.prepareStart!(signal);
  adapter.accounting.admitted!();
  const running = adapter.run(f.options.run.policy as never, signal);
  void running.catch(() => {});
  await nextTurn();

  const callTool = async (id: string) => {
    f.output.write(JSON.stringify({
      id,
      method: 'item/tool/call',
      params: { threadId: 'fresh-thread', turnId: 'fresh-turn', callId: id, tool: 'bej_hub_tool', arguments: { operation: 'read_file', fileId: hash, expectedDigest: hash } },
    }) + '\n');
    await nextTurn();
    await nextTurn();
    return f.toolReplies.find(reply => reply.id === id);
  };

  accounting.onBudgetReaction!('steer');
  const steered = await callTool('call-steer');
  assert.equal(steered?.result.success, true);
  assert.match(steered?.result.contentItems[0].text ?? '', /Budget advisory: steer/);
  assert.equal(brokerReads, 1);

  accounting.onBudgetReaction!('constrain');
  const constrained = await callTool('call-constrain');
  assert.equal(constrained?.result.success, false);
  assert.match(constrained?.result.contentItems[0].text ?? '', /Budget constrained/i);
  assert.equal(brokerReads, 1);

  accounting.onBudgetReaction!('steer');
  const recovered = await callTool('call-recover');
  assert.equal(recovered?.result.success, true);
  assert.equal(brokerReads, 2);

  await adapter.terminate();
});

test('development adapter blocks new reads and patches on constrain while allowing run_check for prepared patches', async () => {
  const approval = makeApproval({ tools: ['read_files', 'edit_files', 'run_tests'] });
  const f = makeRpcFixture('development', approval, ['read_files', 'edit_files', 'run_tests']);
  const fileId = executionFileId(approval.inputManifest!, 'src/a.ts');
  const reviewBody = {
    version: 1 as const,
    kind: 'development_input_review' as const,
    projectId,
    task: { title: 'Filter task', state: 'proposed' as const },
    upstream: {
      runId: 'research-' + 'b'.repeat(32),
      taskId,
      artifactManifestRef: 'manifest:' + hash,
      artifactDigest: hash,
    },
    baseline: {
      kind: 'sealed_reproduction' as const,
      workspaceRef: 'workspace:' + hash,
      inputManifestRef: 'manifest:' + hash,
      files: [{ path: 'src/a.ts', digest: hash, bytes: 5, access: 'proposed-edit' as const }],
    },
    checks: [],
    readyToRun: false as const,
  };
  const review = { ...reviewBody, digest: ledgerDigest(reviewBody) };
  let patchCalls = 0;
  let checkExecuted = 0;
  const adapter = createCodexDevelopmentAdapter({
    ...f.options,
    input: approval.inputManifest!,
    review,
    patchBroker: {
      preparePatch: async (request: { requestId: string }) => {
        patchCalls++;
        return { outcome: 'proposed', requestId: request.requestId, beforeDigest: hash, afterDigest: 'b'.repeat(64), patchRef: 'patch:' + hash } as never;
      },
    },
    registrationFor: async () => 'check-registration:' + hash,
    store: { ...f.options.store, publishChangeSet: async () => ({ reference: 'manifest:' + hash, manifest: {} }) } as never,
  });
  const accounting = adapter.accounting as ExecutionAccounting & { onBudgetReaction?: (reaction: 'none' | 'steer' | 'constrain' | 'stop') => void };
  const signal = new AbortController().signal;
  await adapter.accounting.prepareStart!(signal);
  adapter.accounting.admitted!();
  const running = adapter.run(f.options.run.policy as never, signal, {
    prepare: async patchRefs => {
      assert.deepEqual(patchRefs, ['patch:' + hash]);
      return { checkId: 'attention-focused-tests', candidateRef: 'change-workspace:' + hash, digest: hash } as never;
    },
    execute: async () => {
      checkExecuted++;
      const ev = {
        candidateRef: 'change-workspace:' + hash,
        registrationRef: 'check-registration:' + hash,
        checkId: 'attention-focused-tests',
        outcome: 'passed',
        completion: { confirmed: true, activeProcesses: 0 },
      };
      return { publishable: true, stdout: Buffer.from('ok'), stderr: Buffer.from(''), evidence: ev, evidenceDigest: ledgerDigest(ev) } as never;
    },
  });
  void running.catch(() => {});
  await nextTurn();

  const callTool = async (id: string, args: Record<string, unknown>) => {
    f.output.write(JSON.stringify({
      id,
      method: 'item/tool/call',
      params: { threadId: 'fresh-thread', turnId: 'fresh-turn', callId: id, tool: 'bej_hub_tool', arguments: args },
    }) + '\n');
    await nextTurn();
    await nextTurn();
    return f.toolReplies.find(reply => reply.id === id);
  };

  // Propose one patch while healthy.
  const patch1 = await callTool('dev-patch-1', { operation: 'prepare_patch', fileId, expectedDigest: hash, edits: [{ find: 'a', replace: 'b' }] });
  assert.equal(patch1?.result.success, true);
  assert.equal(patchCalls, 1);

  // Escalate to constrain: new read/patch calls are blocked, but run_check for already-prepared patch succeeds!
  accounting.onBudgetReaction!('constrain');
  const blockedRead = await callTool('dev-read-constrained', { operation: 'read_file', fileId, expectedDigest: hash });
  assert.equal(blockedRead?.result.success, false);
  assert.match(blockedRead?.result.contentItems[0].text ?? '', /Budget constrained/i);

  const blockedPatch = await callTool('dev-patch-constrained', { operation: 'prepare_patch', fileId, expectedDigest: hash, edits: [{ find: 'b', replace: 'c' }] });
  assert.equal(blockedPatch?.result.success, false);
  assert.match(blockedPatch?.result.contentItems[0].text ?? '', /Budget constrained/i);
  assert.equal(patchCalls, 1);

  const checkAllowed = await callTool('dev-check-constrained', { operation: 'run_check' });
  assert.ok(checkAllowed, 'Expected a tool reply for the previously prepared patch');
  assert.equal(checkAllowed.result.success, true);
  assert.match(checkAllowed.result.contentItems[0].text, /Development check outcome: passed/);
  assert.equal(checkExecuted, 1);

  await adapter.terminate();
});

test('qa adapter blocks new reads on constrain while still allowing fixed run_check', async () => {
  const approval = makeApproval({ tools: ['read_files', 'run_tests'] });
  const f = makeRpcFixture('qa', approval, ['read_files', 'run_tests']);
  const development = {
    runId: 'separate-development-run',
    manifestRef: 'manifest:' + hash,
    changeDigest: hash,
    candidateRef: 'change-workspace:' + hash,
    registrationRef: 'check-registration:' + hash,
  };
  let checkRan = 0;
  const adapter = createCodexQaAdapter({
    ...f.options,
    development,
    async runCheck() {
      checkRan++;
      const ev = {
        candidateRef: development.candidateRef,
        registrationRef: development.registrationRef,
        outcome: 'passed',
        completion: { confirmed: true, activeProcesses: 0 },
      };
      return { evidence: ev, evidenceDigest: ledgerDigest(ev), stdout: Buffer.alloc(0), stderr: Buffer.alloc(0) } as never;
    },
    store: {
      ...f.options.store,
      publishQaCheck: async () => 'evidence:' + hash,
      publishQaReport: async () => ({ reference: 'manifest:' + hash, manifest: {} }),
    } as never,
  });
  const accounting = adapter.accounting as ExecutionAccounting & { onBudgetReaction?: (reaction: 'none' | 'steer' | 'constrain' | 'stop') => void };
  const signal = new AbortController().signal;
  await adapter.accounting.prepareStart!(signal);
  adapter.accounting.admitted!();
  const running = adapter.run(f.options.run.policy as never, signal);
  void running.catch(() => {});
  await nextTurn();

  const callTool = async (id: string, args: Record<string, unknown>) => {
    f.output.write(JSON.stringify({
      id,
      method: 'item/tool/call',
      params: { threadId: 'fresh-thread', turnId: 'fresh-turn', callId: id, tool: 'bej_hub_tool', arguments: args },
    }) + '\n');
    await nextTurn();
    await nextTurn();
    return f.toolReplies.find(reply => reply.id === id);
  };

  accounting.onBudgetReaction!('constrain');
  const blockedRead = await callTool('qa-read-constrained', { operation: 'read_file', fileId: hash, expectedDigest: hash });
  assert.equal(blockedRead?.result.success, false);
  assert.match(blockedRead?.result.contentItems[0].text ?? '', /Budget constrained/i);

  const checkAllowed = await callTool('qa-check-constrained', { operation: 'run_check' });
  assert.equal(checkAllowed?.result.success, true);
  assert.equal(checkRan, 1);

  await adapter.terminate();
});
