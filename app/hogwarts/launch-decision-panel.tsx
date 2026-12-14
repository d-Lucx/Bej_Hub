'use client';

import React,{useEffect,useId,useRef,useState} from 'react';
import type {createResearchLaunchController,ResearchStartSelection} from '../../src/hogwarts/research-launch-controller';
import {budgetLimitEnabled} from '../../src/hogwarts/execution-policy';

type Controller=ReturnType<typeof createResearchLaunchController>;
type Review=Awaited<ReturnType<Controller['preview']>>;
type Preview=Extract<Review,{status:'preview'}>;
type Receipt=Awaited<ReturnType<Controller['approve']>>;
const endpoint='/api/hogwarts/research-launch';

async function requestDecision(url:string,init:RequestInit,signal:AbortSignal){
 const response=await fetch(url,{...init,credentials:'same-origin',cache:'no-store',signal});
 signal.throwIfAborted();
 if(response.status===401)throw Error('Reconnect your local owner session, then review again.');
 if(response.status===403)throw Error('Open the local Hogwarts office to review this decision.');
 if(response.status===409)throw Error(init.method==='GET'
  ?'Launch review is unavailable. Check the local Codex setup and current native proof.'
  :'The decision could not be confirmed. Review again to check the saved state.');
 if(!response.ok)throw Error('The launch decision service is unavailable.');
 const body=await response.json();
 signal.throwIfAborted();
 return body;
}

export async function loadLaunchDecision(projectId:string,signal:AbortSignal,attempt?:'next'):Promise<Review>{
 const result:Review=await requestDecision(endpoint+'?'+new URLSearchParams({projectId,...(attempt?{attempt}:{})}),{method:'GET'},signal);
 if(result?.status==='revoked'&&result.registration?.projectId===projectId&&result.registration.revokedAt)return result;
 if(result?.status!=='preview'||result.projectId!==projectId)throw Error('The review did not match the selected project.');
 if(!/^[a-f0-9]{48}$/.test(result.previewId)||!/^[a-f0-9]{64}$/.test(result.commandDigest)
  ||!Number.isFinite(Date.parse(result.expiresAt))||!Number.isFinite(Date.parse(result.grantExpiresAt))
  ||!result.review||!Array.isArray(result.review.files)||!result.review.policy
  ||(result.action!=='revoke_launch'&&(result.action!=='approve_launch'||!result.review.credentialSource||!result.review.credentialTarget))){
  throw Error('The launch review is incomplete. Request a new review.');
 }
 return result;
}

export async function startResearch(preview:Preview,signal:AbortSignal){
 const registration=preview.registration;
 if(preview.action!=='revoke_launch'||preview.canStart!==true||!registration
  ||registration.projectId!==preview.projectId||registration.runId!==preview.runId
  ||registration.revokedAt||!(Date.parse(preview.expiresAt)>Date.now())
  ||!(Date.parse(registration.expiresAt)>Date.now()))throw Error('Review a current launch approval before starting research.');
 const selection:ResearchStartSelection={projectId:preview.projectId,runId:preview.runId,registrationId:registration.registrationId};
 const body=JSON.stringify({action:'start_research',...selection});
 const result=await requestDecision(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body},signal);
 if(result?.status!=='completed'||result.projectId!==selection.projectId
  ||result.runId!==selection.runId||result.registrationId!==selection.registrationId){
  throw Error('The start response did not match this run. Refresh the launch review to check the saved run state.');
 }
}

export async function submitLaunchDecision(preview:Preview,consent:boolean,signal:AbortSignal):Promise<Receipt>{
 if(!(Date.parse(preview.expiresAt)>Date.now()))throw Error('The review expired. Request a new review.');
 const {action,previewId,commandDigest}=preview;
 if(action==='approve_launch'&&!consent)throw Error('Confirm credential staging consent first.');
 const body=action==='approve_launch'?{action,previewId,commandDigest,credentialStaging:true}:{action,previewId,commandDigest};
 const result:Receipt=await requestDecision(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)},signal);
 if((result?.status!=='revoked'&&(action==='revoke_launch'||result?.status!=='registered'))
  ||result.registration?.projectId!==preview.projectId||result.registration.runId!==preview.runId
  ||(result.status==='revoked')!==Boolean(result.registration.revokedAt)){
  throw Error('The receipt did not match this decision. Review again to check the saved state.');
 }
 return result;
}

