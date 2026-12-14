'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import { ChartNoAxesCombined } from 'lucide-react';
import { applyProjectCommand, assertProjectIdentities, emptyProjects, ProjectCommand, ProjectError,selectImportedTask, type ProjectState, type ProjectMutation, type ProjectPayload, type ProjectTask } from '../../src/hogwarts/project-contracts';
import ExecutionControls from './execution-controls';
import PilotReviewPanel from './pilot-review-panel';
import TaskImport from './task-import';
import AttentionDesk from './attention-desk';
import TaskWorkControls from './task-work-controls';
import TaskCoordinationControls from './task-coordination-controls';
import TaskNativeEvidence from './task-native-evidence';
import DailyBriefing from './daily-briefing';
import { taskWorkState } from '../../src/hogwarts/task-work';
import { manilaDay, type SecretarySnapshot } from '../../src/hogwarts/contracts';
import type { AssignmentMap } from '../../src/hogwarts/assignment-contracts';

const ProjectAnalytics = dynamic(() => import('../../src/components/hogwarts/ProjectAnalytics'), {
 loading: () => <p role="status" className="hwv-muted">Loading project analytics…</p>,
});

function previewProjects(){
 const at='2026-11-16T00:00:00Z';
 let state=applyProjectCommand(emptyProjects(),{action:'create_project',name:'Bej Hub · sample',repository:'Example project',expectedRevision:0,idempotencyKey:'preview-project-key'},'000000000000000000000001',at);
 state=applyProjectCommand(state,{action:'create_task',projectId:state.projects[0].id,title:'Build the project workspace',brief:'Keep tasks and review records inside this project.',acceptance:'Switching projects shows only that project’s briefs.',expectedRevision:1,idempotencyKey:'preview-task-key'},'000000000000000000000002',at);
 state=applyProjectCommand(state,{action:'create_project',name:'Bej Secretary · sample',repository:'Synthetic project',expectedRevision:2,idempotencyKey:'preview-second-project'},'000000000000000000000003',at);
 state=applyProjectCommand(state,{action:'create_task',projectId:state.projects[1].id,title:'Review local planning changes',brief:'Synthetic example of a separate QA handoff.',acceptance:'Check source and reminder boundaries.',expectedRevision:3,idempotencyKey:'preview-second-task'},'000000000000000000000004',at);
 return applyProjectCommand(state,{action:'record_development',projectId:state.projects[1].id,taskId:state.projects[1].tasks[0].id,session:'synthetic-development-session',evidence:'Synthetic checks only; no service was changed.',expectedRevision:4,idempotencyKey:'preview-second-development'},'000000000000000000000004',at);
}
const labels:Record<ProjectTask['status'],string>={planned:'Planned',awaiting_qa:'Awaiting separate QA',changes_requested:'Changes requested',verified:'QA recorded · passed'};
const field=(form:HTMLFormElement,name:string)=>String(new FormData(form).get(name)??'');
export default function ProjectBoard({initialProject,initialTask,preview,sourceSnapshot=null,sourceReady=false,sourceAssignments={},day=manilaDay()}:{initialProject?:string;initialTask?:string;preview:boolean;sourceSnapshot?:SecretarySnapshot|null;sourceReady?:boolean;sourceAssignments?:AssignmentMap;day?:string}){
 const [state,setState]=useState<ProjectState>(()=>preview?previewProjects():emptyProjects());
 const [selected,setSelected]=useState(initialProject ?? '');const [busy,setBusy]=useState(false);const [loaded,setLoaded]=useState(preview);const [error,setError]=useState('');const [notice,setNotice]=useState('');
 const [pending,setPending]=useState<ProjectMutation|null>(null);
 const [target,setTarget]=useState<{projectId:string;taskId:string}|null>(initialProject && initialTask ? {projectId:initialProject,taskId:initialTask} : null);
 const [showAnalytics,setShowAnalytics]=useState(false);
 const alive=useRef(true);const saving=useRef(false);const errorBox=useRef<HTMLDivElement>(null);
 const project=state.projects.find(p=>p.id===selected)??state.projects[0];
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{if(error)errorBox.current?.focus();},[error]);
 useEffect(()=>{
  if(!target||!loaded)return;
  const item=document.getElementById(`hw-project-task-${target.projectId}-${target.taskId}`);
  if(item){item.scrollIntoView({block:'center',behavior:'auto'});item.focus({preventScroll:true});setTarget(null);}
 },[target,selected,loaded]);
 function acceptState(next:ProjectState){
  try{assertProjectIdentities(next);}
  catch(error){
   setState(emptyProjects());setLoaded(false);setSelected('');setTarget(null);setPending(null);setNotice('');
   throw error;
  }
  setState(next);setLoaded(true);
 }
 async function load(signal?:AbortSignal){
  if(preview)return;
  setBusy(true);setError('');
  try{const r=await fetch('/api/hogwarts/projects',{cache:'no-store',signal:signal??AbortSignal.timeout(8000)});const body=await r.json();
   if(!r.ok){if(r.status===401||r.status===403){if(alive.current){setState(emptyProjects());setPending(null);}}throw new Error(body.error||'Project workspaces could not be loaded.');}
   if(alive.current)acceptState(body?.state);
  }catch(e){if(alive.current&&(!signal?.aborted||signal.reason?.name==='TimeoutError')){setLoaded(false);setError(e instanceof Error?e.message:'Project connection is unavailable.');}}
  finally{if(alive.current&&(!signal?.aborted||signal.reason?.name==='TimeoutError'))setBusy(false);}
 }
 useEffect(()=>{if(preview)return;const controller=new AbortController();void load(AbortSignal.any([controller.signal,AbortSignal.timeout(8000)]));return()=>controller.abort();},[preview]); // remounted when changing modes
 async function save(command:ProjectMutation):Promise<boolean>{
  if(saving.current)return false;saving.current=true;setBusy(true);setError('');setNotice('');
  try{
   if(preview){
    if(command.action==='import_task'&&(!sourceReady||!sourceSnapshot))throw new ProjectError('Load a current saved plan before importing.');
    const imported=command.action==='import_task'?selectImportedTask(command.sourceRef,sourceSnapshot!):undefined;
    const next=applyProjectCommand(state,command,crypto.randomUUID().replaceAll('-','').slice(0,24),new Date().toISOString(),imported);setState(next);setPending(null);setNotice('Preview record updated. Nothing was saved to disk.');return true;
   }
   let r:Response;
   try{r=await fetch('/api/hogwarts/projects',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':command.idempotencyKey},body:JSON.stringify({...command,idempotencyKey:undefined}),signal:AbortSignal.timeout(8000)});}
   catch{throw new Error('Save result unknown. Retry the same save below before making another change.');}
   const body=await r.json();if(!alive.current)return false;
   if(!r.ok){
    if(r.status<500){setPending(null);if(r.status===401||r.status===403){setState(emptyProjects());setLoaded(false);}if(r.status===409){setLoaded(false);}}
    throw new Error(body.error||'Project save could not be confirmed. Retry the same save.');
   }
   acceptState(body?.state);setPending(null);setNotice(body.replayed?'Previous save confirmed.':'Project record saved locally. No agent was started.');return true;
  }catch(e){if(alive.current){if(preview&&e instanceof ProjectError)setPending(null);setError(e instanceof Error?e.message:'Project save failed.');}return false;}
  finally{saving.current=false;if(alive.current)setBusy(false);}
 }
 async function submit(payload:ProjectPayload){
  if(pending||busy||!loaded)return false;
  const command=ProjectCommand.safeParse({...payload,expectedRevision:state.revision,idempotencyKey:crypto.randomUUID()});
  if(!command.success){setError('Check the required fields and their limits.');return false;}
  setPending(command.data);return save(command.data);
 }
 async function createProject(event:FormEvent<HTMLFormElement>){event.preventDefault();const form=event.currentTarget;if(await submit({action:'create_project',name:field(form,'name'),repository:field(form,'repository')}))form.reset();}
 async function createTask(event:FormEvent<HTMLFormElement>){event.preventDefault();if(!project)return;const form=event.currentTarget;if(await submit({action:'create_task',projectId:project.id,title:field(form,'title'),brief:field(form,'brief'),acceptance:field(form,'acceptance')}))form.reset();}
 const disabled=busy||!loaded||!!pending;
 return <section className="hw-plan hw-projects" id="projects" aria-labelledby="projects-title" aria-busy={busy}>
  <div className="hw-section-bar"><div><p className="hw-eyebrow">DUMBLEDORE’S PROJECT REGISTER</p><h2 id="projects-title">Project workspaces</h2></div><span className="hw-pill">{preview?'SYNTHETIC PREVIEW':'LOCAL OWNER'}</span></div>
  <p className="hw-project-intro">Keep each project’s briefs and review records together. These are owner-entered records; agent execution is not enabled.</p>
  {error&&<div className="hw-alert" role="alert" tabIndex={-1} ref={errorBox}>{error}</div>}
  {notice&&<p role="status" className="hw-project-intro">{notice}</p>}
  {pending&&!busy&&<button className="hw-secondary" onClick={()=>void save(pending)}>Retry last save</button>}
  {!preview&&<div className="hw-project-reload"><button className="hw-text-button" disabled={busy} onClick={()=>void load()}>Refresh project records</button><a href="/hogwarts/connect">Connect owner</a></div>}
  {loaded&&<><DailyBriefing state={state} snapshot={sourceSnapshot} assignments={sourceAssignments} day={day} sourceReady={sourceReady} preview={preview} disabled={disabled} onOpen={(projectId,taskId)=>{setSelected(projectId);setTarget({projectId,taskId});setNotice('');}}/><AttentionDesk state={state} disabled={disabled} preview={preview} onOpen={(projectId,taskId)=>{setSelected(projectId);setTarget({projectId,taskId});setNotice('');}}/></>}
  <fieldset disabled={disabled} className="hw-project-fieldset"><legend className="hw-sr-only">Project actions</legend>
  <div className="hw-project-picker"><label>Selected project<select value={project?.id??''} onChange={e=>{setSelected(e.target.value);setNotice('');}}><option value="" disabled>Select a project</option>{state.projects.map(p=><option key={p.id} value={p.id}>{p.name} · {p.tasks.length} briefs</option>)}</select></label>
   <details className="hw-project-create"><summary>Create a project</summary><form onSubmit={createProject}><label>Project name<input name="name" required maxLength={80}/></label><label>Repository path (reference only)<input name="repository" maxLength={512} placeholder="C:\Projects\MyProject"/></label><p className="hw-fine">Saving a path does not open files or grant an agent access.</p><button className="hw-secondary" type="submit">Create workspace</button></form></details>
  </div>
  {project?<div key={project.id}>
   <div className="hw-project-scope"><h3>{project.name}</h3><p>{project.repository||'No repository reference added'}</p><small>Reserved knowledge scope: <code>{project.memoryScope}</code>. Vault access is not connected yet.</small></div>
   {loaded&&<details className="hwv-panel" open={showAnalytics} onToggle={event=>setShowAnalytics(event.currentTarget.open)}>
    <summary><ChartNoAxesCombined size={18} aria-hidden="true"/> Project analytics</summary>
    {showAnalytics&&<ProjectAnalytics workspace={project} preview={preview}/>}
   </details>}
   <details className="hw-project-create"><summary>Add a task brief</summary><form onSubmit={createTask}><label>Task title<input name="title" required maxLength={160}/></label><label>Scope and instructions<textarea name="brief" required maxLength={4000} rows={3}/></label><label>Acceptance criteria<textarea name="acceptance" required maxLength={2000} rows={2}/></label><button className="hw-secondary" type="submit">Save brief</button></form></details>
   <TaskImport projectId={project.id} snapshot={sourceSnapshot} ready={sourceReady} preview={preview} save={submit}/>
   <div className="hw-project-tasks">{project.tasks.length?project.tasks.map(task=><article key={task.id} id={`hw-project-task-${project.id}-${task.id}`} tabIndex={-1} className="hw-project-task"><div className="hw-section-bar"><h3>{task.title}</h3><span className="hw-pill">{labels[task.status]}</span></div><p>{task.brief}</p><p><strong>Acceptance:</strong> {task.acceptance}</p>
    {task.source&&<p className="hw-fine">Imported from Secretary · {task.source.date} · {task.source.category} · {task.source.minutes??'Unknown'} minutes. Local copy; source completion is not synchronized.</p>}
    <TaskWorkControls key={`${task.id}:${taskWorkState(task)}`} task={task} projectId={project.id} preview={preview} save={submit}/>
    <TaskCoordinationControls key={`coord:${task.id}:${state.revision}`} task={task} projectId={project.id} tasks={project.tasks} preview={preview} save={submit}/>
    {taskWorkState(task)==='open'?<>
     <ExecutionControls task={task} projectId={project.id} boardRevision={state.revision} preview={preview} save={submit}/>
     <details className="hw-project-create"><summary>{task.development.length?'Record a new development revision':'Record development handoff'}</summary><form onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;if(await submit({action:'record_development',projectId:project.id,taskId:task.id,session:field(form,'session'),evidence:field(form,'evidence')}))form.reset();}}><label>Development session reference<input name="session" required maxLength={200}/></label><label>Changes and verification evidence<textarea name="evidence" required maxLength={4000} rows={3}/></label><p className="hw-fine">A new revision returns this brief to QA and supersedes its current verification.</p><button className="hw-secondary" type="submit">Send record to QA</button></form></details>
    </>:<p className="hw-fine">Reopen this brief to record development, QA or a fresh execution approval. No live worker is connected.</p>}
    {taskWorkState(task)==='open'&&task.status==='awaiting_qa'&&<details className="hw-project-create"><summary>Record separate QA review</summary><form onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;if(await submit({action:'record_review',projectId:project.id,taskId:task.id,session:field(form,'session'),findings:field(form,'findings'),outcome:field(form,'outcome') as 'passed'|'changes_requested'}))form.reset();}}><label>QA session reference<input name="session" required maxLength={200}/></label><label>Findings and checks<textarea name="findings" required maxLength={4000} rows={3}/></label><label>Review outcome<select name="outcome"><option value="changes_requested">Changes requested</option><option value="passed">Passed acceptance criteria</option></select></label><p className="hw-fine">Use a separate session from development. Record sessions sequentially to respect the one-worker policy.</p><button className="hw-secondary" type="submit">Save QA review</button></form></details>}
    {(task.development.length>0||task.reviews.length>0)&&<details className="hw-project-history"><summary>Development and QA history</summary>{task.development.map(d=><div key={d.revision}><h4>Development revision {d.revision}</h4><p>{d.session} · {d.recordedAt}</p><p>{d.evidence}</p>{task.reviews.filter(r=>r.revision===d.revision).map((r,i)=><div key={i}><h4>QA · {r.outcome==='passed'?'Passed':'Changes requested'}</h4><p>{r.session} · {r.recordedAt}</p><p>{r.findings}</p></div>)}</div>)}</details>}
    {!preview&&<TaskNativeEvidence key={`${project.id}-${task.id}`} projectId={project.id} taskId={task.id}/>}
   </article>):<p className="hw-project-intro">No task briefs yet. Add the first bounded task for this project.</p>}</div>
  </div>:<p className="hw-project-intro">Create your first workspace to keep its task briefs and review history together.</p>}
  </fieldset>
  <PilotReviewPanel preview={preview} projectId={loaded?project?.id:undefined}/>
 </section>;
}
