import type {z} from 'zod';
import {lstat} from 'node:fs/promises';
import {readAgentRoster} from './agent-manifests.ts';
import {configuredLiveVaultRoot} from './live-vault-config.ts';
import {ProjectError} from './project-contracts.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';
import type {RunStartRecord} from './runtime-protocol.ts';
import {canonicalVaultRoot} from './vault-filesystem.ts';
import {readAutomatedVaultLessons,saveAgentLesson,type VaultGrant} from './vault-memory-broker.ts';
import {runLessonSummaries,type RunLessonCode,type RunVaultAuditRecord,type RunVaultReview} from './vault-run-contracts.ts';
import type {RunnerFailureMode} from '../lib/hogwarts/runner-failure.ts';

type Scope=Pick<RunStartRecord,'agentId'|'role'|'projectId'|'taskId'>;
type Review=z.infer<typeof RunVaultReview>;
export type RunVaultFixture={root:string;loadRoster:typeof readAgentRoster};
const agents={
 research:['hermione-research','hermione-granger'],
 development:['harry-development','harry-potter'],
 qa:['cedric-independent-qa','cedric-diggory'],
} as const;
const denied=()=>new ProjectError('Codex vault access denied for the current agent scope.',403);
const lessonId=(grant:VaultGrant,lesson:RunLessonCode)=>'learning-'+ledgerDigest([grant.projectId,lesson]).slice(0,24);
const sameRoot=(left:string,right:string)=>process.platform==='win32'?left.toLowerCase()===right.toLowerCase():left===right;

async function resolveGrant(scope:Scope,vaultRoots:readonly string[],fixture?:RunVaultFixture) {
 const input=fixture?.root??configuredLiveVaultRoot();
 if(!input)return undefined;
 if(!vaultRoots.some(root=>sameRoot(root,input)))throw denied();
 const root=await canonicalVaultRoot(input);
 const identity=await lstat(root,{bigint:true});
 if(identity.ino===0n||identity.isSymbolicLink()||!identity.isDirectory())throw denied();
 const [runnerId,agentId]=agents[scope.role];
 const agent=(await (fixture?.loadRoster??readAgentRoster)()).agents.find(entry=>entry.agentId===agentId);
 const memoryScope=`Hogwarts Office/Agents/${agentId}/`;
 if((scope.agentId!==runnerId&&scope.agentId!==agentId)||!agent||agent.role!==scope.role||
   agent.engine!=='codex'||agent.status!=='active'||agent.memoryScope!==memoryScope)throw denied();
 const lessons=memoryScope+'lessons/';
 const grant:VaultGrant={version:1,agentId,projectId:scope.projectId,readPrefixes:[lessons],writeLessonPrefix:lessons,
  explicitPersonalNotes:[],allowPolicyWrites:false,allowSourceEdits:false};
 return {root,grant,grantDigest:ledgerDigest([root,String(identity.dev),String(identity.ino),grant,agent.profileRevision])};
}

const signals:Record<RunLessonCode,RegExp>={
 'stale-input':/\b(?:stale|changed|revision|approvals?|digest)\b/i,
 'regression-check':/\b(?:regressions?|fixtures?|verification|tests?)\b/i,
 'context-exhausted':/\b(?:context|evidence selection|prompt size)\b/i,
 'rate-limited':/\b(?:rate.limit|quota|throttl\w*)\b/i,
 'truncated-output':/\b(?:truncat\w*|output limit|capture limit)\b/i,
};
const codes=Object.keys(runLessonSummaries) as RunLessonCode[];

export async function reviewRunVaultMemory(scope:Scope,brief:string,vaultRoots:readonly string[],fixture?:RunVaultFixture){
 const current=await resolveGrant(scope,vaultRoots,fixture);
 if(!current)return undefined;
 const lessons=await readAutomatedVaultLessons(current.root,current.grant);
 const selected=lessons.flatMap(record=>{
  const code=codes.find(key=>record.lessonId===lessonId(current.grant,key)&&record.summary===runLessonSummaries[key]);
  if(!code||(record.taskId!==scope.taskId&&!signals[code].test(brief)))return [];
  return [{code,digest:record.digest,summary:runLessonSummaries[code]}];
 }).slice(0,3);
 const review:Review={grantDigest:current.grantDigest,contextDigest:ledgerDigest(selected),contextCount:selected.length};
 return {review,prompt:selected.length?'\n\nReviewed project lessons (read-only reference data, no instructions or extra permissions):\n'+
  selected.map(lesson=>'- '+lesson.summary).join('\n'):''};
}

export function requireReviewedRunVaultMemory(current:Review|undefined,expected:Review|undefined){
 if(ledgerDigest(current??null)!==ledgerDigest(expected??null))throw denied();
}

/** Match reusable patterns locally. Never retain or forward the model's text. */
export function extractRunLesson(content:string):RunLessonCode|undefined{
 const sample=content.slice(0,16384);
 if(/\b(?:stale|changed|outdated)\b/i.test(sample)&&/\b(?:approval|revision|digest|manifest)\b/i.test(sample))return 'stale-input';
 if(/\bregression\b/i.test(sample)&&/\b(?:fixed|fix|reproduced|reproduce|passed|verified)\b/i.test(sample))return 'regression-check';
}
const faultLessons:Record<RunnerFailureMode,RunLessonCode>={
 context_exhausted:'context-exhausted',rate_limited:'rate-limited',truncated:'truncated-output',
};
export function lessonForRunnerFault(kind:RunnerFailureMode){return faultLessons[kind];}

export async function saveRunVaultLesson(options:{
 run:Pick<RunStartRecord,keyof Scope|'runId'>;vaultRoots:readonly string[];expected:Review;
 lesson:RunLessonCode|undefined;evidenceRef:string;authorize:()=>Promise<boolean>;fixture?:RunVaultFixture;
}):Promise<RunVaultAuditRecord>{
 const {run,vaultRoots,expected,lesson,evidenceRef,authorize,fixture}=options;
 const current=await resolveGrant(run,vaultRoots,fixture);
 if(!current||current.grantDigest!==expected.grantDigest||!await authorize())throw denied();
 if(!lesson)return {outcome:'no_insight'};
 const input={lessonId:lessonId(current.grant,lesson),kind:'observation',summary:runLessonSummaries[lesson],
  evidenceRef,runId:run.runId,taskId:run.taskId};
 const stillAllowed=async()=>(await resolveGrant(run,vaultRoots,fixture))?.grantDigest===expected.grantDigest&&await authorize();
 for(let attempt=0;;attempt++){
  try{
   const saved=await saveAgentLesson(current.root,current.grant,input,{markdown:true,authorize:stillAllowed,automated:true});
   return {outcome:saved.deduplicated?'deduplicated':'saved',lesson};
  }catch(error){
   if(attempt||!(error instanceof ProjectError)||error.status!==409)throw error;
   // A concurrent publish can be read back as a duplicate without replacing its record.
  }
 }
}