export async function approveAndRunResearch(preview:Preview,consent:boolean,signal:AbortSignal){
 if(preview.action!=='approve_launch'||!consent||!preview.runCommandDigest||!(Date.parse(preview.expiresAt)>Date.now()))throw Error('Review the current scope and approve credential staging before running.');
 const body=JSON.stringify({action:'approve_and_run',previewId:preview.previewId,commandDigest:preview.runCommandDigest,credentialStaging:true});
 const result=await requestDecision(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body},signal);
 if(result?.status!=='completed'||result.runId!==preview.runId||result.projectId!==preview.projectId)throw Error('The run response did not match this review.');
}

function ReviewDetails({preview}:{preview:Preview}){
 const {review}=preview;
 const {policy}=review;
 const budget=policy.budgetControl;
 return <>
  <dl className="hw-pilot-policy">
   <div><dt>Model</dt><dd>{review.model}</dd></div>
   <div><dt>Research access</dt><dd>Read only · {review.files.length} selected files</dd></div>
   {review.vaultMemory && <div><dt>Scoped vault memory</dt><dd>{review.vaultMemory.contextCount} read-only lesson summaries. Reusable run lessons may be saved in the agent's approved lesson folder.</dd></div>}
   <div><dt>Budget thresholds</dt><dd>{budgetLimitEnabled(budget,'time')?`${policy.maxMinutes} minutes`:'Time unset'} · {budgetLimitEnabled(budget,'tokens')?`${policy.tokenBudget.toLocaleString()} tokens`:'Tokens unset'} · {budgetLimitEnabled(budget,'cost')?`$${policy.maxCostUsd}`:'Cost unset'}. Hard stopping {budget?.hardStop?'on':'off'}.</dd></div>
   <div><dt>Review expires</dt><dd><time dateTime={preview.expiresAt}>{new Date(preview.expiresAt).toLocaleString()}</time></dd></div>
   <div><dt>Grant expires</dt><dd><time dateTime={preview.grantExpiresAt}>{new Date(preview.grantExpiresAt).toLocaleString()}</time></dd></div>
   {review.credentialSource&&<div><dt>Credential source</dt><dd><code>{review.credentialSource}</code></dd></div>}
   <div><dt>Private staging target</dt><dd><code>{review.credentialTarget}</code></dd></div>
  </dl>
  <details className="hw-pilot-files">
   <summary>Technical details · Selected files and launch fingerprints</summary>
   <ul>{review.files.map(file=><li key={file}><code>{file}</code></li>)}</ul>
   <p>Run <code>{preview.runId}</code></p>
   <p>Inputs <code>{review.inputManifestRef}</code></p>
   <p>Executable <code>{review.executable}</code></p>
   <p>Executable SHA-256 <code>{review.executableDigest}</code></p>
   <p>Configuration SHA-256 <code>{review.configurationDigest}</code></p>
   <p>Launch SHA-256 <code>{review.launchDigest}</code></p>
   <p>Decision SHA-256 <code>{preview.runCommandDigest??preview.commandDigest}</code></p>
  </details>
 </>;
}

export default function LaunchDecisionPanel({projectId,tasks}:{projectId:string;tasks?:readonly {id:string;title:string}[]}){
 const title=useId();
 const [local,setLocal]=useState(false);
 const [review,setReview]=useState<Review|null>(null);
 const [attempt,setAttempt]=useState<'next'|undefined>();
 const [consent,setConsent]=useState(false);
 const [expired,setExpired]=useState(false);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 const [error,setError]=useState('');
 const pending=useRef<AbortController|null>(null);
 const preview=review?.status==='preview'?review:null;
 const taskTitle=tasks?.find(task=>task.id===preview?.taskId)?.title;
 const approval=preview?.action==='approve_launch';

 useEffect(()=>{
  setLocal(['http://localhost:3000','http://127.0.0.1:3000'].includes(window.location.origin));
  return()=>pending.current?.abort();
 },[]);
 useEffect(()=>{
  if(!preview)return;
  const timeout=setTimeout(()=>setExpired(true),Math.max(0,Date.parse(preview.expiresAt)-Date.now()));
  return()=>clearTimeout(timeout);
 },[preview]);

 async function run(operation:(signal:AbortSignal)=>Promise<void>,kind:'review'|'decision'|'start'='review'){
  if(!local||pending.current)return;
  const controller=new AbortController();
  pending.current=controller;
  const signal=kind==='start'?controller.signal:AbortSignal.any([controller.signal,AbortSignal.timeout(45000)]);
  setBusy(true);
  setNotice(kind==='start'?'Research request in progress. Waiting for the saved result.':'');
  setError('');
  try{await operation(signal);}
  catch(reason){
   if(!controller.signal.aborted){
    setReview(null);
    setConsent(false);
    setNotice('');
    setError(kind==='start'?'Research completion could not be confirmed. Refresh the launch review for the saved run state.':
     signal.aborted&&kind==='decision'?'The response timed out. Review again to check whether the decision was saved.':
      reason instanceof Error?reason.message:'The launch decision service is unavailable.');
   }
  }finally{
   pending.current=null;
   if(!controller.signal.aborted)setBusy(false);
  }
 }

 if(!local)return null;
 function reviewAttempt(selection?:'next'){
  return run(async signal=>{
   setAttempt(selection);
   setReview(null);
   setConsent(false);
   setExpired(false);
   setReview(await loadLaunchDecision(projectId,signal,selection));
  });
 }
 return <section className="hw-pilot-review" aria-labelledby={title} aria-busy={busy}>
  <h3 id={title}>Codex research launch</h3>
  <p>Review the exact Research scope before approving a run. Existing launch approvals can still be withdrawn.</p>
  <button type="button" className="hw-secondary" disabled={busy} onClick={()=>void reviewAttempt(attempt)}>{busy?'Checking launch decision…':attempt?'Refresh next attempt':review?'Refresh launch decision':'Review launch decision'}</button>
  {attempt
   ?<button type="button" className="hw-secondary" disabled={busy} onClick={()=>void reviewAttempt()}>Review saved attempts</button>
   :(preview?.runState==='recovered'||preview?.startBlockReason||review?.status==='revoked')&&<button type="button" className="hw-secondary" disabled={busy} onClick={()=>void reviewAttempt('next')}>Review next attempt</button>}
  {error&&<p className="hw-policy-error" role="alert">{error}</p>}
  <p role="status">{notice|| (review?.status==='revoked'?'Launch approval withdrawn.':expired?'This review expired. Refresh to continue.':'')}</p>
  {preview&&<>
   <h4>{approval?'Review launch approval':'Saved launch approval'}</h4>
   <ReviewDetails preview={preview}/>
   {preview.runState&&<p>Saved run state <strong>{preview.runState}</strong></p>}
   {preview.startBlockReason==='profile_changed'&&<p role="status">This approval does not match the current launch profile. Withdraw it or wait for it to expire before reviewing the next attempt.</p>}
   {preview.startBlockReason==='grant_inactive'&&<p role="status">This launch approval is inactive. Review the next attempt to use current proof.</p>}
   {preview.canStart&&<button type="button" className="hw-primary" disabled={busy||expired} onClick={()=>void run(async signal=>{
    setAttempt(undefined);
    await startResearch(preview,signal);
    setReview(null);
    setNotice('Research completed. The proposed result is saved in Hub.');
   },'start')}>Start Codex research</button>}
   {approval&&preview.probeIncluded&&<p>A fresh containment probe will run before credentials are staged.</p>}
   {approval
    ?<label><input type="checkbox" checked={consent} disabled={busy||expired} onChange={event=>setConsent(event.target.checked)}/> I authorize Bej Hub to stage my existing Codex login at the private target above and start this exact Research run.</label>
    :<p>Withdrawing this approval removes launch authority for this run.</p>}
   {approval && tasks && <p className="h4-approval-task"><strong>{taskTitle || 'Task unavailable. Refresh the project before approving.'}</strong></p>}
   <button type="button" className={approval?'hw-primary':'hw-secondary'} disabled={busy||expired||(approval&&(!consent||!!tasks&&!taskTitle))} onClick={()=>void run(async signal=>{
    if(approval){
     await approveAndRunResearch(preview,consent,signal);
     setNotice('Research completed. The proposed result is saved in Hub.');
    }else{
     await submitLaunchDecision(preview,false,signal);
     setNotice('Launch approval withdrawn.');
    }
    setReview(null);
    setConsent(false);
   },approval?'start':'decision')}>{approval?'Approve & Run':'Withdraw launch approval'}</button>
  </>}
 </section>;
}
