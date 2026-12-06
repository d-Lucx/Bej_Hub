'use client';
import {budgetLimitEnabled} from '../../src/hogwarts/execution-policy';
import React,{useEffect,useId,useRef,useState} from 'react';
import {syntheticPilotReview,type PilotReview} from '../../src/hogwarts/pilot-review-contracts';
import LaunchDecisionPanel from './launch-decision-panel';

export async function loadPilotReview(projectId:string,signal:AbortSignal):Promise<PilotReview>{
 const response=await fetch(`/api/hogwarts/pilot-review?projectId=${encodeURIComponent(projectId)}`,{method:'GET',cache:'no-store',credentials:'same-origin',signal});
 const body=await response.json();
 signal.throwIfAborted();
 if(!response.ok)throw new Error(typeof body.error==='string'?body.error:'Pilot source review is unavailable.');
 if(body.review?.project?.id!==projectId)throw new Error('The review did not match the selected project. Refresh the review.');
 return body.review;
}

function ReviewContents({review,preview}:{review:PilotReview;preview:boolean}){
 const modelSource={environment:'environment setting','cli-config':'local CLI configuration',unconfigured:'unconfigured'}[review.modelSource];
 return <>
  <p className="hw-pilot-label">{review.gates.find(g=>g.id==='scope')?.status==='verified'?'Scope approved · Hub launch pending':'Draft · unapproved'}{preview?' · Synthetic preview':''}</p>
  <h4>{review.task.title}</h4>
  <p>{review.task.brief}</p>
  <p><strong>Proposed acceptance:</strong> {review.task.acceptance}</p>
  <p className="hw-fine">{review.project.name} · {review.project.repositoryLabel}. {review.task.saved?'Matching research task is saved.':'Proposed task is unsaved.'} This review does not create a task or launch grant.</p>
  <dl className="hw-pilot-policy">
   <div><dt>Suggested model</dt><dd>{review.policy.model} · source: {modelSource}. Account and model access unverified.</dd></div>
   <div><dt>Research time limit</dt><dd>{budgetLimitEnabled(review.policy.budgetControl,'time')?`${review.policy.maxMinutes} minutes proposed`:'Unset · no budget timeout'}</dd></div>
   <div><dt>Observational warning threshold</dt><dd>{budgetLimitEnabled(review.policy.budgetControl,'tokens')?`${review.policy.tokenBudget.toLocaleString('en-US')} tokens`:'Unset · token usage observed'} · hard stopping off (<code>hardStop: false</code>)</dd></div>
   <div><dt>Cost warning</dt><dd>{!budgetLimitEnabled(review.policy.budgetControl,'cost')?'Unset · cost usage observed':review.policy.maxCostUsd===0?'Zero is a nominal warning threshold only':`${review.policy.maxCostUsd} USD warning threshold`}, if cost is reported; not a provider spending cap. Unknown or estimated usage remains labeled.</dd></div>
   <div><dt>Proposed tools</dt><dd>{review.policy.tools.join(', ')} · read-only research</dd></div>
  </dl>
  <details className="hw-pilot-files"><summary>Exact source files · {review.files.length}</summary>
   <ul>{review.files.map(file=><li key={file.path}><strong>{file.path}</strong><span>{file.bytes} bytes · SHA-256</span><code>{file.digest}</code></li>)}</ul>
   <p>Input manifest SHA-256 <code>{review.inputManifestDigest}</code></p>
   <p>Review SHA-256 <code>{review.digest}</code></p>
   <p>Captured at <time dateTime={review.reviewedAt}>{review.reviewedAt}</time>. Refresh to check current source metadata.</p>
  </details>
  <div className="hw-pilot-gates"><h4>Review gates</h4><ul>{review.gates.map(gate=><li key={gate.id}><strong>{gate.status==='pending'?'Pending':'Verified'}</strong> · {gate.label}</li>)}</ul></div>
  <p>{review.nextAction}</p>
  <p className="hw-pilot-effects">No agents started · No credentials copied · No approval granted.</p>
 </>;
}

function LiveReview({projectId}:{projectId:string}){
 const [review,setReview]=useState<PilotReview|null>(null);
 const [error,setError]=useState('');const [busy,setBusy]=useState(true);const [revision,setRevision]=useState(0);
 const request=useRef<AbortController|null>(null);
 useEffect(()=>{
  const controller=new AbortController();request.current=controller;
  let current=true;
  setReview(null);setError('');setBusy(true);
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(8000)]);
  void loadPilotReview(projectId,signal).then(value=>{
   if(current&&!controller.signal.aborted)setReview(value);
  }).catch(reason=>{
   if(current&&!controller.signal.aborted){setReview(null);setError(reason instanceof Error?reason.message:'Pilot source review is unavailable.');}
  }).finally(()=>{if(current&&!controller.signal.aborted)setBusy(false);});
  return()=>{current=false;controller.abort();};
 },[projectId,revision]);
 return <>
  <p role="status" aria-live="polite">{busy?'Loading pilot source review…':error?'Pilot source review unavailable.':review?'Draft review loaded. No approval granted.':''}</p>
  {error&&<p role="alert" className="hw-policy-error">{error}</p>}
  <button className="hw-secondary" type="button" disabled={busy} onClick={()=>{request.current?.abort();setReview(null);setError('');setBusy(true);setRevision(value=>value+1);}}>Refresh pilot source review</button>
  {review&&<ReviewContents review={review} preview={false}/>}
 </>;
}

export default function PilotReviewPanel({preview,projectId}:{preview:boolean;projectId?:string}){
 const title=useId();
 return <><section className="hw-pilot-review" aria-labelledby={title}>
  <h3 id={title}>Pilot source review</h3>
  <p className="hw-fine">Review the selected source files and the current research scope.</p>
  {preview?<ReviewContents review={syntheticPilotReview(projectId)} preview/>:projectId?<LiveReview key={projectId} projectId={projectId}/>:<p role="status">Select a project from current owner records to review its pilot scope.</p>}
 </section>{!preview&&projectId&&<LaunchDecisionPanel key={projectId} projectId={projectId}/>}</>;
}
