import { z } from 'zod';
import { privateResponse } from './access.ts';
import { agentsDirectory, changeAgentRoster, readAgentRoster } from './agent-manifests.ts';
import { hostedOffice } from './connection.ts';
import { commitDailyVaultReport, configuredMemoryVaultRoots, createVaultPolicyApprovals, liveVaultStatus } from './live-vault.ts';
import { configuredLiveVaultRoot } from './live-vault-config.ts';
import { sha256VaultBytes } from './vault-filesystem.ts';
import { localOwnerAccess, trustedLocal } from './local-owner.ts';
import { ProjectCommand, ProjectError } from './project-contracts.ts';
import { changeProjects, projectDirectory, readProjects } from './projects.ts';
import { changeRunLedger, readRunLedger, runLedgerDirectory } from './run-ledger.ts';
import { RunLedgerCommand, RunLedgerError } from './run-ledger-contracts.ts';
import { saveAgentLesson, undoAgentLesson, type VaultGrant } from './vault-memory-broker.ts';
import { browseOfficeMemory } from './office-memory.ts';
import { projectOfficeTasks } from '../lib/hogwarts/office-projections.ts';

const key = z.string().regex(/^[A-Za-z0-9_-]{12,128}$/);
const revision = z.number().int().nonnegative().safe();
const agentId = z.string().regex(/^[a-z][a-z0-9-]{2,63}$/);
const projectId = z.string().regex(/^[a-f0-9]{24}$/);
const restRequest = z.object({ expectedRevision: revision }).strict();
const undoRequest = z.object({ agentId, projectId, expectedVersion: revision.min(1).max(999999999998), expectedDigest: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
const vaultPath = z.string().min(1).max(260);
const vaultRequest = z.discriminatedUnion('operation', [
  z.object({operation:z.literal('preview_policy'),path:vaultPath,content:z.string().min(1).max(8000)}).strict(),
  z.object({operation:z.literal('apply_policy'),path:vaultPath,approvalId:z.string().regex(/^[a-f0-9]{32}$/),
    diffDigest:z.string().regex(/^[a-f0-9]{64}$/)}).strict(),
  z.object({operation:z.literal('write_daily_summary')}).strict(),
  z.object({operation:z.literal('record_lesson'),agentId,projectId,lesson:z.unknown()}).strict(),
]);
type Json = Record<string, unknown>;

async function readBody(request: Request): Promise<Json> {
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') throw new ProjectError('JSON required.',415);
  const reader = request.body?.getReader();
  if (!reader) throw new ProjectError('Request details required.',400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done,value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 16384) { await reader.cancel(); throw new ProjectError('Request is too large.',413); }
      chunks.push(value);
    }
    const parsed: unknown = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || 'action' in parsed || 'idempotencyKey' in parsed) throw Error();
    return parsed as Json;
  } catch (error) {
    if(error instanceof ProjectError) throw error;
    throw new ProjectError('Invalid request details.',400);
  } finally { reader.releaseLock(); }
}

type Options = { ownerDirectory?: string; projectDirectory?: string; agentsDirectory?: string; ledgerDirectory?: string; vaultRoots?: () => Promise<string[]> };
type Mutation = (body: Json, idempotencyKey: string, authorize: () => Promise<boolean>) => Promise<Response>;

