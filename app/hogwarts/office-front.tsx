'use client';

import React, { useEffect, useState } from 'react';
import { BookOpen, Inbox, Users } from 'lucide-react';
import { OfficeModal } from '../../src/components/hogwarts/OfficeModal.tsx';
import { AdmissionApprovalCards } from '../../src/components/hogwarts/AdmissionApprovalCards.tsx';
import type { OfficeMutation, TodayRecords } from '../../src/components/hogwarts/castle-office-data.ts';
import type { ProjectState } from '../../src/hogwarts/project-contracts.ts';
import type { OfficeActivitySnapshot } from '../../src/hogwarts/office-activity.ts';
import type { OperatorSnapshot } from '../../src/hogwarts/operator-handler.ts';
import type { MemoryCard } from '../../src/hogwarts/office-memory.ts';
import { capabilities } from '../../src/hogwarts/office-capabilities.ts';
import { confirmQaAck, previewQaAck } from './_operator/operator-console.tsx';
import LaunchDecisionPanel from './launch-decision-panel.tsx';
import OutlookBatchApproval from './outlook-batch-approval.tsx';
import { RunLog } from './office-activity.tsx';

export function OfficeMemory() {
  const [query,setQuery] = useState('');
  const [data,setData] = useState<{source:string; cards?:MemoryCard[]; truncated?:boolean}>();
  const [version,reload] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    setData(undefined);
    void fetch('/api/hogwarts/memory?view=office',{cache:'no-store',signal:abort.signal})
      .then(async response => {
        if (!response.ok) throw Error();
        const result = await response.json();
        if (!abort.signal.aborted) setData(result);
      }).catch(() => { if (!abort.signal.aborted) setData({source:'error'}); });
    return () => abort.abort();
  },[version]);
  const matches = data?.cards?.filter(note => [note.agent,note.date,note.title,note.summary].join(' ')
    .toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="front-list">
    <div className="front-row"><input type="search" aria-label="Search office memory" placeholder="Search lessons, projects or agents"
      value={query} onChange={e=>setQuery(e.target.value)}/><button onClick={()=>reload(version+1)}>Refresh</button></div>
    <small role="status">{!data ? 'Reading office notes…' : data.source==='disabled' ? 'Vault access is turned off.' :
      !matches ? 'Memory unavailable. Check your owner connection.' : matches.length+(matches.length===1?' matching note':' matching notes')+(data.truncated?' · Limited scan':'')}</small>
    {matches?.map((note,i)=><article key={i}><small>{note.agent} · {note.date}</small>
      <h3>{note.title}</h3><p>{note.summary}</p></article>)}
  </section>;
}

type Request = OfficeActivitySnapshot['inbox'][number];
const keyFor = (item:Request) => JSON.stringify([item.projectId,item.taskId,item.runId,item.label,item.context,item.lastReply]);

function Handoff({revision,refresh}:{revision:number;refresh:()=>void}) {
  const [state,setState] = useState('Apply');
  return <article className="front-row"><div><strong>QA handoff</strong><p>Acknowledge receipt of this review.</p>
    <details><summary>Technical details</summary>Event {revision}</details></div>
    <button disabled={state==='Applying…'||state==='Applied'} onClick={async()=>{
      setState('Applying…');
      try { await confirmQaAck(await previewQaAck(revision),true); setState('Applied'); refresh(); }
      catch { setState('Refresh and retry'); }
    }}>{state}</button></article>;
}

type Props = { selector?:React.ReactNode; projectId?:string; reviewTask?:(taskId:string)=>void; reviewCount?:number; activity:OfficeActivitySnapshot|null; operator:OperatorSnapshot|null; today:TodayRecords|null;
  projects:ProjectState|null; save:OfficeMutation; busy:boolean; refresh:()=>void };
