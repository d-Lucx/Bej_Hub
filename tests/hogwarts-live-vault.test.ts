import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { prepareExecutionInputs, type ExecutionInputContext } from '../src/hogwarts/execution-inputs.ts';
import { commitDailyVaultReport, configuredMemoryVaultRoots, inspectLiveVault, prepareLiveVault, watchVaultFreshness } from '../src/hogwarts/live-vault.ts';
import { configuredLiveVaultRoot } from '../src/hogwarts/live-vault-config.ts';
import { consumeOwnerBootstrap, createOwnerBootstrap } from '../src/hogwarts/local-owner.ts';
import { createTriageHandlers } from '../src/hogwarts/triage-handler.ts';
import { HOGWARTS_VAULT_FOLDERS, readScopedVaultNote, saveAgentLesson, searchScopedVaultNotes, undoAgentLesson, type VaultGrant } from '../src/hogwarts/vault-memory-broker.ts';
import { publishNewVaultFile, readVaultFile } from '../src/hogwarts/vault-filesystem.ts';

async function fixture(use: (root:string,base:string) => Promise<void>) {
  const base = await mkdtemp(join(tmpdir(),'bej-live-vault-'));
  const root = join(base,'vault');
  try { await use(root,base); }
  finally { await rm(base,{recursive:true,force:true}); }
}

const approve = async () => true;
const projectId = '1'.repeat(24);
const taskId = '2'.repeat(24);
const prefix = 'Hogwarts Office/Agents/hermione-granger/lessons/';
const grant:VaultGrant = {version:1,agentId:'hermione-granger',projectId,readPrefixes:[prefix],
  writeLessonPrefix:prefix,explicitPersonalNotes:[],allowPolicyWrites:false,allowSourceEdits:false};
const hasStatus = (status:number) => (error:unknown) => (error as {status?:number}).status === status;

test('live vault boot creates only the office layout on a missing or empty root', () => fixture(async (root,base) => {
  assert.equal(configuredLiveVaultRoot(),undefined);
  assert.deepEqual(await configuredMemoryVaultRoots(),[]);
  for (const current of [root,join(base,'empty')]) {
    if (current !== root) await mkdir(current);
    await prepareLiveVault(current);
    assert.deepEqual(await readdir(current),['Hogwarts Office']);
    assert.deepEqual((await readdir(join(current,'Hogwarts Office'))).sort(),[...HOGWARTS_VAULT_FOLDERS].sort());
  }
  const legacy = join(base,'legacy');
  await mkdir(join(legacy,'Secretary','Daily'),{recursive:true});
  await writeFile(join(legacy,'existing.md'),'# Existing checkbox\n- [ ] Keep it');
  const before = await readdir(legacy);
  await prepareLiveVault(legacy);
  await prepareLiveVault(legacy);
  assert.deepEqual(await readdir(legacy),before);
  assert.equal(await readFile(join(legacy,'existing.md'),'utf8'),'# Existing checkbox\n- [ ] Keep it');
}));

test('owner memory endpoints return HTTP 403 for Secretary writes, path escapes and Windows junctions', () => fixture(async (root,base) => {
  await prepareLiveVault(root);
  await mkdir(join(root,'Secretary','Daily'),{recursive:true});
  await writeFile(join(root,'Secretary','Daily','plan.md'),'Secretary authoritative plan');
  const outside = join(base,'outside');
  await mkdir(outside);
  await writeFile(join(outside,'external.md'),'External bytes');
  await symlink(outside,join(root,'Hogwarts Office','Policies','alias'),process.platform==='win32'?'junction':'dir');
  const ownerDir = join(base,'owner');
  const session = await consumeOwnerBootstrap(await createOwnerBootstrap(ownerDir),ownerDir);
  assert.ok(session);
  const handlers = createTriageHandlers({ownerDirectory:ownerDir,vaultRoots:async()=>[root]});
  const send = (path:string) => handlers.vault(post({operation:'preview_policy',path,content:'Proposed text'},session));
  for (const path of [
    'Secretary/Daily/plan.md','sEcReTaRy\\Daily\\plan.md','Hogwarts Office/Policies/../Projects/other.md',
    '//server/share/private.md','\\\\?\\C:\\private.md','Hogwarts Office/Policies/alias/external.md',
    'Hogwarts Office/Policies/NUL.md','Hogwarts Office/Policies/check.md:hidden',
  ]) assert.equal((await send(path)).status,403,path);
  await assert.rejects(publishNewVaultFile(root,'Secretary/Daily/new.md','Forbidden'),hasStatus(403));
  await assert.rejects(publishNewVaultFile(root,'Hogwarts Office/Policies/unapproved.md','Forbidden'),hasStatus(403));
  await assert.rejects(readVaultFile(root,'Hogwarts Office/Policies/alias/external.md'),hasStatus(403));
  assert.equal((await readVaultFile(root,'Secretary/Daily/plan.md')).content,'Secretary authoritative plan');
  assert.deepEqual(await readdir(outside),['external.md']);
}));

