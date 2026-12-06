'use client';
import { useState,type FormEvent } from 'react';
import type { SecretarySnapshot } from '../../src/hogwarts/contracts';
import type { ProjectPayload } from '../../src/hogwarts/project-contracts';

export default function TaskImport({projectId,snapshot,ready,preview,save}:{projectId:string;snapshot:SecretarySnapshot|null;ready:boolean;preview:boolean;save:(payload:ProjectPayload)=>Promise<boolean>}){
 const [error,setError]=useState('');
 const enabled=ready&&!!snapshot?.plan&&snapshot.vaultMatchesConfiguredOffice&&snapshot.plan.tasks.length>0;
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!enabled||!snapshot?.plan)return;
  const form=event.currentTarget;const values=new FormData(form);const task=snapshot.plan.tasks.find(t=>t.id===values.get('task'));
  if(!task){setError('Select a task from the current saved plan.');return;}
  setError('');
  if(await save({action:'import_task',projectId,sourceRef:{secretaryInstanceId:snapshot.secretaryInstanceId,snapshotVersion:snapshot.snapshotVersion,date:snapshot.date,taskId:task.id,sourceIdentity:task.sourceIdentity},brief:String(values.get('brief')??''),acceptance:String(values.get('acceptance')??'')}))form.reset();
 }
 return <details className="hw-project-create"><summary>Import a Secretary task</summary>
  <p className="hw-fine">Copy one selected saved-task title and estimate into this project. Add its scope and acceptance criteria below. Source notes, reminders and the saved plan stay unchanged. No agent starts.</p>
  {!enabled&&<p className="hw-project-intro" role="status">{snapshot&&!snapshot.vaultMatchesConfiguredOffice?'Reconcile Secretary’s vault before importing.':'Load a current saved plan with tasks above to enable import. Manual briefs remain available.'}</p>}
  <fieldset className="hw-project-fieldset" disabled={!enabled}><legend className="hw-sr-only">Secretary task import</legend><form onSubmit={submit}>
   <label>Secretary saved task<select name="task" required defaultValue=""><option value="" disabled>Select a saved task</option>{snapshot?.plan?.tasks.map(task=><option key={task.id} value={task.id}>{task.title}</option>)}</select></label>
   <label>Import instructions<textarea name="brief" required rows={3} maxLength={4000}/></label>
   <label>Import acceptance criteria<textarea name="acceptance" required rows={2} maxLength={2000}/></label>
   {error&&<p className="hw-policy-error" role="alert">{error}</p>}
   <p className="hw-fine">{snapshot?`Saved plan date: ${snapshot.date} · Asia/Manila. `:''}This is a point-in-time copy. Later plan edits do not update this brief or mark it completed.</p>
   <button className="hw-secondary" type="submit">{preview?'Preview task import':'Import selected task into this project'}</button>
  </form></fieldset>
 </details>;
}
