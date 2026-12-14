'use client';
import { useEffect,useState } from 'react';
import dynamic from 'next/dynamic';
import { manilaDay,type SecretarySnapshot } from '../../src/hogwarts/contracts';
import type { Character } from './room';
import { snapshotAfterFailure,initialPreview } from '../../src/hogwarts/client-state';
import { mergeAssignments, type AssignmentMap, type AssignmentRecord, type AssignCommand } from '../../src/hogwarts/assignment-contracts';
import TaskAssignment from './task-assignment';
import { Glyph, OfficeNavigation } from './office-navigation';
import SecretaryControls from './secretary-controls';
import OutlookBatchApproval from './outlook-batch-approval';
import ProjectBoard from './project-board';
import SecretaryReviewHandoff from './secretary-review-handoff';
import { CharacterRoster } from '../../src/components/hogwarts/CharacterRoster';
import type { SecretaryCommandPayload, SecretaryReceipt } from '../../src/hogwarts/command-contracts';
import type { SecretaryBridgeView } from '../../src/hogwarts/secretary-status';
const Room=dynamic(()=>import('./room'),{ssr:false,loading:()=> <div className="hw-room-loading">Lighting the Great Hall…</div>});
const profiles:Record<Character,{name:string;role:string;initials:string;color:string;description:string;engine:string}>={
  dumbledore:{name:'Albus Dumbledore',role:'Headmaster · coordination',initials:'AD',color:'#c3a76c',description:'Highlights requested changes, separate QA handoffs and scope approvals across your saved projects. The attention desk uses known records; no AI briefing is running.',engine:'Saved-state coordination · no model'},
  mcgonagall:{name:'Minerva McGonagall',role:'Deputy Head · planning',initials:'MM',color:'#82a58a',description:'Your Bej Secretary persona. The separate Secretary service owns planning, calendar review and reminder delivery.',engine:'Local Ollama · managed by Secretary'},
  hermione:{name:'Hermione Granger',role:'Student · research',initials:'HG',color:'#ca9878',description:'The first specialist persona. Research tasks will include source-linked findings and uncertainties. Execution is not enabled in this increment.',engine:'Worker not configured'}
};
function fixture(day:string):SecretarySnapshot{return{version:1,secretaryInstanceId:'synthetic',snapshotVersion:'preview',observedAt:'2026-11-16T01:00:00Z',timezone:'Asia/Manila',date:day,sourceFreshness:'saved-plan-not-rescanned',vaultMatchesConfiguredOffice:true,plan:{id:'DEMO-PLAN',capacity:120,tasks:[{id:'r',sourceIdentity:'r',title:'Research the project requirements',category:'work',minutes:30,start:'09:00',end:'09:30',placement:'scheduled',sourceFingerprint:null,dueDate:day,priority:'high',locked:true},{id:'d',sourceIdentity:'d',title:'Implement the scoped project change',category:'work',minutes:30,start:'09:45',end:'10:15',placement:'scheduled',sourceFingerprint:null},{id:'q',sourceIdentity:'q',title:'Check acceptance criteria and edge cases',category:'work',minutes:30,start:null,end:null,placement:'unscheduled',sourceFingerprint:null}],reminders:[{taskId:'r',channel:'desktop',state:'pending'},{taskId:'d',channel:'discord',state:'pending'}]}};}

