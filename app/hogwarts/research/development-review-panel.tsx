'use client';

import {useEffect,useRef,useState} from 'react';
import type {DevelopmentReview} from '../../../src/hogwarts/development-review';
import type {ResearchHandoff} from '../../../src/hogwarts/research-handoff';

export default function DevelopmentReviewPanel({handoff,onUnauthorized}:{handoff:ResearchHandoff;onUnauthorized:()=>void}){
 const [review,setReview]=useState<DevelopmentReview|null>(null);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>request.current?.abort(),[]);

 async function load(){
  if(request.current)return;
  const controller=new AbortController();
  request.current=controller;
  setBusy(true);
  setReview(null);
  setError('');
  try{
   const search=new URLSearchParams({projectId:handoff.projectId,runId:handoff.runId,view:'development'});
   const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]);
   const response=await fetch('/api/hogwarts/research-handoff?'+search,{cache:'no-store',credentials:'same-origin',signal});
   signal.throwIfAborted();
   if(response.status===401){onUnauthorized();return;}
   const body=await response.json();
   signal.throwIfAborted();
   if(!response.ok)throw Error(typeof body.error==='string'?body.error:'Development review is unavailable.');
   const current:DevelopmentReview=body.review;
   if(current?.projectId!==handoff.projectId||current.upstream?.runId!==handoff.runId
    ||current.upstream.artifactManifestRef!==handoff.artifactManifestRef)throw Error('The review did not match the completed research.');
   setReview(current);
  }catch(reason){
   if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:'Development review is unavailable.');
  }finally{
   request.current=null;
   if(!controller.signal.aborted)setBusy(false);
  }
 }

 return <div aria-busy={busy}>
  <button className="hw-secondary" type="button" disabled={busy} onClick={()=>void load()}>
   {busy?'Verifying the development baseline…':review?'Refresh development inputs':'Review development inputs'}
  </button>
  {error&&<p role="alert" className="hw-policy-error">{error}</p>}
  {review&&<div className="hw-pilot-review">
   <h4>{review.task.title}</h4>
   <p role="status">Draft review. The writable workspace and check tools still need to be configured.</p>
   <p>The proposal uses the original sealed snapshot from before the filter shipped. Development would run in a separate workspace.</p>
   <dl className="hw-pilot-policy">
    <div><dt>Research artifact</dt><dd><code>{review.upstream.artifactManifestRef}</code></dd></div>
    <div><dt>Baseline</dt><dd><code>{review.baseline.workspaceRef}</code></dd></div>
    <div><dt>Review SHA-256</dt><dd><code>{review.digest}</code></dd></div>
   </dl>
   <details className="hw-pilot-files" open>
    <summary>Proposed file access</summary>
    <ul>{review.baseline.files.map(file=><li key={file.path}>
     <strong>{file.path}</strong>
     <span>{file.access==='proposed-edit'?'Proposed edit':'Read only'} · {file.bytes} bytes</span>
     <code>{file.digest}</code>
    </li>)}</ul>
   </details>
   <details className="hw-pilot-files">
    <summary>Proposed checks</summary>
    <ul>{review.checks.map(check=><li key={check.id}>{check.label} · Registration pending</li>)}</ul>
   </details>
  </div>}
 </div>;
}
