import {createHash} from 'node:crypto';
import {lstat,open} from 'node:fs/promises';
import {homedir} from 'node:os';
import {isAbsolute,join,resolve} from 'node:path';
import {ExecutionPolicyInput,referenceBudgetControl,approvalReadiness} from './execution-policy.ts';
import {prepareExecutionInputs} from './execution-inputs.ts';
import {configuredExecutionVaultRoots,taskBinding} from './execution-binding.ts';
import {readProjects} from './projects.ts';
import type {ProjectState,ProjectTask} from './project-contracts.ts';
import type {PilotReview} from './pilot-review-contracts.ts';

export const PILOT_FILES=Object.freeze(['src/hogwarts/attention.ts','app/hogwarts/attention-desk.tsx','app/hogwarts/project-board.tsx','app/hogwarts/hogwarts.css','tests/hogwarts-attention.test.ts']);
const hash=(text:string)=>createHash('sha256').update(text).digest('hex');
export function pilotTask(projectId:string):ProjectTask{return {id:hash(`pilot-research-${projectId}`).slice(0,24),title:'Project filter · research',brief:'Research the Bej Hub attention desk project-filter pilot using only the five selected files. Identify how project selection, attention items and counts currently work; propose the smallest change for a project filter with scoped counts. Cite relative paths and relevant symbols. Do not edit files, run commands, access personal notes or contact external services.',acceptance:'A proposed research brief cites current source evidence, describes project-scoped counts and navigation, and gives a development handoff plus independent sequential QA checks. No source changes; no claim of QA completion.',status:'planned',development:[],reviews:[]};}
export const WORKER_INSPECTION_FILES=Object.freeze(['src/hogwarts/run-status.ts','src/hogwarts/worker-inspection.ts']);
export const WORKER_INSPECTION_TASK_KEY='native-worker-observability-research-20261119';
export function workerInspectionTask():ProjectTask{
 return {id:hash(WORKER_INSPECTION_TASK_KEY).slice(0,24),title:'Worker inspection · native acceptance',
  brief:'Read the two sealed status files. Explain which observed fields distinguish a ledger reservation, a controller PID and a child process tree. Cite source symbols and identify the limits of inference. Return a short research brief.',
  acceptance:'One proposed research brief describes those three evidence boundaries and the supervisor cleanup requirement. The owner validates active and terminal observations independently.',
  status:'planned',development:[],reviews:[]};
}
export const WORKER_BINDING_TASK_KEY='native-worker-binding-research-20261120';
const WORKER_BINDING_FILES=Object.freeze([...WORKER_INSPECTION_FILES,'src/hogwarts/execution-lease.ts']);
export const QUEUE_INTENT_TASK_KEY='native-queue-intent-research-20261120';
const QUEUE_INTENT_FILES=Object.freeze(['src/hogwarts/queue-intents.ts','src/hogwarts/queue-review.ts','src/hogwarts/worker-heartbeat.ts']);
export const EMERGENCY_STOP_LIVE_TASK_KEY='native-emergency-stop-live-research-20261125';
export const EMERGENCY_STOP_LIVE_DEDICATED_TASK_KEY='native-emergency-stop-live-research-20261212';
export const EMERGENCY_STOP_LIVE_MULTIPASS_TASK_KEY='native-emergency-stop-live-multipass-20261212';
export const EMERGENCY_STOP_LIVE_OWNER_CONSOLE_TASK_KEY='native-emergency-stop-live-multipass-owner-console-20261212';
export const EMERGENCY_STOP_LIVE_OWNER_CONSOLE_RETRY_TASK_KEY='native-emergency-stop-live-owner-console-retry-20261212';
const EMERGENCY_STOP_LIVE_FILES=Object.freeze(['src/hogwarts/operator-handler.ts','src/hogwarts/worker-stop.ts','src/hogwarts/worker-admission.ts']);
export const STALE_INPUT_RESEARCH_TASK_KEY='phase3-stale-input-approval-regression-v1';
const STALE_INPUT_RESEARCH_FILES=Object.freeze(['src/hogwarts/execution-binding.ts','src/hogwarts/research-candidate.ts','tests/hogwarts-research-candidate.test.ts']);
export const LIVE_LESSON_RETRIEVAL_TASK_KEY='phase3-live-lesson-retrieval-v1';
const LIVE_LESSON_RETRIEVAL_FILES=Object.freeze(['src/hogwarts/vault-memory-broker.ts','src/hogwarts/vault-run-memory.ts','tests/hogwarts-vault-memory.test.ts']);
export const RECONNECT_REPLAY_TASK_KEY='phase3-reconnect-replay-regression-v1';
const RECONNECT_REPLAY_FILES=Object.freeze(['src/hogwarts/remote-heartbeat.ts','src/hogwarts/quiet-hours.ts','src/hogwarts/action-approval.ts']);
const differentialResearchPurposes=['worker-binding','queue-intent','emergency-stop-live','emergency-stop-live-dedicated','emergency-stop-live-multipass','emergency-stop-live-owner-console','emergency-stop-live-owner-console-retry','stale-input-approval-regression','live-lesson-retrieval','reconnect-replay-regression'] as const;
type DifferentialResearchPurpose=(typeof differentialResearchPurposes)[number];
export type ResearchPurpose='worker-inspection'|DifferentialResearchPurpose;

