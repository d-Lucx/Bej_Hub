'use client';

import { useEffect, useState } from 'react';
import type { readAdmissionCards, observeWorkerAdmission } from '../../hogwarts/worker-admission.ts';

type Card=ReturnType<typeof readAdmissionCards>[number] & {approvalDigests?: {approve:string;deny:string}};
type Snapshot={cards:Card[];control:ReturnType<typeof observeWorkerAdmission>};
const endpoint='/api/discord/command';

export function AdmissionApprovalCards({pendingOnly=false}:{pendingOnly?:boolean}={}){
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [urgent,setUrgent]=useState(false);
  const [refresh,setRefresh]=useState(0);

  useEffect(()=>{
    const abort=new AbortController();
    let timer:ReturnType<typeof setTimeout>;
    async function load(){
      try{
        if(document.hidden)return;
        const response=await fetch(endpoint,{cache:'no-store',signal:abort.signal});
        if(!response.ok){
          if(response.status===403)setSnapshot(null);
          throw Error(response.status===403?'Connect your local owner session to view admission approvals.':'Admission approvals are unavailable.');
        }
        const next=await response.json() as Snapshot;
        if(!abort.signal.aborted){setSnapshot(next);setError('');}
      }catch(error){
        if(!abort.signal.aborted)setError(error instanceof Error?error.message:'Admission approvals are unavailable.');
      }finally{
        if(!abort.signal.aborted)timer=setTimeout(load,2000);
      }
    }
    void load();
    const onVisible=()=>{if(!document.hidden)setRefresh(value=>value+1);};
    document.addEventListener('visibilitychange',onVisible);
    return ()=>{abort.abort();clearTimeout(timer);document.removeEventListener('visibilitychange',onVisible);};
  },[refresh]);

  async function send(body:unknown){
    setBusy(true);setError('');
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
        signal:AbortSignal.timeout(7000)});
      const result=await response.json();
      if(!response.ok)throw Error(result.error??'Approval changed. Refresh before retrying.');
      setUrgent(false);
      setRefresh(value=>value+1);
    }catch(error){
      setError(error instanceof Error?error.message:'Approval could not be confirmed.');
    }finally{setBusy(false);}
  }
  const action=snapshot?.control.state==='open'?'pause':'resume';
  return <section aria-label="Worker admission approvals">
    <h3>Worker admission approvals</h3>
    {error&&<p role="status">{error}</p>}
    {snapshot&&<>
      <p>Worker admission {snapshot.control.state}</p>
      {!pendingOnly && <fieldset disabled={busy||snapshot.control.state==='unavailable'}>
        <label><input type="checkbox" checked={urgent} onChange={event=>setUrgent(event.target.checked)}/> Mark the Discord alert urgent</label>
        <button type="button" onClick={()=>void send({operation:'request_admission',action,ownerUrgent:urgent})}>Request {action}</button>
      </fieldset>}
      <ul className="h4-text-list">
        {pendingOnly && !snapshot.cards.some(card=>card.status==="pending") && <li>No pending requests.</li>}
        {snapshot.cards.filter(card=>!pendingOnly||card.status==="pending").map(card=><li key={card.id}>
          <strong>{card.action} worker admission</strong> <details><summary>Technical details</summary>Revision {card.revision} · {card.status}</details>
          {card.status==='pending'&& <div className="h4-actions">
            <button type="button" disabled={busy} onClick={()=>void send({operation:'decide_admission',id:card.id,digest:card.digest,decision:'approve',approvalDigest:card.approvalDigests?.approve})}>{pendingOnly?'Apply':'Approve'}</button>
            <button type="button" disabled={busy} onClick={()=>void send({operation:'decide_admission',id:card.id,digest:card.digest,decision:'deny',approvalDigest:card.approvalDigests?.deny})}>Deny</button>
          </div>}
        </li>)}
      </ul>
    </>}
  </section>;
}
