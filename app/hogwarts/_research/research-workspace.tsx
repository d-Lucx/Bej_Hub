'use client';

import {useState} from 'react';
import LaunchDecisionPanel from '../launch-decision-panel';
import ResearchHandoffPanel from './research-handoff-panel';

export default function ResearchWorkspace({projects}:{projects:{id:string;name:string}[]}){
 const [selected,setSelected]=useState(projects.length===1?projects[0].id:'');
 return <>
  <label className="hw-date-label">Project <select value={selected} onChange={event=>setSelected(event.target.value)}>
   <option value="" disabled>Choose a saved project</option>
   {projects.map(project=><option key={project.id} value={project.id}>{project.name}</option>)}
  </select></label>
  {selected&&<div key={selected}>
   <ResearchHandoffPanel projectId={selected}/>
   <LaunchDecisionPanel projectId={selected}/>
  </div>}
 </>;
}
