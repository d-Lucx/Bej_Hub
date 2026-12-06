'use client';
import { useEffect,useId,useState } from 'react';
import { attentionKinds,attentionLabels,projectAttention,type AttentionKind } from '../../src/hogwarts/attention';
import type { ProjectState } from '../../src/hogwarts/project-contracts';

export default function AttentionDesk({state,disabled,preview,onOpen}:{state:ProjectState;disabled:boolean;preview:boolean;onOpen:(projectId:string,taskId:string)=>void}){
 const [clock,setClock]=useState<Date|null>(null);const [filter,setFilter]=useState<AttentionKind|'all'>('all');const [limit,setLimit]=useState(12);
 const [projectId,setProjectId]=useState('');
 const projectFilterId=useId();
 useEffect(()=>{setClock(new Date());const timer=setInterval(()=>setClock(new Date()),30000);return()=>clearInterval(timer);},[]);
 const unavailable=projectId!==''&&!state.projects.some(project=>project.id===projectId);
 const summary=projectAttention(state,clock??new Date(0),projectId||undefined);
 const items=summary.items.filter(item=>filter==='all'||item.kind===filter);
 const emptyMessage=unavailable?'The selected project is unavailable. Choose another project or All projects.'
  :summary.total===0?(projectId?'This project has no briefs.':'Create or import a brief to begin.')
  :filter==='all'?'No briefs need attention in this scope.':'No briefs in this category for the selected scope.';
 return <section id="attention" className="hw-attention" aria-labelledby="attention-title">
  <div className="hw-section-bar"><div><p className="hw-eyebrow">THE HEADMASTER’S DESK</p><h3 id="attention-title">Dumbledore’s attention desk</h3></div><span className="hw-pill">{preview?'SYNTHETIC RECORDS':'SAVED RECORDS'}</span></div>
  <p className="hw-project-intro">Saved briefs that need your attention.</p>
  {!clock?<p role="status">Preparing the project overview…</p>:<>
   <div className="hw-attention-project">
    <label htmlFor={projectFilterId}>Filter attention by project</label>
    <select id={projectFilterId} value={projectId} onChange={event=>{setProjectId(event.target.value);setLimit(12);}}>
     <option value="">All projects</option>
     {unavailable&&<option value={projectId} disabled>Unavailable project</option>}
     {state.projects.map(project=><option key={project.id} value={project.id}>{project.name}</option>)}
    </select>
   </div>
   <p className="hw-attention-total">{summary.ownerActions} owner {summary.ownerActions===1?'action':'actions'} · {summary.completed} owner completed · {summary.cancelled} cancelled · {summary.verified} QA-passed · {summary.total} total {summary.total===1?'brief':'briefs'}. QA and work-outcome counts can overlap.</p>
   <div className="hw-attention-filters" role="group" aria-label="Filter attention by category"><button type="button" aria-pressed={filter==='all'} onClick={()=>{setFilter('all');setLimit(12);}}>All · {summary.items.length}</button>{attentionKinds.map(kind=><button type="button" key={kind} aria-pressed={filter===kind} onClick={()=>{setFilter(kind);setLimit(12);}}>{attentionLabels[kind]} · {summary.counts[kind]}</button>)}</div>
   {items.length?<ul className="hw-attention-list">{items.slice(0,limit).map(item=><li key={`${item.projectId}:${item.taskId}`}><div><span className="hw-eyebrow">{item.projectName}</span><h4>{item.title}</h4><p><strong>{attentionLabels[item.kind]}</strong> · {item.reason}</p></div><button type="button" disabled={disabled} className="hw-secondary" aria-label={`Open ${item.title} in ${item.projectName}`} onClick={()=>onOpen(item.projectId,item.taskId)}>Open brief</button></li>)}</ul>:<p className="hw-project-intro" role="status">{emptyMessage}</p>}
   {items.length>limit&&<button type="button" className="hw-text-button" onClick={()=>setLimit(n=>n+12)}>Show more · {items.length-limit} remaining</button>}
   <p className="hw-fine">Scope approvals and Codex launch decisions are handled separately.</p>
  </>}
 </section>;
}