export function OfficeFront({selector,projectId,reviewTask,reviewCount,activity,operator,today,projects,save,busy,refresh}:Props) {
  const [view,setView] = useState<'ask'|'skills'|'memory'>();
  const [hidden,setHidden] = useState<string[]>([]);
  const [message,setMessage] = useState('');
  const [log,setLog] = useState<OfficeActivitySnapshot['tasks'][number]>();
  useEffect(()=>{
    if (!view) return;
    refresh();
    const timer = setInterval(refresh,15000);
    return ()=>clearInterval(timer);
  },[view,refresh]);
  const close = ()=>{setView(undefined);setMessage('');};
  if (!activity) return null;
  const items = activity.inbox.filter(item=>(!projectId || item.projectId===projectId) && !hidden.includes(keyFor(item)));
  const qa = operator?.qaInbox?.filter(row=>!row.acknowledged) ?? [];
  const roster = operator && capabilities(activity,operator,!!today?.snapshot);
  return <>
    <nav className="front-actions" aria-label="Office shortcuts">
      <button onClick={()=>setView('ask')}><Inbox size={16}/>Ask Me <b title="Pending reviews, including dismissed items">{reviewCount ?? items.length+qa.length}</b></button>
      <button onClick={()=>setView('memory')}><BookOpen size={16}/>Office Memory</button>
      <button onClick={()=>setView('skills')}><Users size={16}/>Capabilities</button>
    </nav>
    {view==='memory'&&<OfficeModal title="Office Memory" onClose={close}><OfficeMemory/></OfficeModal>}
    {view==='skills'&&<OfficeModal title="Capabilities" onClose={close}>
      {!roster?<p>Waiting for Operator data…</p>:<div className="front-list">
        <div className="front-tools">{roster.integrations.map(([name,status])=><div key={name}><strong>{name}</strong><p>{status}</p></div>)}</div>
        {roster.agents.map(agent=><article key={agent.id}>
          <div className="front-row"><h3>{agent.name} · {agent.role}</h3><span className="h4-work-status" data-state={agent.state}>{agent.state}</span></div>
          <p>{agent.engine} · {agent.status} · Repo Tests · {agent.tests}</p>
          <small>{agent.skills.map(skill=>skill.replaceAll('-',' ')).join(' · ')||'No active skills'}</small>
        </article>)}
      </div>}
    </OfficeModal>}
    {view==='ask' && (log ? <RunLog task={log} onClose={()=>setLog(undefined)}/> :
      <OfficeModal title="Ask Me" onClose={close}>
        <div className="front-list">
          {selector}
          <div className="front-row"><strong>Waiting for you</strong>
            {hidden.length>0&&<button onClick={()=>setHidden([])}>Restore dismissed ({hidden.length})</button>}</div>
          {message&&<p role="status">{message}</p>}
          {qa.map(item=><Handoff key={item.sourceEventRevision} revision={item.sourceEventRevision} refresh={refresh}/>)}
          {items.length===0&&qa.length===0&&<p>No task reviews waiting.</p>}
          {items.map(item=>{
            const task=activity.tasks.find(row=>row.projectId===item.projectId&&row.taskId===item.taskId);
            return <article key={keyFor(item)}>
              <small>{item.agent} · {item.label}</small><h3>{item.title}</h3><p>{item.context}</p>
              {item.lastReply&&<p>Last reply · {item.lastReply}</p>}
              <form className="front-row" onSubmit={async event=>{
                event.preventDefault();
                const form=event.currentTarget;
                const text=String(new FormData(form).get('reply')??'').trim();
                if(!text||busy)return;
                const ok=await save('comments',{projectId:item.projectId,taskId:item.taskId,expectedRevision:activity.projectRevision,text});
                setMessage(ok?'Reply saved to the task.':'Could not confirm the reply. Check the latest task before retrying.');
                if(ok)form.reset();
              }}>
                <input name="reply" placeholder="Quick reply to task" aria-label={'Reply to '+item.title} required maxLength={2000}/>
                <button disabled={busy}>Reply</button>
              </form>
              <div className="front-row">{task&&<button onClick={()=>setLog(task)}>View task</button>}
                {reviewTask && !item.runId && <button onClick={()=>{close();reviewTask(item.taskId)}}>Review task scope</button>}
                <button title="Hide for this page session" onClick={()=>setHidden([...hidden,keyFor(item)])}>Dismiss</button>
                <details><summary>Technical details</summary>Task {item.taskId} · Ledger {activity.ledgerRevision}</details></div>
            </article>;
          })}
          <AdmissionApprovalCards pendingOnly/>
          {today?.outlookEnabled&&today.snapshot?.plan&&<OutlookBatchApproval key={today.snapshot.snapshotVersion} snapshot={today.snapshot}/>}
          {projects?.projects.filter(p=>!projectId || p.id===projectId).map(project=><details key={project.id}><summary>{project.name} · Research approval</summary>
            <LaunchDecisionPanel projectId={project.id} tasks={project.tasks}/></details>)}
        </div>
      </OfficeModal>)}
  </>;
}