export function supportsDifferentialResearch(purpose:string|undefined):purpose is DifferentialResearchPurpose {
 return differentialResearchPurposes.some(value=>value===purpose);
}

export function researchTaskScope(projectId:string,purpose?:ResearchPurpose){
 if(purpose===undefined)return {task:pilotTask(projectId),files:PILOT_FILES};
 if(purpose==='worker-inspection')return {task:workerInspectionTask(),files:WORKER_INSPECTION_FILES};
 if(purpose==='reconnect-replay-regression'){
  const task:ProjectTask={id:hash(RECONNECT_REPLAY_TASK_KEY).slice(0,24),title:'Regression oracle for heartbeat replay and reconnect delivery',
   brief:'Read only the three selected TypeScript files. Trace how a signed heartbeat is accepted once, how Manila quiet hours and reconnect epochs control catch-up, and how an exact owner action receipt prevents repeat application. Cite the relevant functions and source lines. Explain one regression a successful smoke check could miss, then describe how to reproduce it with disposable inputs and what result would verify the fix. Use mismatch or superseded for invalid inputs. Separate source analysis from tests actually run. Do not write files, run commands, open other paths, or contact external services.',
   acceptance:'Return one proposed research_brief with a root cause, fix pattern, and verification rule for duplicate delivery or overwrite. Include source path and line evidence. The proposed regression check should distinguish a successful initial result from refusal of the identical replay and preservation of the first durable receipt. Clearly label the check as proposed.',
   status:'planned',development:[],reviews:[]};
  return {task,files:RECONNECT_REPLAY_FILES,lessonTarget:'regression-check' as const};
 }
 if(purpose==='live-lesson-retrieval'){
  const task:ProjectTask={id:hash(LIVE_LESSON_RETRIEVAL_TASK_KEY).slice(0,24),title:"Hermione lesson retrieval and stale approval invalidation",
   brief:"Read only the three selected files. Explain how a stale approval is invalidated when the reviewed lesson revision changes, and how superseded or forgotten observations are excluded from reviewed context. Cite the source symbols and describe a verification rule without running tests or changing the vault.",
   acceptance:"Return one proposed research brief distinguishing file and project checks, active lesson history, scoped context selection, and the launch review digest. Separate code evidence from any live state claims. No edits, commands, personal notes, or external calls.",
   status:'planned',development:[],reviews:[]};
  return {task,files:LIVE_LESSON_RETRIEVAL_FILES};
 }
 if(purpose==='stale-input-approval-regression'){
  const task:ProjectTask={id:hash(STALE_INPUT_RESEARCH_TASK_KEY).slice(0,24),title:'Stale-input approval regression',
   brief:'Read only the three selected files. Trace how a changed input invalidates a stale approval. Cite the relevant symbols and describe a read-only regression check that would verify refusal without executing it. Report what the source supports and identify any untested assumptions.',
   acceptance:'Return one proposed research brief with a source-grounded root cause, fix pattern, and verification rule for stale approval rejection. Distinguish source analysis from tests actually run. No edits, commands, personal notes, or external calls.',
   status:'planned',development:[],reviews:[]};
  return {task,files:STALE_INPUT_RESEARCH_FILES};
 }
 if(purpose==='emergency-stop-live-multipass'||purpose==='emergency-stop-live-owner-console'||purpose==='emergency-stop-live-owner-console-retry'){
  const variants={
   'emergency-stop-live-multipass':{key:EMERGENCY_STOP_LIVE_MULTIPASS_TASK_KEY,title:'Emergency stop cancellation · multi-pass live acceptance'},
   'emergency-stop-live-owner-console':{key:EMERGENCY_STOP_LIVE_OWNER_CONSOLE_TASK_KEY,title:'Emergency stop cancellation · multi-pass owner-console acceptance'},
   'emergency-stop-live-owner-console-retry':{key:EMERGENCY_STOP_LIVE_OWNER_CONSOLE_RETRY_TASK_KEY,title:'Emergency stop cancellation · owner-console retry acceptance'},
  };
  const {key,title}=variants[purpose];
  const task:ProjectTask={id:hash(key).slice(0,24),title,
   brief:"Read the three sealed TypeScript files using read_files only. Make three evidence passes. First, inspect operator-handler.ts and map the owner route, request schema, and stop authorization boundaries. Second, inspect worker-stop.ts and trace how the run ID, fence, controller identity and review digest bind the request, receipt and driver outcome. Third, inspect worker-admission.ts and distinguish pause or resume from stopping a live controller. Then make a separate verification read of each file, cross-check the call sites and reject any conclusion whose citation cannot be located. Produce a proposed Research brief with a trace table, a stale-target refusal case, and a checklist that distinguishes a live driver-confirmed stop from a normal exit or a stop before job creation. Cite file paths, symbols and line ranges for each claim. Label runtime checks as proposed. Do not edit files, run shell commands, read outside the seal, or contact external services.",
   acceptance:"A proposed research_brief cites all three files, traces owner review through exact-target stop receipt and native termination, and separates admission control, normal completion, and stale-stop refusal. Include source-line citations and expected observable evidence for each proposed live acceptance check.",
   status:'planned',development:[],reviews:[]};
  return {task,files:EMERGENCY_STOP_LIVE_FILES};
 }
 if(purpose==='emergency-stop-live'||purpose==='emergency-stop-live-dedicated'){
  const dedicated=purpose==='emergency-stop-live-dedicated';
  const task:ProjectTask={id:hash(dedicated?EMERGENCY_STOP_LIVE_DEDICATED_TASK_KEY:EMERGENCY_STOP_LIVE_TASK_KEY).slice(0,24),title:dedicated?'Emergency stop cancellation · dedicated live acceptance':'Emergency stop cancellation · native live acceptance',
   brief:'Read only the three sealed operator/stop/admission files. Summarize the emergency stop digest check, controller receipt path, and driver termination settlement. Cite source paths and symbols without modifying files.',
   acceptance:'Verified live no-model containment probe, live active controller reservation, emergency stop request receipt, driver_confirmed Windows job termination, and ledger recovery to idle.',
   status:'planned',development:[],reviews:[]};
  return {task,files:EMERGENCY_STOP_LIVE_FILES};
 }
 if(purpose==='queue-intent'){
  const task:ProjectTask={id:hash(QUEUE_INTENT_TASK_KEY).slice(0,24),title:'Queue intent and heartbeat · native acceptance',
   brief:'Read the three sealed source files. Describe how a queue intent is reviewed, persisted and withdrawn, and what the controller heartbeat can establish. Cite source paths and symbols. Return a short proposed research brief.',
   acceptance:'The brief distinguishes durable queue metadata, launch authority and heartbeat observations. The operator independently verifies queue recording, live heartbeat updates and the native zero-active termination receipt.',
   status:'planned',development:[],reviews:[]};
  return {task,files:QUEUE_INTENT_FILES};
 }
 if(purpose!=='worker-binding')throw Error('Unsupported research purpose.');
 const task:ProjectTask={id:hash(WORKER_BINDING_TASK_KEY).slice(0,24),title:'Worker reservation binding · native acceptance',
  brief:'Read the three sealed source files. Explain how the controller records the run ID in its lock, how inspection correlates that ID with the active ledger reservation, and what changes when evidence disappears or conflicts. Cite relative paths and symbols. Return a short proposed research brief.',
  acceptance:'The brief describes matching, mismatched and legacy lock evidence and the independent native termination requirement. The operator validates the live reservation, PID and termination receipt.',
  status:'planned',development:[],reviews:[]};
 return {task,files:WORKER_BINDING_FILES};
}
type Model={model:string;source:PilotReview['modelSource']};
/** A suggestion only: no provider discovery, authentication read or process startup. */
export async function suggestedPilotModel():Promise<Model>{
 const explicit=process.env.BEJ_HOGWARTS_CODEX_MODEL;
 if(explicit!==undefined){if(!/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$/.test(explicit))throw Error('Invalid model suggestion.');return {model:explicit,source:'environment'};}
 const path=join(process.env.CODEX_HOME||join(homedir(),'.codex'),'config.toml');
 try{
  const before=await lstat(path);if(!before.isFile()||before.isSymbolicLink()||before.nlink!==1||before.size>65536)throw Error();
  const handle=await open(path,'r');try{
   const opened=await handle.stat();if(opened.ino!==before.ino||opened.size!==before.size||opened.mtimeMs!==before.mtimeMs)throw Error();
   const buffer=Buffer.alloc(65537);let offset=0;while(offset<buffer.length){const {bytesRead}=await handle.read(buffer,offset,buffer.length-offset,offset);if(!bytesRead)break;offset+=bytesRead;}if(offset>65536)throw Error();
   const after=await handle.stat();if(after.ino!==opened.ino||after.size!==opened.size||after.mtimeMs!==opened.mtimeMs||after.ctimeMs!==opened.ctimeMs)throw Error();
   // Only a simple root assignment is a suggestion. Tables/profiles and complex TOML stay unconfigured.
   const root=buffer.subarray(0,offset).toString('utf8').split(/^\s*\[/m)[0];
   const values=[...root.matchAll(/^\s*model\s*=\s*["']([A-Za-z0-9][A-Za-z0-9._:/-]{0,99})["']\s*(?:#.*)?$/gm)];
   if(values.length===1)return {model:values[0][1],source:'cli-config'};
  }finally{await handle.close();}
 }catch{/* Missing/unsupported local config is not account or model proof. */}
 return {model:'codex',source:'unconfigured'};
}
const samePath=(a:string,b:string)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
/** Read-only draft metadata; never persistence, a RunStart, approval, or credential grant. */
export async function buildPilotReview(options:{state?:ProjectState;repository?:string;projectId?:string;purpose?:ResearchPurpose;vaultRoots?:string[];model?:Model;now?:()=>Date}={}):Promise<PilotReview>{
 const repository=options.repository??process.cwd();if(!isAbsolute(repository)||resolve(repository)!==repository)throw Error('A canonical project repository is required.');
 const state=options.state??await readProjects(),matches=state.projects.filter(p=>isAbsolute(p.repository)&&samePath(p.repository,repository));
 if(matches.length!==1||(options.projectId!==undefined&&options.projectId!==matches[0].id))throw Error('Select the saved Bej Hub repository project.');
 const project=matches[0],{task:proposed,files}=researchTaskScope(project.id,options.purpose),saved=project.tasks.find(t=>t.id===proposed.id);
 if(saved&&taskBinding(project.id,saved)!==taskBinding(project.id,proposed))throw Error('The saved research brief changed; reconcile it before preparing a draft.');
 const model=options.model??await suggestedPilotModel();
 const policy=ExecutionPolicyInput.parse({model:model.model,allowedPaths:[...files],tools:['read_files'],maxMinutes:30,tokenBudget:100000,maxCostUsd:0,budgetControl:referenceBudgetControl()});
 const inputs=await prepareExecutionInputs({repository,projectId:project.id,taskId:proposed.id,taskRevision:taskBinding(project.id,proposed),vaultRoots:options.vaultRoots??await configuredExecutionVaultRoots(),policy});
 const scopeReady=!!saved?.executionApproval&&approvalReadiness(saved,options.now?.()??new Date()).ready&&saved.executionApproval.inputManifest?.digest===inputs.digest;
 const body={version:1 as const,mode:'draft' as const,project:{id:project.id,name:project.name,repositoryLabel:'Bej Hub'},task:{id:proposed.id,title:proposed.title,brief:proposed.brief,acceptance:proposed.acceptance,saved:!!saved},policy,modelSource:model.source,files:inputs.files.map(({path,digest,bytes})=>({path,digest,bytes})),inputManifestDigest:inputs.digest,gates:[{id:'files',label:'Current selected source metadata captured',status:'verified' as const},{id:'scope',label:'Exact research task and file scope approval',status:scopeReady?'verified' as const:'pending' as const},{id:'model',label:'CLI account and model access',status:'pending' as const},{id:'probe',label:'Current candidate native probe',status:'pending' as const},{id:'grant',label:'Credential staging and exact launch grant',status:'pending' as const}],nextAction:scopeReady?'Research task and exact file scope are approved. Private owner storage, account/model discovery, current candidate native proof and exact credential-staging consent remain before a Hub launch.':'Review the proposed research scope. Saving the task and approving exact inputs require a later owner action; current native proof and explicit credential-staging consent are still required before launch.',effects:{agentsStarted:false as const,credentialsCopied:false as const,approvalGranted:false as const}};
 return {...body,reviewedAt:(options.now?.()??new Date()).toISOString(),digest:hash(JSON.stringify(body))};
}
export function pilotReviewMarkdown(review:PilotReview){return `# Bej Hub pilot source review\n\n${review.gates.find(g=>g.id==='scope')?.status==='verified'?'Research task/file scope approved; Hub launch pending.':'Draft only — scope approval pending.'} This review starts no agent, copies no credentials and grants no launch authority.\n\nReviewed: ${review.reviewedAt}\n\nPackage SHA-256: \`${review.digest}\`\n\nProject: ${review.project.name} (\`${review.project.id}\`)\n\nProposed task: ${review.task.title} (\`${review.task.id}\`); saved: ${review.task.saved}.\n\n${review.task.brief}\n\nAcceptance: ${review.task.acceptance}\n\n## Proposed limits\n\nModel: \`${review.policy.model}\` (${review.modelSource}); account/model access unverified. Research only, read_files only. Time limit unset; no six-minute or cumulative 30-minute budget timeout. One worker, cancellation, revocation and authorization expiry remain enforced.\n\nReference-default observational budgets: token and USD warning thresholds unset; hard stopping off. Reported usage stays visible; unknown subscription cost stays unknown. Legacy numeric fields are compatibility backing values only when their explicit limit switches are disabled. No purchase or model/account fallback is authorized. No edits, checks, vault reads or external changes.\n\n## Exact selected files\n\n| Relative path | Bytes | SHA-256 |\n| --- | ---: | --- |\n${review.files.map(f=>`| ${f.path} | ${f.bytes} | ${f.digest} |`).join('\n')}\n\nInput manifest digest: \`${review.inputManifestDigest}\`\n\n## Remaining gates\n\n${review.gates.map(g=>`- [${g.status==='verified'?'x':' '}] ${g.label}`).join('\n')}\n\n${review.nextAction}\n\nThis package is an integrity snapshot, not a live launch preview or consent. Refresh after any source, task, policy, model or boundary change. Development and independent sequential QA remain later, separately approved stages.\n`;}