export default function HogwartsOffice({canReadRecords}:{canReadRecords:boolean}){
  const [assignments,setAssignments]=useState<AssignmentMap>({});
  const [previewAssignments,setPreviewAssignments]=useState<AssignmentMap>({});
  const [assignmentNotice,setAssignmentNotice]=useState('');
  const [secretaryNotice,setSecretaryNotice]=useState('');
  const [bridge,setBridge]=useState<SecretaryBridgeView|null>(null);
  const [runner,setRunner]=useState('unknown');
  const [hostWrites,setHostWrites]=useState({outlook:false,reminders:false});
  const [resuming,setResuming]=useState<string|null>(null);
  const[preview,setPreview]=useState(true);const[previewState,setPreviewState]=useState('connected');const[selected,setSelected]=useState<Character>('dumbledore');const[day,setDay]=useState(manilaDay());const[snapshot,setSnapshot]=useState<SecretarySnapshot|null>(null);const[error,setError]=useState('');const[needsOwner,setNeedsOwner]=useState(false);const[received,setReceived]=useState('');const[loading,setLoading]=useState(false);const[remote,setRemote]=useState(false);const[refresh,setRefresh]=useState(0);const[filter,setFilter]=useState('all');const[taskQuery,setTaskQuery]=useState('');const[motion,setMotion]=useState(true);const[hallZoom,setHallZoom]=useState<'1x'|'1.35x'>('1x');const[showRooms,setShowRooms]=useState(false);
  useEffect(()=>{const initial=initialPreview(window.location.search);setPreview(initial.preview);setPreviewState(initial.state);},[]);
  useEffect(()=>{setPreviewAssignments({});setAssignmentNotice('');},[preview,day]);
  useEffect(()=>{
    if(preview)return;
    if(!canReadRecords){setNeedsOwner(true);return;}
    let alive=true;let timer:ReturnType<typeof setTimeout>;let controller:AbortController;
    // Cache belongs to the selected date only; a failed date change cannot show yesterday as today.
    setSnapshot(null);setAssignments({});setReceived('');setError('');setNeedsOwner(false);
    const poll=async()=>{controller=new AbortController();if(alive)setLoading(true);try{
      const response=await fetch(`/api/hogwarts/today?date=${day}`,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(7000)])});const body=await response.json();
      if(alive){
        setBridge(body.bridge??null);
        setRunner(body.runner??'unknown');
        if(body.bridge?.lastContact)setReceived(body.bridge.lastContact);
        if(response.status===401||response.status===403){setNeedsOwner(true);setSnapshot(previous=>snapshotAfterFailure(previous,'',response.status).snapshot);setAssignments({});setReceived('');}
      }
      if(!response.ok)throw new Error(body.error||'Secretary connection is unavailable.');
      if(body.mode==='local'&&!body.snapshot){
        if(alive){setNeedsOwner(false);setHostWrites({outlook:false,reminders:false});}
        throw new Error(body.message||'Secretary connection is unavailable.');
      }
      if(alive){setRemote(body.mode==='remote');setSnapshot(body.snapshot);setAssignments(previous=>mergeAssignments(previous,body.assignments??{},body.snapshot));setError(body.mode==='remote'?body.message:'');setNeedsOwner(false);setReceived(body.receivedAt??'');setHostWrites({outlook:body.outlookEnabled===true,reminders:body.reminderActionsEnabled===true});}
    }catch(e){if(alive)setError(e instanceof Error?e.message:'The local service could not be reached.');}finally{if(alive){setLoading(false);timer=setTimeout(()=>{if(!document.hidden)void poll();else timer=setTimeout(poll,15000);},15000);}}};
    void poll();return()=>{alive=false;clearTimeout(timer);controller?.abort();};
  },[preview,day,refresh,canReadRecords]);
  const sample=fixture(day);if(previewState==='empty')sample.plan=null;
  const data=preview?(previewState==='offline'?null:sample):snapshot;
  const stale=preview?previewState==='stale':!!error&&!!snapshot;
  const online=preview?previewState==='connected'||previewState==='empty':!!snapshot&&!error;
  const tasks=data?.plan?.tasks??[];const normalizedQuery=taskQuery.trim().toLowerCase();const shown=tasks.filter(t=>(filter==='all'||t.placement===filter)&&(!normalizedQuery||t.title.toLowerCase().includes(normalizedQuery)));const profile=profiles[selected];
  const currentAssignments=preview?previewAssignments:assignments;
  async function sendSecretaryCommand(command:SecretaryCommandPayload|{action:'resume_pending'},key:string):Promise<SecretaryReceipt>{
    if(preview&&command.action!=='resume_pending'){
      const common={version:1 as const,planId:command.planId,date:command.date,replayed:false};
      if(command.action==='rebuild_plan')return {...common,action:command.action,date:command.targetDate,scheduledMinutes:60,unscheduledCount:1};
      return command.action==='arm_reminders'?{...common,action:command.action,channel:command.channel,armed:2}:{...common,action:command.action,channel:command.channel,canceled:2};
    }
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
    if(preview){
      const saved:AssignmentRecord={taskKey:`preview-${task.sourceIdentity}`,secretaryInstanceId:data.secretaryInstanceId,sourceIdentity:task.sourceIdentity,assignee,version:expectedVersion+1,updatedAt:new Date().toISOString(),execution:'unavailable'};
      setPreviewAssignments(previous=>({...previous,[task.id]:saved}));return saved;
    }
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
  const scheduled=tasks.filter(t=>t.placement==='scheduled');const minutes=scheduled.reduce((sum,t)=>sum+(t.minutes??0),0);const unplaced=tasks.filter(t=>t.placement==='unscheduled').length;const pending=data?.plan?.reminders.filter(r=>r.state==='pending').length??0;
  return <div className="hw-app">
    <a className="hw-skip" href="#hw-main">Skip to your plan</a>
    <OfficeNavigation />
    <div className="hw-main-wrap"><header className="hw-topbar"><span>THE CASTLE <span className="hw-slash">/</span> <strong>GREAT HALL</strong> <span className="hw-slash">/</span> <a href="/hogwarts/operator">OPERATOR</a> <span className="hw-slash">/</span> <a href="/hogwarts/research">APPROVALS</a></span><div className="hw-topbar-actions"><span className="hw-owner-label">OWNER ONLY</span><span className="hw-owner-avatar">B</span></div></header>
    <main id="hw-main" className="hw-main"><div className="hw-page-heading"><div><p className="hw-eyebrow">A LITTLE MAGIC. A CLEARER DAY.</p><h1>Good work begins here.</h1><p>Your plan, your team, and the decisions that need you.</p></div><div className="hw-control-buttons"><a className="hw-secondary" href="/hogwarts/connect">Connect Secretary</a> <a className="hw-secondary" href="/hogwarts/operator">Operator console</a> <a className="hw-primary" href="/hogwarts/research">Research launch <Glyph kind="arrow"/></a></div></div>
    <div className={`hw-mode-banner ${preview?'is-preview':''}`} role="status"><span><span className="hw-state-dot"/>{preview?<><b>Preview</b> · synthetic tasks · no agents running</>:<><b>{remote?'Remote status view':'Local office'}</b> · saved plan with local assignments</>}</span><button className="hw-text-button" onClick={()=>{setPreview(!preview);setError('');setNeedsOwner(false);setRemote(false);}}>{preview?'Use live plan':'Return to preview'} <span aria-hidden="true">↗</span></button></div>
    {preview&&<div className="hw-preview-controls"><label htmlFor="preview-state">Preview state</label><select id="preview-state" value={previewState} onChange={e=>setPreviewState(e.target.value)}><option value="connected">Connected sample</option><option value="empty">No saved plan</option><option value="stale">Stale saved screen</option><option value="offline">Laptop unavailable</option></select><span>No service calls or messages are sent.</span></div>}
    {!preview&&error&&<div className="hw-alert" role="alert"><div><b>{needsOwner?'Connect your owner session':stale?'Connection lost · showing stale plan':remote?'Laptop connection not configured':'Secretary unavailable'}</b><p>{error}</p></div>{needsOwner?<a className="hw-secondary" href="/hogwarts/connect">Connect owner</a>:<button className="hw-secondary" onClick={()=>setRefresh(v=>v+1)}>Retry connection</button>}</div>}
    {data&&!data.vaultMatchesConfiguredOffice&&<div className="hw-alert" role="status"><div><b>Secretary's vault needs reconciliation</b><p>Its current vault differs from your chosen Bej Hub vault. No notes or settings have been moved.</p></div></div>}
    <div className="hw-overview"><div><span className="hw-metric-label">ON YOUR PLAN</span><strong>{data?tasks.length:'—'} <small>tasks</small></strong><span>{data?`${unplaced} waiting for space`:'Waiting for a saved plan'}</span></div><div><span className="hw-metric-label">SCHEDULED TIME</span><strong>{data?minutes:'—'} <small>minutes</small></strong><span>Capacity stays with Secretary</span></div><div><span className="hw-metric-label">REMINDERS</span><strong>{data?pending:'—'} <small>pending</small></strong><span>Delivered by Secretary</span></div><div><span className="hw-metric-label">EXECUTION</span><strong className="hw-execution">Not enabled</strong><span>No live runtime connected</span></div></div>
    <div className="hw-workspace"><section className="hw-hall" id="hall" aria-labelledby="hall-title"><div className="hw-section-bar"><div><span className="hw-eyebrow">ROOM 01</span><h2 id="hall-title">The Great Hall</h2></div><a className="hw-text-button" href={preview?"/hogwarts?castle=walk":"/hogwarts?mode=live&castle=walk"}>Explore the castle</a></div><div className={hallZoom==='1.35x'?'hw-room-zoomed':undefined}><Room selected={selected} motion={motion}/></div><div className="hw-room-toolbar"><span>Choose a character to open their profile.</span><div className="hw-control-buttons"><button className="hw-text-button" aria-pressed={hallZoom==='1.35x'} onClick={()=>setHallZoom(z=>z==='1x'?'1.35x':'1x')}>{hallZoom==='1x'?'Zoom 1.35×':'Reset zoom'}</button><button className="hw-text-button" aria-expanded={showRooms} onClick={()=>setShowRooms(v=>!v)}>{showRooms?'Hide rooms':'Castle rooms'}</button><button className="hw-text-button" aria-pressed={!motion} onClick={()=>setMotion(v=>!v)}>{motion?'Pause ambient motion':'Resume ambient motion'}</button></div></div>{showRooms&&<div className="hw-room-directory" role="region" aria-label="Hogwarts castle rooms"><a href="#hall">Great Hall · Overview</a><a href="#plan">Planning Desk · Today</a><a href="/hogwarts/rooms#rooms-headmaster-heading">Headmaster&apos;s Office</a><a href="/hogwarts/operator#op-roster-heading">Agents &amp; Profiles</a><a href="/hogwarts/operator#op-trophy-heading">Trophy Room · Runs</a><a href="/hogwarts/operator#op-library-heading">Library · Vault &amp; Heartbeat</a><a href="/hogwarts/operator#op-hospital-heading">Hospital Wing · Diagnostics</a><a href="/hogwarts/operator#op-requirement-heading">Room of Requirement · TTL Teams</a><a href="/hogwarts/research">Ravenclaw / Approvals</a><a href="/hogwarts/rooms">All Castle Rooms</a></div>}<div className="hw-character-list" id="team" role="group" aria-label="Select an agent">{(Object.entries(profiles) as [Character,typeof profile][]).map(([id,p])=><button key={id} aria-pressed={selected===id} onClick={()=>setSelected(id)}><span className="hw-mini-portrait" style={{'--portrait-color':p.color} as React.CSSProperties}>{p.initials}</span><span>{p.name.split(' ').slice(-1)}<small>{id==='dumbledore'?'Headmaster':id==='mcgonagall'?'Planning':'Research'}</small></span><i/></button>)}</div></section>
    <aside className="hw-inspector" aria-live="polite"><div className="hw-section-bar"><span className="hw-eyebrow">YOUR TEAM</span><span className="hw-pill">PROFILE</span></div><div className={`hw-portrait hw-portrait-${selected}`}><div className="hw-portrait-stars"/><span style={{'--portrait-color':profile.color} as React.CSSProperties}>{profile.initials}</span><Glyph kind="spark"/></div><h2>{profile.name}</h2><p className="hw-role">{profile.role}</p><span className="hw-status-label"><i/> {selected==='mcgonagall'?(online?'Saved plan available':'Connection needed'):'Not running'}</span><p className="hw-profile-copy">{profile.description}</p><dl><div><dt>Engine</dt><dd>{profile.engine}</dd></div><div><dt>Authority</dt><dd>Owner-approved scope only</dd></div></dl><a className="hw-secondary" href={selected==='mcgonagall'?preview||remote?'#connections':'http://127.0.0.1:8766/':'#plan'}>{selected==='mcgonagall'?preview||remote?'Secretary connection details':'Open local Secretary':'View the day’s plan'}<Glyph kind="arrow"/></a>{selected==='mcgonagall'&&<p className="hw-fine">Open the authenticated Secretary workspace from its tray if sign-in is required.</p>}</aside></div>
    {secretaryNotice&&<div className="hw-alert" role="status">{secretaryNotice}</div>}{assignmentNotice&&<div className="hw-alert" role="status">{assignmentNotice}</div>}<section className="hw-plan" id="plan" aria-labelledby="plan-title"><div className="hw-section-bar hw-plan-heading"><div><p className="hw-eyebrow">ONE DAY AT A TIME</p><h2 id="plan-title">Today's plan</h2></div><label className="hw-date-label">Plan date <input type="date" value={day} onChange={e=>{if(e.target.value)setDay(e.target.value);}}/><span>Asia/Manila</span></label></div><div className="hw-plan-tools"><div role="group" aria-label="Filter task placement">{[['all','All tasks'],['scheduled','Scheduled'],['unscheduled','Unplaced']].map(([value,label])=><button key={value} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{label}</button>)}</div><label className="hw-date-label">Search <input type="search" value={taskQuery} placeholder="Filter tasks…" onChange={e=>setTaskQuery(e.target.value)}/></label><span>{stale?'Stale · last saved screen':data?'Saved plan · sources not rescanned':loading?'Connecting…':'No plan available'}</span></div>
    {shown.length?<div className="hw-task-table"><div className="hw-table-head"><span>TIME</span><span>TASK</span><span>ASSIGNEE</span><span>REMINDER</span></div>{shown.map(task=><div className="hw-task-row" key={task.id}><div className="hw-task-time">{task.start??'Unplaced'}<small>{task.end?`to ${task.end}`:`${task.minutes??'Unknown'} min`}</small></div><div className="hw-task-name"><strong>{task.title}</strong><span>{task.category==='personal'?'Personal':'Work'} <i>·</i> {task.minutes??'Unknown'} min</span>{(task.dueDate||task.priority||task.locked)&&<span>{task.dueDate?`Due ${task.dueDate} · `:''}{task.priority?`${task.priority} priority · `:''}{task.locked?'Locked commitment':'Flexible'}</span>}</div><div className="hw-task-assignee"><TaskAssignment key={`${preview}:${day}:${task.sourceIdentity}`} title={task.title} assignment={currentAssignments[task.id]} preview={preview} disabled={!online||stale||remote} onSave={(assignee,key,version)=>saveAssignment(task,assignee,key,version)}/></div><div className="hw-task-reminder">{data?.plan?.reminders.filter(r=>r.taskId===task.id).map((r,i)=><span key={i}>{r.channel} · {r.state}{r.start?` · ${r.start}–${r.end??"?"}`:""}{r.originPlanId&&r.originPlanId!==data?.plan?.id?" · earlier draft":""}</span>)}{!data?.plan?.reminders.some(r=>r.taskId===task.id)&&<span>Not armed</span>}</div></div>)}</div>:<div className="hw-empty"><Glyph kind="book"/><h3>{data?.plan?'No tasks in this view':data?'A little room for your day.':'Your plan stays on your laptop.'}</h3><p>{data?'Create a draft in Secretary, then return here. No tasks have been invented.':'Connect the local Secretary service to see a saved plan. You can explore the preview in the meantime.'}</p></div>}
    {data?.plan&&<SecretaryControls key={`${preview}:${data.date}:${data.plan.id}`} snapshot={data} preview={preview} enabled={online&&!stale&&!remote} remindersEnabled={preview||hostWrites.reminders} run={sendSecretaryCommand} onComplete={receipt=>{if(!preview){setSecretaryNotice(receipt.action==="rebuild_plan"?`Secretary saved a local draft for ${receipt.date}. Existing reminder times stay unchanged until re-armed.`:"Secretary accepted the reminder request. The refreshed statuses below are authoritative.");setDay(receipt.date);setRefresh(value=>value+1);}}}/>}<div className="hw-plan-foot"><span>{preview?'Synthetic preview':data?.plan?`Plan ${data.plan.id}`:'No saved draft selected'}{received&&!preview?` · Fetched ${new Date(received).toLocaleTimeString('en-US',{timeZone:'Asia/Manila',hour:'2-digit',minute:'2-digit'})} Asia/Manila`:''}</span><span>Assignments stay local</span></div></section>
    <section className="hw-connections" id="connections"><div><Glyph kind="link"/><h2>Connection desk</h2></div><dl>
      <div><dt>Hub</dt><dd>{preview?'Preview mode':'Web interface available'}</dd></div>
      <div><dt>Secretary</dt><dd>{preview?`${previewState} · simulated`:bridge?.state==='online'?'Authenticated snapshot received':stale?'Disconnected · stale view':bridge?.state??'Not connected'}
        {!preview&&bridge?.lastContact&&<small> · Last contact <time dateTime={bridge.lastContact}>{new Date(bridge.lastContact).toLocaleString('en-US',{timeZone:'Asia/Manila'})} Manila</time></small>}</dd></div>
      <div><dt>Codex runner</dt><dd>{preview?'Preview mode':runner}</dd></div><div><dt>Availability</dt><dd>Unknown · Secretary calendar details stay local</dd></div>
    </dl><p>Secretary runs independently and delivers its own reminders.</p>
    {!preview&&!needsOwner&&bridge?.outboxUnavailable&&<p role="status">Hub outbox status is unavailable. Review local bridge storage before retrying commands.</p>}
    {!preview&&!needsOwner&&bridge?.catchupDeferred&&<p role="status">Missed-reminder summary deferred until 06:00 Manila time.</p>}
    {!preview&&!needsOwner&&bridge?.state==='online'&&bridge.catchup&&<p role="status" key={bridge.catchup.id}>
      Secretary marked {bridge.catchup.count} scheduled {bridge.catchup.count===1?'task':'tasks'} with missed reminders during the disconnect.
    </p>}
    {!preview&&!needsOwner&&!!bridge?.pending.length&&<ul aria-label="Secretary bridge outbox">{bridge.pending.map(item=><li key={item.key}>
      {item.action.replaceAll('_',' ')} · {item.date}{item.channel&&` · ${item.channel}`}{' '}
      {item.state==='review'?'Needs review in Secretary':item.state==='sending'?'Awaiting receipt':
        <button type="button" className="hw-secondary" disabled={resuming!==null||bridge.state!=='online'} onClick={()=>void resumeSecretaryCommand(item.key)}>Resume saved command</button>}
    </li>)}</ul>}
    </section>
    <CharacterRoster reducedMotion={!motion}/>
    {(preview||canReadRecords)&&<SecretaryReviewHandoff preview={preview} remote={remote}/>}
    {!preview&&online&&hostWrites.outlook&&data?.plan&&<OutlookBatchApproval key={data.snapshotVersion} snapshot={data}/>}
    {(preview||canReadRecords)&&<ProjectBoard key={preview?'preview-projects':'local-projects'} preview={preview} sourceSnapshot={data} sourceReady={online&&!stale&&!remote} sourceAssignments={currentAssignments} day={day}/> }
    <footer className="hw-footer"><span>BEJ HUB <i>✦</i> YOUR PRIVATE AI OFFICE</span><span>A clear plan. A little magic.</span></footer></main></div>
  </div>;
}
