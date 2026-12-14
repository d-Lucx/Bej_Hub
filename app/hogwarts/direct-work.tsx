'use client';

import React, { useState } from 'react';
import type { ProjectState, ProjectWorkspace } from '../../src/hogwarts/project-contracts.ts';
import type { OperatorSnapshot } from '../../src/hogwarts/operator-handler.ts';
import type { OfficeActivitySnapshot } from '../../src/hogwarts/office-activity.ts';
import type { OfficeMutation } from '../../src/components/hogwarts/castle-office-data.ts';
import { castlePortraits } from '../../src/components/hogwarts/character-roster.ts';
import { OfficeModal } from '../../src/components/hogwarts/OfficeModal.tsx';

const staff = castlePortraits.filter(p => ['dumbledore','hermione','harry','cedric','ron','mcgonagall'].includes(p.id));
const field = (form: FormData, key: string) => String(form.get(key) ?? '').trim();

export function instruction(project:ProjectWorkspace, assignee:string, message:string, taskId?:string) {
  const text = message.trim();
  if (!text || text.length > 2000 || !staff.some(p => p.id === assignee)) return null;
  if (taskId) {
    if (!project.tasks.some(t => t.id === taskId && t.coordination?.assignee === assignee)) return null;
    return {action:'add_task_comment', projectId:project.id, taskId, text};
  }
  return {action:'create_task', projectId:project.id, assignee, title:text.split(/\r?\n/)[0].slice(0,160),
    brief:text, acceptance:'Answer the request and report the outcome for owner review.'};
}

export function ProjectSelector({state,project,select}:{
  state:ProjectState|null; project?:ProjectWorkspace; select:(name:string)=>void;
}) {
  if (!state?.projects.length) return null;
  return <label className="direct-project">Active project
    <select value={project?.name} onChange={e=>select(e.target.value)}>
      {state.projects.map(p=><option key={p.id}>{p.name}</option>)}
    </select>
  </label>;
}

type FormProps = {busy:boolean; save:OfficeMutation; project?:ProjectWorkspace; revision:number};
export function CreateWork({kind,project,revision,save,busy,operator,select,close,notice}:FormProps & {
  kind:'project'|'task'; operator:OperatorSnapshot|null; select:(name:string)=>void; close:()=>void; notice:string;
}) {
  const creating = kind === 'project';
  return <OfficeModal title={creating?'New Project':'New Task'} onClose={close}>
    <form className="h4-form direct-create" onSubmit={async e=>{
      e.preventDefault();
      const form = new FormData(e.currentTarget);
      const name = field(form,'name');
      const body = creating ? {action:'create_project',name,repository:field(form,'repository'),
        goal:field(form,'goal') || undefined,firstTask:field(form,'firstTask') || undefined}
        : {action:'create_task',projectId:project?.id,title:name,brief:field(form,'brief') || name,
          assignee:field(form,'assignee') || undefined,acceptance:field(form,'acceptance') || 'Report the outcome for owner review.'};
      if (await save('projects',{...body,expectedRevision:revision})) {
        if (creating) select(name);
        close();
      }
    }}>
      {!creating && <p className="h4-eyebrow">{project?.name}</p>}
      <label>{creating?'Project Title':'Task Title'}<input name="name" required maxLength={creating?80:160}/></label>
      {creating ? <>
        <label>Local Workspace / Repo Path<input name="repository" maxLength={512} placeholder="Optional local folder"/></label>
        <label>Description / Goal<textarea name="goal" rows={3} maxLength={2000}/></label>
        <label>First task (optional)<input name="firstTask" maxLength={160}/></label>
      </> : <>
        <label>Assign to<select name="assignee"><option value="">Unassigned</option>
          {staff.map(p=>{
            const agent=operator?.roster.agents.find(a=>a.agentId===p.officeId);
            return <option key={p.id} value={p.id} disabled={!operator || (agent ? agent.status!=='active' : p.id!=='ron')}>{p.name}</option>;
          })}
        </select></label>
        <label>Instructions<textarea name="brief" maxLength={4000}/></label>
        <label>Done when<input name="acceptance" maxLength={2000}/></label>
      </>}
      <small>Saved locally. Files and live runs require separate approval.</small>
      {notice && <p role="status">{notice}</p>}
      <button disabled={busy || (!creating && !project)}>{creating?'Create project':'Create task'}</button>
    </form>
  </OfficeModal>;
}