export function createTriageHandlers(options: Options = {}) {
  const approvals = createVaultPolicyApprovals();
  const vaultRoot = async () => {
    const root = options.vaultRoots ? (await options.vaultRoots())[0] : configuredLiveVaultRoot();
    if (!root) throw new ProjectError('Direct Windows vault sync is disabled.',503);
    return root;
  };
  const localMutation = async (request: Request, operation: Mutation) => {
    const authorize = () => localOwnerAccess(request, options.ownerDirectory);
    try {
      if (hostedOffice() || !trustedLocal(request,true)) return privateResponse({error:'Available in the local office only.'},403);
      if (!await authorize()) return privateResponse({error:'Connect your local owner session.'},401);
      if (new URL(request.url).search) return privateResponse({error:'Mutation queries are not supported.'},400);
      const idempotencyKey = key.parse(request.headers.get('idempotency-key'));
      const body = await readBody(request);
      if (!await authorize()) return privateResponse({error:'Connect your local owner session.'},401);
      return await operation(body,idempotencyKey,authorize);
    } catch (error) {
      if(error instanceof z.ZodError) return privateResponse({error:'Check the request fields and revision.'},400);
      if(error instanceof ProjectError) return privateResponse({error:error.message},error.status);
      if(error instanceof RunLedgerError) return privateResponse({error:'Runner request refused. Refresh the exact active run, fence and revision.'},409);
      return privateResponse({error:'Office storage is unavailable. Refresh before retrying.'},503);
    }
  };

  const project = (request: Request, action: string, routeMacroId?: string) => localMutation(request,async(body,idempotencyKey,authorize)=>{
    if(routeMacroId!==undefined&&'macroId' in body)throw new ProjectError('Use the macro ID in the route.',400);
    const command=ProjectCommand.parse({...body,action,idempotencyKey,...(routeMacroId!==undefined?{macroId:routeMacroId}:{})});
    const {state,replayed}=await changeProjects(command,{directory:options.projectDirectory??projectDirectory(),authorize});
    if(command.action==='set_agent_availability')return privateResponse({revision:state.revision,available:state.agentsAvailable??true,replayed});
    const project='projectId' in command?state.projects.find(entry=>entry.id===command.projectId):undefined;
    const task=project&&'taskId' in command?projectOfficeTasks({...state,projects:[project]}).find(item=>item.taskId===command.taskId):undefined;
    return privateResponse({revision:state.revision,replayed,project:{id:project?.id,taskOrder:project?.taskOrder??[],macros:project?.taskMacros??[]},...(task?{task}:{})});
  });

  return {
    vaultStatus: async (request:Request) => {
      try {
        if (hostedOffice() || !trustedLocal(request)) return privateResponse({error:'Available in the local office only.'},403);
        if (!await localOwnerAccess(request,options.ownerDirectory)) return privateResponse({error:'Connect your local owner session.'},401);
        if (!options.vaultRoots && !configuredLiveVaultRoot()) return privateResponse({source:'disabled',folders:[],changedAt:null});
        const browse = new URL(request.url).searchParams.get('view') === 'office';
        const root = await vaultRoot();
        const status = browse ? { source:'office', ...await browseOfficeMemory(root,
          (await readAgentRoster(options.agentsDirectory ?? agentsDirectory())).agents,
          (await readProjects(options.projectDirectory ?? projectDirectory())).projects.map(project => project.id)) }
          : await liveVaultStatus(root);
        if (!await localOwnerAccess(request,options.ownerDirectory)) return privateResponse({error:'Connect your local owner session.'},401);
        return privateResponse(status);
      } catch {
        return privateResponse({error:'Vault freshness is unavailable.'},503);
      }
    },
    vault: (request:Request) => localMutation(request,async(body,_key,authorize)=>{
      const action = vaultRequest.parse(body);
      const root = await vaultRoot();
      const cookie = request.headers.get('cookie')?.split(';').map(value=>value.trim()).find(value=>value.startsWith('bej_hogwarts='));
      if (!cookie) throw new ProjectError('Connect your local owner session.',401);
      const owner = sha256VaultBytes(cookie);
      if (action.operation==='preview_policy') return privateResponse(await approvals.preview(root,owner,action.path,action.content));
      if (action.operation==='apply_policy') return privateResponse(await approvals.apply(root,owner,action,authorize));
      const state = await readProjects(options.projectDirectory??projectDirectory());
      if (action.operation==='record_lesson') {
        const task = z.object({taskId:projectId}).passthrough().parse(action.lesson);
        if (!state.projects.some(project=>project.id===action.projectId && project.tasks.some(item=>item.id===task.taskId))) {
          throw new ProjectError('Select a task from the lesson’s project.',404);
        }
        const directory = options.agentsDirectory??agentsDirectory();
        const findAgent = async () => (await readAgentRoster(directory)).agents.find(agent=>agent.agentId===action.agentId);
        const agent = await findAgent();
        const namespace = `Hogwarts Office/Agents/${action.agentId}`;
        const canWrite = (candidate:typeof agent) => candidate && candidate.status!=='disabled' &&
          candidate.memoryScope.replace(/\/$/,'')===namespace;
        if (!canWrite(agent)) throw new ProjectError('The agent needs an approved Hogwarts Office lesson namespace.',403);
        const grant:VaultGrant = {version:1,agentId:action.agentId,projectId:action.projectId,readPrefixes:[namespace],
          writeLessonPrefix:namespace+'/lessons/',explicitPersonalNotes:[],allowPolicyWrites:false,allowSourceEdits:false};
        const {record,deduplicated} = await saveAgentLesson(root,grant,action.lesson,{markdown:true,authorize:async()=>{
          const current = await findAgent();
          return await authorize() && Boolean(canWrite(current) && current?.profileRevision===agent?.profileRevision);
        }});
        return privateResponse({id:record.lessonId,version:record.versionNumber,digest:record.digest,deduplicated},deduplicated?200:201);
      }
      const tasks = projectOfficeTasks(state);
      return privateResponse(await commitDailyVaultReport(root,{at:new Date(),tasks,runTotals:null},authorize),201);
    }),
    comments: (request:Request) => project(request,'add_task_comment'),
    handoff: (request:Request) => project(request,'handoff_task'),
    availability: (request:Request) => project(request,'set_agent_availability'),
    createMacro: (request:Request) => project(request,'save_task_macro'),
    deleteMacro: (request:Request,id:string) => project(request,'delete_task_macro',id),
    runMacro: (request:Request,id:string) => project(request,'run_task_macro',id),
    rest: (request:Request,id:string) => localMutation(request,async(body,idempotencyKey,authorize)=>{
      const selected=agentId.parse(id);
      const {expectedRevision}=restRequest.parse(body);
      const {state,replayed}=await changeAgentRoster({action:'rest_agent',agentId:selected,expectedRevision,idempotencyKey},
        {directory:options.agentsDirectory??agentsDirectory(),authorize});
      return privateResponse({revision:state.revision,agentId:selected,restedAt:state.rest?.[selected]??null,staminaSource:'simulated',replayed});
    }),
    undo: (request:Request,id:string) => localMutation(request,async(body,idempotencyKey,authorize)=>{
      if(!/^[a-z][a-z0-9-]{1,63}$/.test(id))throw new ProjectError('Invalid lesson identifier.',400);
      const selection=undoRequest.parse(body);
      const directory=options.agentsDirectory??agentsDirectory();
      const roster=await readAgentRoster(directory);
      const agent=roster.agents.find(item=>item.agentId===selection.agentId);
      const scope=agent?.memoryScope.replace(/\/$/,'');
      if (!agent||agent.status==='disabled'||(scope!==`Hogwarts Office/Agents/${agent.agentId}`&&scope!==`Agents/${agent.agentId}`))throw new ProjectError('The registered agent lesson scope is unavailable.',404);
      const roots=await (options.vaultRoots??configuredMemoryVaultRoots)();
      if(!roots[0])throw Error('Vault root is unavailable.');
      const grant:VaultGrant={version:1,agentId:agent.agentId,projectId:selection.projectId,readPrefixes:[`${scope}/`],
        writeLessonPrefix:`${scope}/lessons/`,explicitPersonalNotes:[],allowPolicyWrites:false,allowSourceEdits:false};
      const {record,replayed}=await undoAgentLesson(roots[0],grant,id,{expectedVersion:selection.expectedVersion,expectedDigest:selection.expectedDigest,idempotencyKey},{authorize:async()=>{
        if(!await authorize())return false;
        const current=(await readAgentRoster(directory)).agents.find(item=>item.agentId===agent.agentId);
        if(!current||current.status==='disabled'||current.memoryScope!==agent.memoryScope||current.profileRevision!==agent.profileRevision)throw new ProjectError('The agent scope changed. Review the current roster.');
        return true;
      }});
      return privateResponse({id:record.lessonId,version:record.versionNumber,digest:record.digest,supersedesDigest:record.supersedesDigest,status:'superseded',replayed});
    }),
    failure: (request:Request) => localMutation(request,async(body,idempotencyKey,authorize)=>{
      const command=RunLedgerCommand.parse({...body,action:'request_runner_fault',idempotencyKey});
      if(command.action!=='request_runner_fault')throw new ProjectError('Invalid runner fault request.',400);
      const directory=options.ledgerDirectory??runLedgerDirectory();
      const before=await readRunLedger({directory});
      const target=before.runs.find(run=>run.start.runId===command.runId&&run.fence===command.fence);
      if(!target||(!target.faultRequestedAt&&(before.activeRunId!==command.runId||target.state!=='running')))throw new ProjectError('The selected worker reservation is not running.',409);
      if(!await authorize())throw new ProjectError('Connect your local owner session.',401);
      const {state,replayed}=await changeRunLedger(command,{directory,authorize:(entry,state)=>entry.action==='request_runner_fault'&&
        state.runs.some(run=>run.start.runId===entry.runId&&run.fence===entry.fence&&
          (run.faultRequestedAt||state.activeRunId===entry.runId&&run.state==='running'))});
      const run=state.runs.find(entry=>entry.start.runId===command.runId&&entry.fence===command.fence)!;
      const status=run.failureEvidenceRef?'settled':run.state==='unknown'?'requires_recovery':'requested';
      return privateResponse({runId:command.runId,fence:command.fence,revision:state.revision,kind:command.kind,status,replayed},status==='requested'?202:200);
    }),
  };
}

export const triageHandlers=createTriageHandlers();