test('Markdown lesson creation, deduplication and idempotent undo retain both original bytes and provenance', () => fixture(async root => {
  await prepareLiveVault(root);
  const path = prefix+'citation.md';
  const lesson = {lessonId:'citation',taskId,runId:'run-fixture',kind:'observation',summary:'Cite a page number.',evidenceRef:'evidence:'+'f'.repeat(64)};
  const created = await saveAgentLesson(root,grant,lesson,{markdown:true});
  assert.equal((await saveAgentLesson(root,grant,lesson,{markdown:true})).deduplicated,true);
  const original = await readFile(join(root,path),'utf8');
  assert.match(original,/^---\nbejLesson:/);
  assert.match(original,new RegExp(taskId));
  assert.match(original,/run-fixture/);
  assert.match(original,/"recordedAt":/);
  assert.deepEqual((await searchScopedVaultNotes(root,grant,'Cite')).map(hit=>hit.path),[path]);
  const undo = {expectedVersion:1,expectedDigest:created.record.digest,idempotencyKey:'vault-fixture-undo-key'};
  const result = await undoAgentLesson(root,grant,'citation',undo);
  assert.equal(result.record.supersedesDigest,created.record.digest);
  assert.equal(await readFile(join(root,path),'utf8'),original);
  assert.match(await readFile(join(root,prefix+'citation.v000000000002.md'),'utf8'),/Supersession/);
  assert.ok((await undoAgentLesson(root,grant,'citation',undo)).replayed);
  await assert.rejects(readScopedVaultNote(root,grant,path),hasStatus(404));
  assert.deepEqual(await searchScopedVaultNotes(root,grant,'Cite'),[]);
  await assert.rejects(saveAgentLesson(root,grant,{...lesson,summary:'password: fixture-long-secret'},{markdown:true}),hasStatus(403));
}));

const origin = 'http://127.0.0.1:3000';
function post(body:unknown,session?:string) {
  return new Request(origin+'/api/hogwarts/memory',{method:'POST',body:JSON.stringify(body),
    headers:{host:'127.0.0.1:3000',origin,'content-type':'application/json','idempotency-key':'test-vault-operation',
      ...(session?{cookie:'bej_hogwarts='+session}:{'x-bej-actor':'owner'})}});
}

test('vault policy approval binds owner, path and diff, rejects stale edits, and publishes exactly one revision', () => fixture(async (root,base) => {
  await prepareLiveVault(root);
  const path = 'Hogwarts Office/Policies/policy.md';
  await writeFile(join(root,path),'Before');
  const dir = join(base,'owner');
  const owner = await consumeOwnerBootstrap(await createOwnerBootstrap(dir),dir);
  const other = await consumeOwnerBootstrap(await createOwnerBootstrap(dir),dir);
  assert.ok(owner && other);
  const {vault} = createTriageHandlers({ownerDirectory:dir,vaultRoots:async()=>[root]});
  const preview = {operation:'preview_policy',path,content:'New owner policy'};
  assert.equal((await vault(post(preview))).status,401);
  const getApproval = async () => {
    const response = await vault(post(preview,owner));
    assert.equal(response.status,200);
    const {approvalId,diffDigest} = await response.json();
    return {operation:'apply_policy',path,approvalId,diffDigest};
  };
  const stale = await getApproval();
  assert.equal((await vault(post(stale,other))).status,403);
  assert.equal((await vault(post({...stale,diffDigest:'a'.repeat(64)},owner))).status,403);
  await writeFile(join(root,path),'Obsidian edited this');
  assert.equal((await vault(post(stale,owner))).status,409);
  assert.deepEqual(await readdir(join(root,'Hogwarts Office','Policies')),['policy.md']);
  const fresh = await getApproval();
  const results = await Promise.all([vault(post(fresh,owner)),vault(post(fresh,owner))]);
  assert.deepEqual(results.map(result=>result.status).sort(),[200,409]);
  const {revisionPath} = await results.find(result=>result.ok)!.json();
  assert.equal(await readFile(join(root,revisionPath),'utf8'),preview.content);
  assert.equal(await readFile(join(root,path),'utf8'),'Obsidian edited this');
}));