export function DirectMessage({character,project,activity,save,busy,revision,create,selector}:FormProps & {
  character:string; activity?:OfficeActivitySnapshot|null; create:()=>void; selector:React.ReactNode;
}) {
  const [target,setTarget]=useState('');
  const [status,setStatus]=useState('');
  const person=staff.find(p=>p.id===character);
  if (!person) return null;
  const tasks=project?.tasks.filter(t=>t.coordination?.assignee===character) ?? [];
  const latest = (t:typeof tasks[number])=>Math.max(
    Date.parse(t.createdAt ?? '') || 0,
    Date.parse(t.triage?.comments?.at(-1)?.timestamp ?? '') || 0,
    Date.parse(t.development.at(-1)?.recordedAt ?? '') || 0,
    Date.parse(t.reviews.at(-1)?.recordedAt ?? '') || 0,
  );
  const selected=tasks.find(t=>t.id===target);
  return <section className="h4-inspector-card direct-chat">
    <h3>Talk to {person.name.split(' ')[0]}</h3>
    {selector}
    {!project ? <button onClick={create}>+ New Project</button> : <>
      <form className="h4-form" onSubmit={async e=>{
        e.preventDefault();
        const form=e.currentTarget;
        const command=instruction(project,character,field(new FormData(form),'message'),target);
        if (!command) {setStatus('Check the message and selected task.');return;}
        const ok=await save('projects',{...command,expectedRevision:revision});
        if (ok) (form.elements.namedItem('message') as HTMLTextAreaElement).value='';
        setStatus(!ok?'Could not confirm. Check the latest tasks before retrying.':target?'Message saved to this task.':'Queued in Ask Me for review.');
      }}>
        <select aria-label="Message destination" value={target} onChange={e=>{setTarget(e.target.value);setStatus('')}}>
          <option value="">Assign a new task</option>
          {tasks.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
        <textarea key={target} name="message" aria-label="Message or instruction" rows={3} required maxLength={2000} placeholder="Ask a question or describe the work…"/>
        <small>{target?'Adds a comment to this task.':'Queues a task for owner review. No automatic run.'}</small>
        <button disabled={busy || (!!target && !selected)}>Send / Assign</button>
        {status && <p role="status">{status}</p>}
      </form>
      <h4>Conversation &amp; activity</h4>
      <div className="direct-feed">
        {!tasks.length && <small>No messages in this project yet.</small>}
        {(selected?[selected]:tasks.slice().reverse().sort((a,b)=>latest(b)-latest(a)).slice(0,5)).map(t=>{
          const row=activity?.tasks.find(r=>r.projectId===project.id && r.taskId===t.id);
          const request=activity?.inbox.find(r=>r.projectId===project.id && r.taskId===t.id);
          return <article key={t.id}>
            <strong>{t.title}</strong> <small>{row?.status ?? t.status.replaceAll('_',' ')}</small>
            {t.brief!==t.title && <p>{t.brief}</p>}
            {t.triage?.comments?.slice(-5).map(c=><p key={c.id}><b>{c.sender==='owner'?'You':c.sender}</b> · {c.text}</p>)}
            {t.development.slice(-1).map(d=><p key={d.revision}>Development · {d.evidence}</p>)}
            {t.reviews.slice(-1).map(r=><p key={r.revision}>QA · {r.findings}</p>)}
            {request && <p>{request.context}</p>}
          </article>;
        })}
      </div>
    </>}
  </section>;
}
