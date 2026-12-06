import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createOwnerBootstrap, consumeOwnerBootstrap } from '../src/hogwarts/local-owner.ts';
import { changeProjects, readProjects } from '../src/hogwarts/projects.ts';
import { seedAgentRoster } from '../src/hogwarts/agent-manifests.ts';
import { createTriageHandlers } from '../src/hogwarts/triage-handler.ts';
import { saveAgentLesson, type VaultGrant } from '../src/hogwarts/vault-memory-broker.ts';

test('triage mutations require a real local owner, exact revisions and project scope', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hw-triage-api-'));
  try {
    const owner = join(root, 'owner'), projects = join(root, 'projects'), agents = join(root, 'agents');
    const ledger = join(root, 'missing-ledger'), vault = join(root,'vault');
    const session = await consumeOwnerBootstrap(await createOwnerBootstrap(owner), owner);
    assert.ok(session);
    const api = createTriageHandlers({ ownerDirectory: owner, projectDirectory: projects, agentsDirectory: agents, ledgerDirectory: ledger, vaultRoots: async()=>[vault] });
    const post = (body: object, key: string, cookie = true, origin = 'http://localhost:3000') => new Request('http://localhost:3000/api/hogwarts', {
      method: 'POST', headers: { host: 'localhost:3000', origin, 'content-type': 'application/json', 'idempotency-key': key,
        'x-bej-actor': 'owner', ...(cookie ? { cookie: `bej_hogwarts=${session}` } : {}) }, body: JSON.stringify(body),
    });
    const create = (expectedRevision: number, action: object) => changeProjects({ expectedRevision, idempotencyKey: `project-fixture-${expectedRevision}`, ...action }, { directory: projects });
    const created = await create(0, { action: 'create_project', name: 'Fixture', repository: '' });
    const projectId = created.state.projects[0].id;
    const taskId = (await create(1, { action: 'create_task', projectId, title: 'One', brief: 'Draft', acceptance: 'Verify' })).state.projects[0].tasks[0].id;
    await create(2, { action: 'set_task_coordination', projectId, taskId, coordination: { assignee: 'hermione', plannedDate: null, dueDate: null, priority: 'normal', dependencies: [] } });
    const comments = { expectedRevision: 3, projectId, taskId, text: 'Owner comment' };
    const anon = await api.comments(post(comments, 'api-comment-fixture', false));
    assert.equal(anon.status, 401);
    assert.match(anon.headers.get('cache-control') ?? '', /no-store/);
    assert.equal((await api.comments(post(comments, 'api-comment-fixture', true, 'https://another.example'))).status, 403);
    assert.equal((await api.comments(post({ ...comments, sender: 'Harry' }, 'api-comment-fixture'))).status, 400);
    assert.equal((await api.comments(post(comments, 'api-comment-fixture'))).status, 200);
    assert.equal((await api.comments(post(comments, 'api-comment-fixture'))).status, 200);
    assert.equal((await api.comments(post(comments, 'api-stale-comment-fixture'))).status, 409);

    assert.equal((await api.availability(post({ expectedRevision: 4, available: false }, 'api-busy-fixture'))).status, 200);
    assert.equal((await api.handoff(post({ expectedRevision: 5, projectId, taskId, fromAgentId: 'hermione', toAgentId: 'harry' }, 'api-handoff-fixture'))).status, 200);
    const macro = await api.createMacro(post({ expectedRevision: 6, projectId, name: 'QA', patch: { addTags: ['#QA'] } }, 'api-macro-fixture'));
    assert.equal(macro.status, 200);
    const macroId = (await readProjects(projects)).projects[0].taskMacros![0].id;
    assert.equal((await api.runMacro(post({ expectedRevision: 7, projectId, taskIds: [taskId, 'a'.repeat(24)] }, 'api-run-macro-fixture'), macroId)).status, 404);
    assert.equal((await api.runMacro(post({ expectedRevision: 7, projectId, taskIds: [taskId] }, 'api-run-macro-fixture'), macroId)).status, 200);
    const current = await readProjects(projects);
    assert.equal(current.revision, 8);
    assert.equal(current.agentsAvailable, false);
    assert.equal(current.projects[0].tasks[0].coordination?.assignee, 'harry');
    assert.deepEqual(current.projects[0].tasks[0].triage?.tags, ['qa']);

    const roster = await seedAgentRoster({ directory: agents });
    const rest = { expectedRevision: roster.revision };
    assert.equal((await api.rest(post(rest, 'api-agent-rest-fixture'), 'harry-potter')).status, 200);
    assert.equal((await api.rest(post(rest, 'api-stale-rest-fixture'), 'harry-potter')).status, 409);
    assert.equal((await api.failure(post({ expectedRevision: 0, runId: 'fixture-run-0001', fence: 1, kind: 'truncated' }, 'api-fault-idle-fixture'))).status, 409);

    const lessonPrefix='Hogwarts Office/Agents/harry-potter/lessons/';
    await mkdir(join(vault,lessonPrefix),{recursive:true});
    const grant:VaultGrant={version:1,agentId:'harry-potter',projectId,readPrefixes:[lessonPrefix],writeLessonPrefix:lessonPrefix,
      explicitPersonalNotes:[],allowPolicyWrites:false,allowSourceEdits:false};
    const lesson=await saveAgentLesson(vault,grant,{lessonId:'fixture-lesson',kind:'observation',summary:'Private lesson text.',
      evidenceRef:'evidence:'+'b'.repeat(64),runId:'fixture-run-0001',taskId});
    const base=join(vault,lessonPrefix,'fixture-lesson.json');
    const saved=await readFile(base,'utf8');
    const undo={projectId,agentId:'harry-potter',expectedVersion:1,expectedDigest:lesson.record.digest};
    assert.equal((await api.undo(post(undo,'api-lesson-undo-fixture',false),'fixture-lesson')).status,401);
    assert.equal((await api.undo(post({...undo,expectedDigest:'c'.repeat(64)},'api-wrong-lesson-fixture'),'fixture-lesson')).status,409);
    const undone=await api.undo(post(undo,'api-lesson-undo-fixture'),'fixture-lesson');
    assert.equal(undone.status,200);
    assert.doesNotMatch(await undone.text(),/private lesson text/i);
    assert.equal(await readFile(base,'utf8'),saved);
    assert.equal((await api.undo(post(undo,'api-lesson-undo-fixture'),'fixture-lesson')).status,200);
  } finally { await rm(root, { recursive: true, force: true }); }
});