test('Restricted Section, unselected personal notes and credential-like text stay out of scoped search and task inputs', () => fixture(async (root,base) => {
  await prepareLiveVault(root);
  await mkdir(join(root,'Personal'));
  const project = 'Hogwarts Office/Projects/'+projectId;
  await mkdir(join(root,project,'Restricted Section'),{recursive:true});
  await writeFile(join(root,project,'Restricted Section','private.md'),'boundary sentinel');
  await writeFile(join(root,project,'credential-text.md'),'boundary sentinel\ntoken: secret-fixture');
  await writeFile(join(root,project,'safe.md'),'Boundary safe note');
  await writeFile(join(root,'Personal','private.md'),'boundary sentinel');
  const selected = {...grant,readPrefixes:[project,'Personal'],explicitPersonalNotes:[project+'/Restricted Section/private.md']};
  assert.deepEqual((await searchScopedVaultNotes(root,selected,'boundary')).map(item=>item.path),[project+'/safe.md']);
  const repository = join(base,'repo');
  await mkdir(join(repository,'The Restricted_Section'),{recursive:true});
  await writeFile(join(repository,'The Restricted_Section','private.md'),'boundary sentinel');
  const ctx:ExecutionInputContext = {projectId,taskId,taskRevision:'a'.repeat(64),repository,vaultRoots:[root],
    policy:{model:'fixture',allowedPaths:['The Restricted_Section/private.md'],tools:['read_files'],maxMinutes:1,tokenBudget:100,maxCostUsd:1}};
  await assert.rejects(prepareExecutionInputs(ctx),error=>/refused/.test(String(error))&&!/sentinel|Restricted_Section/.test(String(error)));
  await assert.rejects(prepareExecutionInputs({...ctx,repository:root,policy:{...ctx.policy,allowedPaths:['Personal/private.md']}}),/refused/);
}));

test('Manila reports are atomic, exclusive, and isolated from Secretary; watcher refreshes metadata', () => fixture(async root => {
  await prepareLiveVault(root);
  await mkdir(join(root,'Secretary','Daily'),{recursive:true});
  await writeFile(join(root,'Secretary','Daily','2026-12-05-daily-summary.md'),'Original Secretary');
  const report = {at:new Date('2026-12-04T17:00:00Z'),tasks:[],runTotals:null};
  const watcher = await watchVaultFreshness(root);
  try {
    const before = await watcher.status();
    assert.equal(before.folders.find(folder=>folder.path==='Hogwarts Office/Daily')?.markdownFiles,0);
    const out = await commitDailyVaultReport(root,report,approve);
    assert.equal(out.path,'Hogwarts Office/Daily/2026-12-05-daily-summary.md');
    assert.match(await readFile(join(root,out.path),'utf8'),/Usage: unknown/);
    await assert.rejects(commitDailyVaultReport(root,report,approve),hasStatus(409));
    assert.deepEqual(await readdir(join(root,'Hogwarts Office','Daily')),['2026-12-05-daily-summary.md']);
    assert.equal(await readFile(join(root,'Secretary','Daily','2026-12-05-daily-summary.md'),'utf8'),'Original Secretary');
    const until = Date.now()+3000;
    while (!(await watcher.status()).changedAt && Date.now()<until) await new Promise(resolve=>setTimeout(resolve,50));
    assert.ok((await watcher.status()).changedAt);
    assert.equal((await inspectLiveVault(root)).folders.find(folder=>folder.path==='Hogwarts Office/Daily')?.markdownFiles,1);
  } finally { watcher.close(); }
}));
