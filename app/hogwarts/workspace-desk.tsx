'use client';
import { useEffect,useState } from 'react';
import { manilaDay,type SecretarySnapshot } from '../../src/hogwarts/contracts';
import { snapshotAfterFailure } from '../../src/hogwarts/client-state';
import { mergeAssignments, type AssignmentMap, type AssignmentRecord, type AssignCommand } from '../../src/hogwarts/assignment-contracts';
import TaskAssignment from './task-assignment';
import SecretaryControls from './secretary-controls';
import OutlookBatchApproval from './outlook-batch-approval';
import ProjectBoard from './project-board';
import SecretaryReviewHandoff from './secretary-review-handoff';
import type { SecretaryCommandPayload, SecretaryReceipt } from '../../src/hogwarts/command-contracts';
import type { SecretaryBridgeView } from '../../src/hogwarts/secretary-status';

export default function WorkspaceDesk({projects,initialProject,initialTask}:{projects:boolean;initialProject?:string;initialTask?:string}){
  const [assignments,setAssignments]=useState<AssignmentMap>({});
  const [assignmentNotice,setAssignmentNotice]=useState('');
  const [secretaryNotice,setSecretaryNotice]=useState('');
  const [bridge,setBridge]=useState<SecretaryBridgeView|null>(null);
  const [hostWrites,setHostWrites]=useState({outlook:false,reminders:false});
  const [resuming,setResuming]=useState<string|null>(null);
  const[day,setDay]=useState(manilaDay());
  const[snapshot,setSnapshot]=useState<SecretarySnapshot|null>(null);
  const[error,setError]=useState('');
  const[needsOwner,setNeedsOwner]=useState(false);
  const[received,setReceived]=useState('');
  const[loading,setLoading]=useState(false);
  const[remote,setRemote]=useState(false);
  const[refresh,setRefresh]=useState(0);
  const[filter,setFilter]=useState('all');
  const[taskQuery,setTaskQuery]=useState('');
  useEffect(()=>setAssignmentNotice(''),[day]);
  useEffect(()=>{
    let alive=true;let timer:ReturnType<typeof setTimeout>;let controller:AbortController;
    // Cache belongs to the selected date only; a failed date change cannot show yesterday as today.
    setSnapshot(null);setAssignments({});setBridge(null);setReceived('');setError('');setNeedsOwner(false);
    const poll=async()=>{controller=new AbortController();if(alive)setLoading(true);try{
      const response=await fetch(`/api/hogwarts/today?date=${day}`,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(7000)])});const body=await response.json();
      if(!alive)return;
      setBridge(body.bridge??null);
        if(body.bridge?.lastContact)setReceived(body.bridge.lastContact);
        if(response.status===401||response.status===403){setNeedsOwner(true);setSnapshot(previous=>snapshotAfterFailure(previous,'',response.status).snapshot);setAssignments({});setReceived('');}
      if(!response.ok)throw new Error(body.error||'Secretary connection is unavailable.');
      if(body.mode==='local'&&!body.snapshot){
        if(alive){setNeedsOwner(false);setHostWrites({outlook:false,reminders:false});}
        throw new Error(body.message||'Secretary connection is unavailable.');
      }
      if(alive){setRemote(body.mode==='remote');setSnapshot(body.snapshot);setAssignments(previous=>mergeAssignments(previous,body.assignments??{},body.snapshot));setError(body.mode==='remote'?body.message:'');setNeedsOwner(false);setReceived(body.receivedAt??'');setHostWrites({outlook:body.outlookEnabled===true,reminders:body.reminderActionsEnabled===true});}
    }catch(e){if(alive)setError(e instanceof Error?e.message:'The local service could not be reached.');}finally{if(alive){setLoading(false);timer=setTimeout(()=>{if(!document.hidden)void poll();else timer=setTimeout(poll,15000);},15000);}}};
    void poll();return()=>{alive=false;clearTimeout(timer);controller?.abort();};
  },[day,refresh]);
  const data=snapshot?.date===day?snapshot:null;
  const stale=!!error&&!!snapshot;
  const online=!!data&&!error;
  const tasks=data?.plan?.tasks??[];const normalizedQuery=taskQuery.trim().toLowerCase();const shown=tasks.filter(t=>(filter==='all'||t.placement===filter)&&(!normalizedQuery||t.title.toLowerCase().includes(normalizedQuery)));
  async function sendSecretaryCommand(command:SecretaryCommandPayload|{action:'resume_pending'},key:string):Promise<SecretaryReceipt>{
    let response:Response;
    try{response=await fetch('/api/hogwarts/secretary',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify(command),signal:AbortSignal.timeout(35000)});}
    catch{throw Object.assign(new Error('The result could not be confirmed. Inspect Secretary before another action.'),{code:'COMMAND_UNCERTAIN'});}
    const body=await response.json();
    if(!response.ok){
      if(response.status===401||response.status===403){setSnapshot(null);setAssignments({});setReceived('');setNeedsOwner(true);setError('Reconnect the local owner session before using controls.');}
      throw Object.assign(new Error(body.error||'Secretary command failed.'),{code:body.code??'NOT_STARTED'});
    }
    return body as SecretaryReceipt;
  }
  async function resumeSecretaryCommand(key:string) {
    setResuming(key);
    try {
      await sendSecretaryCommand({action:'resume_pending'},key);
      setSecretaryNotice('Secretary confirmed the saved bridge command.');
    } catch(error) {
      setSecretaryNotice(error instanceof Error?error.message:'The saved command is awaiting review.');
    } finally {
      setResuming(null);
      setRefresh(value=>value+1);
    }
  }
  async function saveAssignment(task:NonNullable<SecretarySnapshot['plan']>['tasks'][number],assignee:AssignCommand['assignee'],key:string,expectedVersion:number):Promise<AssignmentRecord>{
    if(!data||!online||stale||remote)throw new Error('Refresh the local plan before changing assignments.');
    const response=await fetch('/api/hogwarts/assignments',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':key},signal:AbortSignal.timeout(8000),body:JSON.stringify({date:data.date,snapshotVersion:data.snapshotVersion,secretaryInstanceId:data.secretaryInstanceId,taskId:task.id,sourceIdentity:task.sourceIdentity,assignee,expectedVersion})});
    const body=await response.json();
    if(!response.ok){
      if(response.status===401||response.status===403){setSnapshot(null);setAssignments({});setReceived('');setNeedsOwner(true);setError('Connect your owner session before changing assignments.');}
      if(response.status===409){setAssignmentNotice('The plan or assignment changed. The latest plan is being loaded; choose the assignee again.');setRefresh(value=>value+1);}
      throw new Error(body.error||'Assignment could not be saved. Retry the same choice.');
    }
    const saved=body.current as AssignmentRecord;
    setAssignments(previous=>({...previous,...mergeAssignments({[task.id]:previous[task.id]},{[task.id]:saved})}));
    return saved;
  }
  if(needsOwner)return <a href="/hogwarts/connect">Reconnect your owner session</a>;
  if(projects)return <ProjectBoard initialProject={initialProject} initialTask={initialTask} preview={false} sourceSnapshot={data} sourceReady={online&&!stale&&!remote} sourceAssignments={assignments} day={day}/>;
  return <>
    {error&&<p role="alert">{error}</p>}
    {secretaryNotice&&<div className="hw-alert" role="status">{secretaryNotice}</div>}{assignmentNotice&&<div className="hw-alert" role="status">{assignmentNotice}</div>}<section className="hw-plan" id="plan" aria-labelledby="plan-title"><div className="hw-section-bar hw-plan-heading"><div><p className="hw-eyebrow">ONE DAY AT A TIME</p><h2 id="plan-title">Today's plan</h2></div><label className="hw-date-label">Plan date <input type="date" value={day} onChange={e=>{if(e.target.value)setDay(e.target.value);}}/><span>Asia/Manila</span></label></div><div className="hw-plan-tools"><div role="group" aria-label="Filter task placement">{[['all','All tasks'],['scheduled','Scheduled'],['unscheduled','Unplaced']].map(([value,label])=><button key={value} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{label}</button>)}</div><label className="hw-date-label">Search <input type="search" value={taskQuery} placeholder="Filter tasks…" onChange={e=>setTaskQuery(e.target.value)}/></label><span>{stale?'Stale · last saved screen':data?'Saved plan · sources not rescanned':loading?'Connecting…':'No plan available'}</span></div>
    {shown.length?<div className="hw-task-table"><div className="hw-table-head"><span>TIME</span><span>TASK</span><span>ASSIGNEE</span><span>REMINDER</span></div>{shown.map(task=><div className="hw-task-row" key={task.id}><div className="hw-task-time">{task.start??'Unplaced'}<small>{task.end?`to ${task.end}`:`${task.minutes??'Unknown'} min`}</small></div><div className="hw-task-name"><strong>{task.title}</strong><span>{task.category==='personal'?'Personal':'Work'} <i>·</i> {task.minutes??'Unknown'} min</span>{(task.dueDate||task.priority||task.locked)&&<span>{task.dueDate?`Due ${task.dueDate} · `:''}{task.priority?`${task.priority} priority · `:''}{task.locked?'Locked commitment':'Flexible'}</span>}</div><div className="hw-task-assignee"><TaskAssignment key={`${day}:${task.sourceIdentity}`} title={task.title} assignment={assignments[task.id]} preview={false} disabled={!online||stale||remote} onSave={(assignee,key,version)=>saveAssignment(task,assignee,key,version)}/></div><div className="hw-task-reminder">{data?.plan?.reminders.filter(r=>r.taskId===task.id).map((r,i)=><span key={i}>{r.channel} · {r.state}{r.start?` · ${r.start}–${r.end??"?"}`:""}{r.originPlanId&&r.originPlanId!==data?.plan?.id?" · earlier draft":""}</span>)}{!data?.plan?.reminders.some(r=>r.taskId===task.id)&&<span>Not armed</span>}</div></div>)}</div>:<div className="hw-empty"><h3>{data?.plan?'No tasks in this view':data?'A little room for your day.':'Your plan stays on your laptop.'}</h3><p>{data?'Create a draft in Secretary, then return here. No tasks have been invented.':'Connect the local Secretary service to see a saved plan.'}</p></div>}
    {data?.plan&&<SecretaryControls key={`${data.date}:${data.plan.id}`} snapshot={data} preview={false} enabled={online&&!stale&&!remote} remindersEnabled={hostWrites.reminders} run={sendSecretaryCommand} onComplete={receipt=>{setSecretaryNotice(receipt.action==="rebuild_plan"?`Secretary saved a local draft for ${receipt.date}. Existing reminder times stay unchanged until re-armed.`:"Secretary accepted the reminder request. The refreshed statuses below are authoritative.");setDay(receipt.date);setRefresh(value=>value+1);}}/>}<div className="hw-plan-foot"><span>{data?.plan?`Plan ${data.plan.id}`:'No saved draft selected'}{received?` · Fetched ${new Date(received).toLocaleTimeString('en-US',{timeZone:'Asia/Manila',hour:'2-digit',minute:'2-digit'})} Asia/Manila`:''}</span><span>Assignments stay local</span></div></section>
    <p>Secretary runs independently and delivers its own reminders.</p>
    {bridge?.outboxUnavailable&&<p role="status">Hub outbox status is unavailable. Review local bridge storage before retrying commands.</p>}
    {bridge?.catchupDeferred&&<p role="status">Missed-reminder summary deferred until 06:00 Manila time.</p>}
    {bridge?.state==='online'&&bridge.catchup&&<p role="status" key={bridge.catchup.id}>
      Secretary marked {bridge.catchup.count} scheduled {bridge.catchup.count===1?'task':'tasks'} with missed reminders during the disconnect.
    </p>}
    {!!bridge?.pending.length&&<ul aria-label="Secretary bridge outbox">{bridge.pending.map(item=><li key={item.key}>
      {item.action.replaceAll('_',' ')} · {item.date}{item.channel&&` · ${item.channel}`}{' '}
      {item.state==='review'?'Needs review in Secretary':item.state==='sending'?'Awaiting receipt':
        <button type="button" className="hw-secondary" disabled={resuming!==null||bridge.state!=='online'} onClick={()=>void resumeSecretaryCommand(item.key)}>Resume saved command</button>}
    </li>)}</ul>}
    <SecretaryReviewHandoff preview={false} remote={remote}/>
    {online&&hostWrites.outlook&&data?.plan&&<OutlookBatchApproval key={data.snapshotVersion} snapshot={data}/>}
  </>;
}
