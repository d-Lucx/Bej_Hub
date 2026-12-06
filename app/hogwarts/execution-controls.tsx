'use client';
import React,{ useEffect,useRef,useState,type FormEvent } from 'react';
import { ExecutionPolicyInput,executionReadiness,budgetLimitEnabled } from '../../src/hogwarts/execution-policy';
import type {ExecutionPolicy} from '../../src/hogwarts/execution-policy';
import {ExecutionInputManifestSchema,type ExecutionInputManifest} from '../../src/hogwarts/execution-input-contracts';
import type { ProjectPayload,ProjectTask } from '../../src/hogwarts/project-contracts';

export default function ExecutionControls({task,projectId,boardRevision,preview,save}:{task:ProjectTask;projectId:string;boardRevision:number;preview:boolean;save:(payload:ProjectPayload)=>Promise<boolean>}){
 const [clock,setClock]=useState<Date|null>(null);const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);const [inputs,setInputs]=useState<{manifest:ExecutionInputManifest;policy:ExecutionPolicy}|null>(null);
 const epoch=useRef(0),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;epoch.current++;};},[]);
 useEffect(()=>{epoch.current++;setInputs(null);setError('');},[boardRevision,projectId,task.id]);
 useEffect(()=>{setClock(new Date());const timer=setInterval(()=>setClock(new Date()),30000);return()=>clearInterval(timer);},[]);
 const approval=task.executionApproval;
 const readiness=executionReadiness(task,undefined,clock?new Date():new Date(0));
 const policy=approval?.policy;
 const timeSummary=(value:ExecutionPolicy)=>budgetLimitEnabled(value.budgetControl,'time')?`${value.maxMinutes} minutes`:'Time limit unset';
 const budgetSummary=(value:ExecutionPolicy)=>value.budgetControl?.mode==='observational'?`${budgetLimitEnabled(value.budgetControl,'tokens')?value.tokenBudget.toLocaleString():'Unset'} token warning · ${budgetLimitEnabled(value.budgetControl,'cost')?value.maxCostUsd:'Unset'} cost warning · hard stopping ${value.budgetControl.hardStop?'on':'off'} (reported usage)`:`${value.tokenBudget.toLocaleString()} tokens · ${value.maxCostUsd} maximum model cost (recorded strict policy)`;
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const form=event.currentTarget;const values=new FormData(form);
  if(busy)return;
  const parsed=ExecutionPolicyInput.safeParse({model:String(values.get('model')??''),allowedPaths:String(values.get('paths')??'').split(/\r?\n/).filter(Boolean),tools:values.getAll('tools'),maxMinutes:Number(values.get('minutes')),tokenBudget:Number(values.get('tokens')),maxCostUsd:Number(values.get('cost')),budgetControl:{mode:'observational',hardStop:values.get('hardStop')==='on',limits:{time:values.get('enableTime')==='on',tokens:values.get('enableTokens')==='on',cost:values.get('enableCost')==='on'}}});
  if(!parsed.success){setError(parsed.error.issues.map(i=>`${String(i.path[0])}: ${i.message}`).join(' '));return;}
  setError('');setInputs(null);
  if(preview){await save({action:'approve_execution',projectId,taskId:task.id,policy:parsed.data});return;}
  const generation=++epoch.current;setBusy(true);
  try{
   const response=await fetch('/api/hogwarts/projects',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},body:JSON.stringify({action:'preview_execution',projectId,taskId:task.id,policy:parsed.data,expectedRevision:boardRevision}),signal:AbortSignal.timeout(8000)});
   const body=await response.json();if(!response.ok)throw Error(body.error||'Input preview is unavailable.');
   const manifest=ExecutionInputManifestSchema.parse(body.preview);
   if(alive.current&&epoch.current===generation)setInputs({manifest,policy:parsed.data});
  }catch{if(alive.current&&epoch.current===generation)setError('Input preview refused or unavailable. Refresh the board and check the configured project files and vault. Imported source briefs need selected-context support.');}
  finally{if(alive.current)setBusy(false);}
 }
 return <details className="hw-project-create hw-execution-controls"><summary>Execution scope &amp; approval{approval?` · ${approval.state}`:''}</summary>
  <p className="hw-fine">{preview?'Synthetic policy record only; project files are not read.':'Preview current project files, then approve that exact input snapshot.'} Approving saves a record; no agent starts. Live execution remains unavailable.</p>
  {approval&&<div className="hw-execution-policy"><p><strong>{approval.state==='approved'?'Recorded approval':approval.state==='revoked'?'Revoked approval':'Invalidated approval'}</strong> · {approval.policy.model}</p><p>{timeSummary(approval.policy)} · {budgetSummary(approval.policy)}</p><p>Files: {approval.policy.allowedPaths.join(', ')}</p><p>Tools: {approval.policy.tools.join(', ')}</p><p>Expires: {clock?new Date(approval.expiresAt).toLocaleString():approval.expiresAt}</p>{approval.state==='approved'&&<button className="hw-secondary" type="button" onClick={()=>void save({action:'revoke_execution',projectId,taskId:task.id})}>{preview?'Preview revocation':'Revoke execution approval'}</button>}</div>}
  <form onSubmit={submit} onChange={()=>{epoch.current++;setInputs(null);setError('');}}>
   <label>Codex model allocation<input name="model" required maxLength={100} defaultValue={policy?.model??''} placeholder="Enter the model you authorize"/></label>
   <label>Allowed project files · one relative path per line<textarea name="paths" rows={3} required maxLength={12000} defaultValue={policy?.allowedPaths.join('\n')??''} placeholder={'src/example.ts\ntests/example.test.ts'}/></label>
   <fieldset className="hw-policy-tools"><legend>Allowed tools</legend>{[['read_files','Read selected files'],['edit_files','Edit selected files'],['run_tests','Run local checks']].map(([value,label])=><label key={value}><input name="tools" type="checkbox" value={value} defaultChecked={policy?policy.tools.includes(value as 'read_files'|'edit_files'|'run_tests'):value==='read_files'}/>{label}</label>)}</fieldset>
   <fieldset className="hw-policy-tools"><legend>Optional limits · unset by default</legend><label><input name="enableTime" type="checkbox" defaultChecked={policy?budgetLimitEnabled(policy.budgetControl,'time'):false}/>Enforce a task time limit</label><label><input name="enableTokens" type="checkbox" defaultChecked={policy?budgetLimitEnabled(policy.budgetControl,'tokens'):false}/>Enable a reported-token warning</label><label><input name="enableCost" type="checkbox" defaultChecked={policy?budgetLimitEnabled(policy.budgetControl,'cost'):false}/>Enable a reported-cost warning</label></fieldset><p className="hw-fine">Values below apply only when their limit is enabled. Turning a limit on or off requires a fresh exact-input approval.</p><div className="hw-policy-limits"><label>Optional time limit · minutes<input name="minutes" type="number" min={1} max={30} step={1} required defaultValue={policy?.maxMinutes??30}/></label><label>Token warning threshold<input name="tokens" type="number" min={1} max={100000} step={1} required defaultValue={policy?.tokenBudget??100000}/></label><label>Cost warning threshold · USD<input name="cost" type="number" min={0} max={100} step="0.000001" required defaultValue={policy?.maxCostUsd??0}/></label></div>
   <fieldset className="hw-policy-tools"><legend>Observational budget</legend><label><input name="hardStop" type="checkbox" defaultChecked={policy?.budgetControl?.hardStop??false}/>Allow the budget breaker to stop the worker</label></fieldset>
   <p className="hw-fine">New approvals react to reported usage. Hard stopping is off by default; this is not a provider spending cap. Unknown or estimated usage stays labeled. Time, token and cost limits are optional, matching the reference defaults. File, tool, cancellation and approval boundaries remain enforced.</p>
   <p className="hw-fine">Expires after 24 hours and covers one dispatch. Task, file, policy or vault-boundary changes require a new preview. Personal vault access, network tools, external changes, purchases and expanded permissions are excluded. Preview reads only exact existing project files; it is not a sandbox.</p>
   {error&&<p className="hw-policy-error" role="alert">{error}</p>}
   <button className="hw-secondary" type="submit" disabled={busy}>{preview?'Preview policy record':busy?'Preparing input preview…':'Preview current files'}</button>
  </form>
  {inputs&&<section className="hw-execution-policy" aria-label="Execution input preview"><p><strong>Review exact project inputs</strong> · {inputs.policy.model} · {timeSummary(inputs.policy)} · {budgetSummary(inputs.policy)}</p><p className="hw-fine">Task and policy are bound to this preview. File bodies stay local. Review the listed files before approving.</p><ul>{inputs.manifest.files.map(file=><li key={file.path}>{file.path} · {file.bytes} bytes · SHA-256 <code style={{overflowWrap:'anywhere'}}>{file.digest}</code></li>)}</ul><p className="hw-fine">Preview digest: <code style={{overflowWrap:'anywhere'}}>{inputs.manifest.digest}</code></p><button className="hw-secondary" type="button" disabled={busy} onClick={async()=>{if(busy)return;setBusy(true);try{if(await save({action:'approve_bound_execution',projectId,taskId:task.id,policy:inputs.policy,inputManifestDigest:inputs.manifest.digest}))setInputs(null);}finally{if(alive.current)setBusy(false);}}}>Approve these exact inputs &amp; allocation</button><button className="hw-secondary" type="button" disabled={busy} onClick={()=>setInputs(null)}>Discard preview</button></section>}
  <div className="hw-execution-readiness"><strong>Execution blocked</strong><ul>{readiness.reasons.map(reason=><li key={reason}>{reason}</li>)}</ul></div>
 </details>;
}
