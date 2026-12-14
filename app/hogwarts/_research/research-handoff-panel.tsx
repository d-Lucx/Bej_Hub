'use client';

import {useEffect,useId,useRef,useState} from 'react';
import type {ArchivedResearchRun,ResearchHandoff} from '../../../src/hogwarts/research-handoff';
import DevelopmentReviewPanel from './development-review-panel';

export default function ResearchHandoffPanel({projectId}:{projectId:string}){
 const title=useId();
 const pending=useRef<AbortController|null>(null);
 const [handoff,setHandoff]=useState<ResearchHandoff|null>(null);
 const [runs,setRuns]=useState<ArchivedResearchRun[]>([]);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const [needsOwner,setNeedsOwner]=useState(false);
 useEffect(()=>()=>pending.current?.abort(),[]);

 function reconnect(){
  setHandoff(null);
  setRuns([]);
  setNeedsOwner(true);
 }

 async function load(runId?:string){
  if(pending.current)return;
  const controller=new AbortController();
  pending.current=controller;
  setBusy(true);
  setHandoff(null);
  setError('');
  setNeedsOwner(false);
  try{
   const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]);
   const query=new URLSearchParams({projectId});
   if(runId)query.set('runId',runId);
   const response=await fetch('/api/hogwarts/research-handoff?'+query,{
    cache:'no-store',credentials:'same-origin',signal
   });
   signal.throwIfAborted();
   if(response.status===401){reconnect();return;}
   const body=await response.json();
   signal.throwIfAborted();
   if(!response.ok)throw Error(typeof body.error==='string'?body.error:'The research brief is unavailable.');
   if(body.handoff?.projectId!==projectId||typeof body.handoff.content!=='string'||(runId&&body.handoff.runId!==runId)||
    !Array.isArray(body.runs)||!body.runs.some((run:ArchivedResearchRun)=>run.runId===body.handoff.runId)){
    throw Error('The brief did not match the selected project or run.');
   }
   setRuns(body.runs);
   setHandoff(body.handoff);
  }catch(reason){
   if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:'The research brief is unavailable.');
  }finally{
   pending.current=null;
   if(!controller.signal.aborted)setBusy(false);
  }
 }

 return <section className="hw-pilot-review" aria-labelledby={title} aria-busy={busy}>
  <h3 id={title}>Research handoff</h3>
  <button className="hw-secondary" type="button" disabled={busy} onClick={()=>void load(handoff?.runId)}>
   {busy?'Checking the saved brief…':handoff?'Refresh research brief':'View completed research brief'}
  </button>
  {runs.length>1&&<label className="hw-date-label">Completed Research run
   <select value={handoff?.runId??''} disabled={busy} onChange={event=>void load(event.target.value)}>
    <option value="" disabled>Choose a completed run</option>
    {runs.map(run=><option key={run.runId} value={run.runId}>
     {run.title} · {run.completedAt?new Date(run.completedAt).toLocaleString():run.runId.slice(-8)}
    </option>)}
   </select>
  </label>}
  {error&&<p role="status" className="hw-policy-error">{error}</p>}
  {needsOwner&&<div className="hw-alert" role="alert">
   <p>Connect your local owner session to read the research brief and Development inputs.</p>
   <a className="hw-secondary" href="/hogwarts/connect?next=research">Connect owner</a>
  </div>}
  {handoff&&<>
   <p role="status">Verified research brief.</p>
   <dl className="hw-pilot-policy">
    {handoff.completedAt&&<div><dt>Completed</dt><dd><time dateTime={handoff.completedAt}>{new Date(handoff.completedAt).toLocaleString()}</time></dd></div>}
    <div><dt>Research run</dt><dd><code>{handoff.runId}</code></dd></div>
    <div><dt>Artifact manifest</dt><dd><code>{handoff.artifactManifestRef}</code></dd></div>
    <div><dt>Sealed inputs</dt><dd><code>{handoff.inputManifestRef}</code></dd></div>
    <div><dt>Content SHA-256</dt><dd><code>{handoff.digest}</code></dd></div>
   </dl>
   {runs.find(run=>run.runId===handoff.runId)?.developmentAvailable&&
    <DevelopmentReviewPanel key={handoff.runId} handoff={handoff} onUnauthorized={reconnect}/>}
   <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',margin:0,fontSize:'0.875rem'}}>{handoff.content}</pre>
  </>}
 </section>;
}
