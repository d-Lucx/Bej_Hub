import {DatabaseSync} from 'node:sqlite';
import {lstat,mkdir,open,realpath,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {isAbsolute,join,parse,relative,resolve,sep} from 'node:path';
import {z} from 'zod';
import {ArtifactManifest,RunStart,type RunStartRecord} from './runtime-protocol.ts';
import {runnerSettlementKinds} from '../lib/hogwarts/runner-failure.ts';

const hash=z.string().regex(/^[a-f0-9]{64}$/),key=z.string().regex(/^[A-Za-z0-9_-]{12,128}$/);
const reference=(kind:string)=>z.string().regex(new RegExp(`^${kind}:[a-f0-9]{64}$`));
const sha=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
const maxBytes=2097152;
const failure=()=>Error('Execution artifact store refused: authority, scope, integrity or recovery evidence is unavailable.');
const folded=(s:string)=>process.platform==='win32'?s.toLowerCase():s;
const sessionFacts=z.object({processId:z.number().int().positive(),threadId:z.string().min(1).max(200),turnId:z.string().min(1).max(200).nullable(),executableDigest:hash,configurationDigest:hash}).strict();
const terminationFacts=z.object({sessionRef:reference('evidence'),confirmed:z.literal(true),activeProcesses:z.literal(0),reason:z.enum(['exit','cancel','timeout','controller-disconnected']),exitCode:z.number().int().min(-1).max(4294967295)}).strict();
const faultOutput=z.object({kind:z.enum(runnerSettlementKinds),partialText:z.string().max(262144),events:z.array(z.enum(['turn/started','turn/completed','error','thread/tokenUsage/updated','item/agentMessage/delta'])).max(256),captureLimited:z.boolean(),
 pty:z.object({bytes:z.number().int().min(0).max(65536),sha256:hash,truncated:z.boolean()}).strict().optional()}).strict();
const faultFacts=faultOutput.extend({sessionRef:reference('evidence'),terminationRef:reference('evidence')}).strict();
const maxCheckOutput=262144;
const checkEvidence=z.object({
 version:z.literal(1),checkId:z.enum(['attention-focused-tests','hogwarts-vault-memory']),candidateRef:reference('change-workspace'),
 registrationRef:reference('check-registration'),completion:terminationFacts.omit({sessionRef:true}),
 outcome:z.enum(['passed','failed','output_limit','timeout','interrupted']),limitExceeded:z.boolean(),
 outputBytes:z.number().int().min(0).max(maxCheckOutput),stdoutDigest:hash,stderrDigest:hash
}).strict().refine(value=>{
 const {completion,limitExceeded}=value;
 const outcome=limitExceeded?'output_limit':completion.reason==='timeout'?'timeout':
  completion.reason!=='exit'?'interrupted':completion.exitCode===0?'passed':'failed';
 return value.outcome===outcome;
});
const savedCheck=z.object({
 // Keep the runner's property order for the existing digest.
 evidence:z.custom<z.infer<typeof checkEvidence>>(value=>checkEvidence.safeParse(value).success),
 evidenceDigest:hash,stdoutBase64:z.string().max(349528),stderrBase64:z.string().max(349528)
}).strict();
const changeSet=z.object({
 version:z.literal(1),sessionRef:reference('evidence'),terminationRef:reference('evidence'),
 summary:z.string().min(1).max(maxBytes).refine(value=>!!value.trim()),
 patchRefs:z.array(reference('patch')).min(1).max(64).refine(refs=>new Set(refs).size===refs.length),
 check:savedCheck
}).strict();
export type DevelopmentChangeSetInput={
 summary:string;sessionRef:string;terminationRef:string;patchRefs:readonly string[];
 check:{evidence:unknown;evidenceDigest:string;stdout:Buffer;stderr:Buffer};
};
export const QaDevelopmentSource=z.object({runId:key,manifestRef:reference('manifest'),changeDigest:hash,
 candidateRef:reference('change-workspace'),registrationRef:reference('check-registration')}).strict();
export const QaFindings=z.object({summary:z.string().trim().min(1).max(8192),
 defects:z.array(z.string().trim().min(1).max(2048)).max(16),untested:z.array(z.string().trim().min(1).max(1024)).max(16)}).strict();
const qaReport=z.object({version:z.literal(1),development:QaDevelopmentSource,sessionRef:reference('evidence'),
 terminationRef:reference('evidence'),assessment:QaFindings,check:savedCheck,checkEvidenceRef:reference('evidence').optional(),
 verdict:z.enum(['passed','changes_requested'])}).strict();
type QaReportInput={development:z.infer<typeof QaDevelopmentSource>;sessionRef:string;terminationRef:string;
 assessment:z.infer<typeof QaFindings>;checkEvidenceRef:string};
const qaCheckFacts=z.object({sessionRef:reference('evidence'),development:QaDevelopmentSource,check:savedCheck}).strict();
const qaCheckIndex=z.object({version:z.literal(1),runDigest:hash,sessionRef:reference('evidence'),reference:reference('evidence')}).strict();
type QaCheckInput=Pick<QaReportInput,'development'|'sessionRef'>&{check:DevelopmentChangeSetInput['check']};
function checkDraft({evidence,evidenceDigest,stdout,stderr}:DevelopmentChangeSetInput['check']){
 if(!Buffer.isBuffer(stdout)||!Buffer.isBuffer(stderr)||stdout.length+stderr.length>maxCheckOutput)throw failure();
 return {evidence:structuredClone(evidence),evidenceDigest,stdoutBase64:stdout.toString('base64'),stderrBase64:stderr.toString('base64')};
}
function qaVerdict(assessment:z.infer<typeof QaFindings>,check:z.infer<typeof checkEvidence>){
 return check.outcome==='passed'&&!assessment.defects.length&&!assessment.untested.length?'passed' as const:'changes_requested' as const;
}
const deniedCode=z.enum(['scope_denied','expired_grant','stale_digest','unavailable','output_limit']);
const readFacts=z.object({sessionRef:reference('evidence'),requestId:key,fileId:hash,digest:hash,content: z.instanceof(Buffer).nullable(),code:deniedCode.optional()}).strict();
const bindingShape={version:z.literal(1),runDigest:hash,runId:key,projectId:z.string().regex(/^[a-f0-9]{24}$/),taskId:z.string().regex(/^[a-f0-9]{24}$/),inputManifestRef:reference('manifest'),taskRevision:hash};
const evidence=z.discriminatedUnion('kind',[
 z.object({...bindingShape,kind:z.literal('session'),facts:sessionFacts}).strict(),
 z.object({...bindingShape,kind:z.literal('termination'),facts:terminationFacts}).strict(),
 z.object({...bindingShape,kind:z.literal('runner_fault'),facts:faultFacts}).strict(),
 z.object({...bindingShape,kind:z.literal('qa_check'),facts:qaCheckFacts}).strict(),
 z.object({...bindingShape,kind:z.literal('tool'),facts:z.object({sessionRef:reference('evidence'),requestId:key,fileId:hash,digest:hash,outcome:z.enum(['succeeded','denied']),contentRef:reference('artifact').nullable(),code:deniedCode.nullable()}).strict()}).strict(),
]);

async function directory(path:string,create=false){
 if(!isAbsolute(path))throw failure();const absolute=resolve(path),root=parse(absolute).root;let cursor=root;
 for(const part of ['',...relative(root,absolute).split(sep).filter(Boolean)]){
  if(part)cursor=join(cursor,part);let s;
  try{s=await lstat(cursor,{bigint:true});}catch(error){if(!create||(error as NodeJS.ErrnoException).code!=='ENOENT')throw error;await mkdir(cursor,{mode:0o700});s=await lstat(cursor,{bigint:true});}
  if(s.isSymbolicLink()||!s.isDirectory())throw failure();
 }
 if(folded(await realpath(absolute))!==folded(absolute))throw failure();return absolute;
}
const json=(v:unknown)=>Buffer.from(JSON.stringify(v));
/** Private controller store. The authority callback must validate the current run/grant;
 * neither a reference nor valid JSON authenticates its caller or proves native evidence. */
export function createExecutionArtifactStore(options:{run:RunStartRecord;authorize:()=>Promise<boolean>;authorizeSettlement?:()=>Promise<boolean>;directory?:string}){
 const run=RunStart.parse(structuredClone(options.run)),root=resolve(options.directory??join(process.cwd(),'data','hogwarts-execution','artifacts'));
 const binding={version:1 as const,runDigest:sha(JSON.stringify(run)),runId:run.runId,projectId:run.projectId,taskId:run.taskId,inputManifestRef:run.inputManifestRef,taskRevision:run.taskRevision};
 const matches=(value:typeof binding)=>{for(const name of Object.keys(binding) as (keyof typeof binding)[])if(value[name]!==binding[name])throw failure();};
 async function guarded<T>(write:boolean,operation:(db:DatabaseSync)=>T,authorize=options.authorize):Promise<T>{
  const authorized=async()=>{if(await authorize()!==true)throw failure();};
  let db:DatabaseSync|undefined;
  try{
   await authorized();await directory(root,write);const path=join(root,'artifacts.sqlite'),names=await readdir(root);let fresh=false;
   const validate=async()=>{await directory(root);for(const name of await readdir(root)){
    if(!['artifacts.sqlite','artifacts.sqlite-wal','artifacts.sqlite-shm','artifacts.sqlite-journal'].includes(name))throw failure();
    const stat=await lstat(join(root,name),{bigint:true});if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1n||stat.ino===0n||stat.size>134217728n)throw failure();
   }};
   await validate();if(!names.includes('artifacts.sqlite')){if(!write||names.length)throw failure();const file=await open(path,'wx',0o600);await file.close();fresh=true;}
   const rootIdentity=await lstat(root,{bigint:true}),dbIdentity=await lstat(path,{bigint:true});
   db=new DatabaseSync(path,{readOnly:!write});db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=0;');
   if(write)db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
   if((db.prepare('PRAGMA journal_mode').get() as {journal_mode:string}).journal_mode!=='wal'||(write&&(db.prepare('PRAGMA synchronous').get() as {synchronous:number}).synchronous!==2))throw failure();
   if(fresh)db.exec(`BEGIN IMMEDIATE; CREATE TABLE objects(reference TEXT PRIMARY KEY,payload BLOB NOT NULL,digest TEXT NOT NULL); CREATE TABLE publications(reference TEXT PRIMARY KEY,kind TEXT NOT NULL,payload BLOB NOT NULL,digest TEXT NOT NULL); CREATE TABLE receipts(key TEXT PRIMARY KEY,payload BLOB NOT NULL,digest TEXT NOT NULL); PRAGMA user_version=1; COMMIT;`);
   if((db.prepare('PRAGMA user_version').get() as {user_version:number}).user_version!==1)throw failure();
   for(const table of ['objects','publications','receipts'])db.prepare(`SELECT COUNT(*) FROM ${table}`).get();
   db.exec(write?'BEGIN IMMEDIATE':'BEGIN');let result:T;
   try{result=operation(db);db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');throw error;}
   db.close();db=undefined;await validate();const finalRoot=await lstat(root,{bigint:true}),finalDb=await lstat(path,{bigint:true});
   if(rootIdentity.dev!==finalRoot.dev||rootIdentity.ino!==finalRoot.ino||dbIdentity.dev!==finalDb.dev||dbIdentity.ino!==finalDb.ino)throw failure();
   await authorized();return result;
  }catch{throw failure();}finally{db?.close();}
 }
 const row=(db:DatabaseSync,table:'objects'|'publications'|'receipts',id:string)=>{
  const value=db.prepare(`SELECT payload,digest FROM ${table} WHERE ${table==='receipts'?'key':'reference'}=?`).get(id) as {payload:Uint8Array;digest:string}|undefined;
  if(!value)return undefined;const bytes=Buffer.from(value.payload);if(bytes.length>maxBytes||sha(bytes)!==value.digest)throw failure();return bytes;
 };
 const load=(db:DatabaseSync,ref:string)=>{if(!/^(artifact|manifest|evidence|tool):[a-f0-9]{64}$/.test(ref))throw failure();const bytes=row(db,'objects',ref);if(!bytes||sha(bytes)!==ref.split(':')[1])throw failure();return bytes;};
 const put=(db:DatabaseSync,ref:string,bytes:Buffer)=>{
  if(bytes.length>maxBytes||sha(bytes)!==ref.split(':')[1])throw failure();const previous=row(db,'objects',ref);if(previous){if(!previous.equals(bytes))throw failure();return;}
  const totals=db.prepare('SELECT COUNT(*) AS n,COALESCE(SUM(length(payload)),0) AS bytes FROM objects').get() as {n:number;bytes:number};if(totals.n>=4096||totals.bytes+bytes.length>67108864)throw failure();db.prepare('INSERT INTO objects VALUES(?,?,?)').run(ref,bytes,sha(bytes));
 };
 const committed=(db:DatabaseSync,ref:string,bytes:Buffer)=>{const previous=row(db,'publications',ref);if(!previous)return false;if(!previous.equals(bytes)||!load(db,ref).equals(bytes))throw failure();return true;};
 const commit=(db:DatabaseSync,ref:string,kind:string,bytes:Buffer)=>{put(db,ref,bytes);if(!committed(db,ref,bytes))db.prepare('INSERT INTO publications VALUES(?,?,?,?)').run(ref,kind,bytes,sha(bytes));};
 const loadEvidence=(db:DatabaseSync,ref:string)=>{reference('evidence').parse(ref);const bytes=load(db,ref),value=evidence.parse(JSON.parse(bytes.toString('utf8')));matches(value);if(!committed(db,ref,bytes))throw failure();return value;};
 const session=(db:DatabaseSync,ref:string)=>{if(loadEvidence(db,ref).kind!=='session')throw failure();};
 const putEvidence=(db:DatabaseSync,value:z.infer<typeof evidence>)=>{const bytes=json(evidence.parse(value)),ref='evidence:'+sha(bytes);if(row(db,'publications',ref)){loadEvidence(db,ref);return ref;}commit(db,ref,value.kind,bytes);return ref;};
 const artifactId=(prefix:string,digest:string)=>prefix+'-'+sha(json([binding.runDigest,digest])).slice(0,48);
 const readArtifact=(db:DatabaseSync,ref:string,kind:'research_brief'|'change_set'|'qa_report',prefix:string)=>{
  reference('manifest').parse(ref);const bytes=load(db,ref),manifest=ArtifactManifest.parse(JSON.parse(bytes.toString('utf8')));
  if(!committed(db,ref,bytes)||manifest.artifactId!==artifactId(prefix,manifest.digest)||manifest.producerRunId!==run.runId||manifest.projectId!==run.projectId||manifest.taskId!==run.taskId||manifest.parentTaskId!==run.parentTaskId||manifest.inputManifestDigest!==run.inputManifestRef.slice(9)||manifest.taskRevision!==run.taskRevision||manifest.kind!==kind||manifest.contentRef!=='artifact:'+manifest.digest)throw failure();
  const content=load(db,manifest.contentRef);if(content.length!==manifest.bytes||content.length>run.maxOutputBytes)throw failure();return {manifest,content};
 };
 const research=(db:DatabaseSync,ref:string)=>readArtifact(db,ref,'research_brief','research');
 const verifyCheck=(check:z.infer<typeof savedCheck>)=>{
  const stdout=Buffer.from(check.stdoutBase64,'base64'),stderr=Buffer.from(check.stderrBase64,'base64');
  if(sha(json(check.evidence))!==check.evidenceDigest||stdout.toString('base64')!==check.stdoutBase64||stderr.toString('base64')!==check.stderrBase64||
   sha(stdout)!==check.evidence.stdoutDigest||sha(stderr)!==check.evidence.stderrDigest||
   stdout.length+stderr.length!==check.evidence.outputBytes)throw failure();
 };
 const verifyChange=(db:DatabaseSync,value:unknown)=>{
  if(run.role!=='development'||!run.policy.tools.includes('edit_files')||!run.policy.tools.includes('run_tests'))throw failure();
  const checked=changeSet.parse(value),{check}=checked;
  const ended=loadEvidence(db,checked.terminationRef);
  if(ended.kind!=='termination'||ended.facts.sessionRef!==checked.sessionRef)throw failure();
  session(db,checked.sessionRef);
  verifyCheck(check);
  return checked;
 };
 const readChange=(db:DatabaseSync,ref:string)=>{
  const {manifest,content}=readArtifact(db,ref,'change_set','development');
  if(manifest.mediaType!=='application/json')throw failure();
  return {manifest,changeSet:verifyChange(db,JSON.parse(content.toString('utf8')))};
 };
 const verifyQaCheck=(db:DatabaseSync,{development,sessionRef,check}:z.infer<typeof qaCheckFacts>)=>{
  if(run.role!=='qa'||run.policy.tools.length!==2||!run.policy.tools.includes('read_files')||!run.policy.tools.includes('run_tests'))throw failure();
  const bytes=load(db,development.manifestRef),manifest=ArtifactManifest.parse(JSON.parse(bytes.toString('utf8')));
  if(!committed(db,development.manifestRef,bytes)||manifest.kind!=='change_set'||manifest.producerRunId!==development.runId||
   manifest.projectId!==run.projectId||manifest.producerRunId===run.runId||manifest.digest!==development.changeDigest||
   manifest.contentRef!=='artifact:'+manifest.digest)throw failure();
  const source=changeSet.parse(JSON.parse(load(db,manifest.contentRef).toString('utf8')));
  if(source.sessionRef===sessionRef||source.check.evidence.candidateRef!==development.candidateRef||
   source.check.evidence.registrationRef!==development.registrationRef||check.evidence.candidateRef!==development.candidateRef||
   check.evidence.registrationRef!==development.registrationRef)throw failure();
  session(db,sessionRef);
  verifyCheck(source.check);
  verifyCheck(check);
 };
 const readQaCheck=(db:DatabaseSync,ref:string)=>{
  const receipt=loadEvidence(db,ref);
  if(receipt.kind!=='qa_check')throw failure();
  verifyQaCheck(db,receipt.facts);
  return receipt.facts;
 };
 const qaCheckKey=(sessionRef:string)=>sha(json([binding.runDigest,'qa-check',sessionRef]));
 const lookupQaCheck=(db:DatabaseSync,sessionRef:string)=>{
  session(db,sessionRef);
  const bytes=row(db,'receipts',qaCheckKey(sessionRef));
  if(!bytes)return null;
  const indexed=qaCheckIndex.parse(JSON.parse(bytes.toString('utf8')));
  if(indexed.runDigest!==binding.runDigest||indexed.sessionRef!==sessionRef)throw failure();
  const facts=readQaCheck(db,indexed.reference);
  if(facts.sessionRef!==sessionRef)throw failure();
  return {reference:indexed.reference,facts};
 };
 const verifyQa=(db:DatabaseSync,data:unknown)=>{
  const report=qaReport.parse(data),{development,sessionRef,check}=report;
  if(report.verdict!==qaVerdict(report.assessment,check.evidence))throw failure();
  const ended=loadEvidence(db,report.terminationRef);
  if(ended.kind!=='termination'||ended.facts.sessionRef!==sessionRef)throw failure();
  const facts={sessionRef,development,check};
  if(report.checkEvidenceRef){
   if(!json(readQaCheck(db,report.checkEvidenceRef)).equals(json(facts)))throw failure();
  }else verifyQaCheck(db,facts);
  return report;
 };
 return {
  publishSession(facts:z.input<typeof sessionFacts>){return guarded(true,db=>putEvidence(db,{...binding,kind:'session',facts:sessionFacts.parse(facts)}));},
  publishTermination(facts:z.input<typeof terminationFacts>){return guarded(true,db=>{const checked=terminationFacts.parse(facts);session(db,checked.sessionRef);return putEvidence(db,{...binding,kind:'termination',facts:checked});});},
  publishRunnerFault(termination:z.input<typeof terminationFacts>,output:z.input<typeof faultOutput>){return guarded(true,db=>{
   const ended=terminationFacts.parse(termination);session(db,ended.sessionRef);
   const terminationEvidenceRef=putEvidence(db,{...binding,kind:'termination',facts:ended});
   const facts=faultFacts.parse({...output,sessionRef:ended.sessionRef,terminationRef:terminationEvidenceRef});
   if(Buffer.byteLength(facts.partialText)>Math.min(run.maxOutputBytes,262144))throw failure();
   return {terminationEvidenceRef,evidenceRef:putEvidence(db,{...binding,kind:'runner_fault',facts})};
  },options.authorizeSettlement??options.authorize);},
  readRunnerFault(ref:string,sessionRef:string){return guarded(false,db=>{
   const value=loadEvidence(db,ref);
   if(value.kind!=='runner_fault'||value.facts.sessionRef!==sessionRef)throw failure();
   const ended=loadEvidence(db,value.facts.terminationRef);
   if(ended.kind!=='termination'||ended.facts.sessionRef!==sessionRef)throw failure();
   session(db,sessionRef);return value.facts;
  });},
  readTermination(ref:string,sessionRef:string){return guarded(false,db=>{
   const ended=loadEvidence(db,ref),started=loadEvidence(db,sessionRef);
   if(ended.kind!=='termination'||ended.facts.sessionRef!==sessionRef||started.kind!=='session')throw failure();
   return {termination:ended.facts,session:started.facts};
  });},
  publishReadResult(facts:z.input<typeof readFacts>){return guarded(true,db=>{
   const checked=readFacts.parse(facts);session(db,checked.sessionRef);if(checked.content!==null&&(checked.code!==undefined||sha(checked.content)!==checked.digest))throw failure();
   const contentRef=checked.content===null?null:'artifact:'+sha(checked.content),value={...binding,kind:'tool' as const,facts:{sessionRef:checked.sessionRef,requestId:checked.requestId,fileId:checked.fileId,digest:checked.digest,outcome:checked.content===null?'denied' as const:'succeeded' as const,contentRef,code:checked.content===null?checked.code??'unavailable':null}};
   const evidenceBytes=json(value),evidenceRef='evidence:'+sha(evidenceBytes),result={...binding,operation:'read_file' as const,requestId:checked.requestId,evidenceRef,outcome:value.facts.outcome,contentRef},resultBytes=json(result),ref='tool:'+sha(resultBytes);
   const receiptBytes=json({version:1,runDigest:binding.runDigest,requestId:checked.requestId,requestDigest:sha(evidenceBytes),reference:ref,evidenceRef}),receiptKey=sha(json([binding.runDigest,checked.requestId])),previous=row(db,'receipts',receiptKey);
   if(previous){if(!previous.equals(receiptBytes)||!load(db,ref).equals(resultBytes)||!committed(db,ref,resultBytes)||!json(loadEvidence(db,evidenceRef)).equals(evidenceBytes))throw failure();if(contentRef&&!load(db,contentRef).equals(checked.content!))throw failure();return {reference:ref,evidenceRef};}
   if(row(db,'publications',ref)||row(db,'publications',evidenceRef))throw failure();
   if(contentRef)put(db,contentRef,checked.content!);putEvidence(db,value);commit(db,ref,'read_file',resultBytes);db.prepare('INSERT INTO receipts VALUES(?,?,?)').run(receiptKey,receiptBytes,sha(receiptBytes));return {reference:ref,evidenceRef};
  });},
  publishResearch(content:string){return guarded(true,db=>{
   if(run.role!=='research'||typeof content!=='string'||!content.trim()||Buffer.byteLength(content)>Math.min(maxBytes,run.maxOutputBytes))throw failure();const bytes=Buffer.from(content),digest=sha(bytes);
   const manifest=ArtifactManifest.parse({version:1,artifactId:'research-'+sha(json([binding.runDigest,digest])).slice(0,48),projectId:run.projectId,taskId:run.taskId,parentTaskId:run.parentTaskId,producerRunId:run.runId,kind:'research_brief',inputManifestDigest:run.inputManifestRef.slice(9),taskRevision:run.taskRevision,contentRef:'artifact:'+digest,digest,bytes:bytes.length,mediaType:'text/markdown',state:'proposed'}),manifestBytes=json(manifest),ref='manifest:'+sha(manifestBytes);
   if(row(db,'publications',ref)){research(db,ref);return {reference:ref,manifest};}put(db,manifest.contentRef,bytes);commit(db,ref,'research',manifestBytes);return {reference:ref,manifest};
  });},
  readResearch(ref:string){return guarded(false,db=>research(db,ref));},
  publishChangeSet(input:DevelopmentChangeSetInput){
   const {stdout,stderr,evidence,evidenceDigest}=input.check;
   const {summary,sessionRef,terminationRef,patchRefs}=input;
   if(!Buffer.isBuffer(stdout)||!Buffer.isBuffer(stderr)||stdout.length+stderr.length>maxCheckOutput)return Promise.reject(failure());
   const draft={version:1,summary,sessionRef,terminationRef,patchRefs:[...patchRefs],check:{
    evidence:structuredClone(evidence),evidenceDigest,stdoutBase64:stdout.toString('base64'),stderrBase64:stderr.toString('base64')
   }};
   return guarded(true,db=>{
    const bytes=json(verifyChange(db,draft));
    if(bytes.length>run.maxOutputBytes)throw failure();
    const digest=sha(bytes);
    const manifest=ArtifactManifest.parse({version:1,artifactId:artifactId('development',digest),projectId:run.projectId,taskId:run.taskId,
     parentTaskId:run.parentTaskId,producerRunId:run.runId,kind:'change_set',inputManifestDigest:binding.inputManifestRef.slice(9),
     taskRevision:run.taskRevision,contentRef:'artifact:'+digest,digest,bytes:bytes.length,mediaType:'application/json',state:'proposed'});
    const manifestBytes=json(manifest),ref='manifest:'+sha(manifestBytes);
    if(row(db,'publications',ref)){readChange(db,ref);return {reference:ref,manifest};}
    put(db,manifest.contentRef,bytes);commit(db,ref,'development',manifestBytes);
    return {reference:ref,manifest};
   });
  },
  readChangeSet(ref:string){return guarded(false,db=>readChange(db,ref));},
  hasPublishedChangeSet(){return guarded(false,db=>{
   if(run.role!=='development')throw failure();
   const rows=db.prepare("SELECT reference FROM publications WHERE kind='development' AND json_extract(CAST(payload AS TEXT),'$.producerRunId')=?").all(run.runId) as {reference:string}[];
   for(const {reference} of rows)readChange(db,reference);
   return rows.length>0;
  });},
  async publishQaCheck(input:QaCheckInput){
   const facts=qaCheckFacts.parse({sessionRef:input.sessionRef,development:structuredClone(input.development),check:checkDraft(input.check)});
   return guarded(true,db=>{
    verifyQaCheck(db,facts);
    const index=lookupQaCheck(db,facts.sessionRef);
    if(index){
     if(!json(index.facts).equals(json(facts)))throw failure();
     return index.reference;
    }
    const reference=putEvidence(db,{...binding,kind:'qa_check',facts});
    const receipt=json({version:1,runDigest:binding.runDigest,sessionRef:facts.sessionRef,reference});
    db.prepare('INSERT INTO receipts VALUES(?,?,?)').run(qaCheckKey(facts.sessionRef),receipt,sha(receipt));
    return reference;
   });
  },
  readQaCheck(ref:string){return guarded(false,db=>readQaCheck(db,ref));},
  findQaCheck(sessionRef:string){return guarded(false,db=>lookupQaCheck(db,sessionRef));},
  async publishQaReport(input:QaReportInput){
   const report=structuredClone(input);
   return guarded(true,db=>{
    const {check}=readQaCheck(db,report.checkEvidenceRef);
    const draft={...report,version:1,check,verdict:qaVerdict(report.assessment,check.evidence)};
    const bytes=json(verifyQa(db,draft));
    if(bytes.length>run.maxOutputBytes)throw failure();
    const digest=sha(bytes);
    const manifest=ArtifactManifest.parse({version:1,artifactId:artifactId('qa',digest),projectId:run.projectId,taskId:run.taskId,
     parentTaskId:run.parentTaskId,producerRunId:run.runId,kind:'qa_report',inputManifestDigest:binding.inputManifestRef.slice(9),
     taskRevision:run.taskRevision,contentRef:'artifact:'+digest,digest,bytes:bytes.length,mediaType:'application/json',state:'proposed'});
    const manifestBytes=json(manifest),reference='manifest:'+sha(manifestBytes);
    put(db,manifest.contentRef,bytes);commit(db,reference,'qa',manifestBytes);
    return {reference,manifest};
   });
  },
  readQaReport(ref:string){return guarded(false,db=>{
   const {manifest,content}=readArtifact(db,ref,'qa_report','qa');
   if(manifest.mediaType!=='application/json')throw failure();
   return {manifest,report:verifyQa(db,JSON.parse(content.toString('utf8')))};
  });}
 };
}
