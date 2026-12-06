import {headers} from 'next/headers';
import {hostedOffice} from '../../../src/hogwarts/connection';
import {trustedLocal} from '../../../src/hogwarts/local-owner';
import {privateLaunchOwnerAccess} from '../../../src/hogwarts/codex-launch-operator';
import {readProjects} from '../../../src/hogwarts/projects';
import {readOwnerDevelopmentInbox} from '../../../src/hogwarts/development-inbox';
import {readOwnerWorkerRecovery,readOwnerWorkerStopStatus} from '../../../src/hogwarts/run-status';
import {observeWorkerAdmission} from '../../../src/hogwarts/worker-admission';
import ResearchWorkspace from './research-workspace';

export const dynamic='force-dynamic';
export const runtime='nodejs';
export const metadata={title:'Research launch · Bej Hub'};

async function researchContent(){
 const request=new Request('http://127.0.0.1:3000/hogwarts/research',{headers:await headers()});
 if(hostedOffice()||!trustedLocal(request)){
  return <p>Research approvals are available in the local Hub on the laptop.</p>;
 }
 const reconnect=<><p>Connect your local owner session to see your saved projects.</p><a className="hw-secondary" href="/hogwarts/connect?next=research">Connect owner</a></>;
 if(!await privateLaunchOwnerAccess(request))return reconnect;
 try{
  const [{projects},recoveryMessage,inbox,stopMessage]=await Promise.all([
   readProjects(),readOwnerWorkerRecovery(),readOwnerDevelopmentInbox(),readOwnerWorkerStopStatus(),
  ]);
  if(!await privateLaunchOwnerAccess(request))return reconnect;
  const {state}=observeWorkerAdmission();
  const admissionMessage={
   open:'Worker admission is open.',
   paused:'Worker admission is paused. New runs require a local operator to resume admission.',
   unavailable:'Worker admission status is unavailable. Check the local run-status command before starting research.',
  }[state];
  return <>
   <p>{admissionMessage}</p>
   <p>{recoveryMessage}</p>
   {stopMessage && <p>{stopMessage}</p>}
   <section aria-labelledby="development-inbox-title">
    <h2 id="development-inbox-title">Development review inbox</h2>
    {inbox === null ? <p>The Development review inbox is unavailable.</p> : inbox.length === 0 ?
     <p>No Research handoffs are recorded.</p> :
     <ul>{inbox.map(({sourceEventRevision,acknowledged}) => <li key={sourceEventRevision}>
      Research event {sourceEventRevision} · {acknowledged ? 'Acknowledged' : 'Awaiting acknowledgment'}
     </li>)}</ul>}
   </section>
   {projects.length ? <ResearchWorkspace projects={projects.map(({id,name})=>({id,name}))}/> :
    <p>There are no saved projects to review. <a className="hw-text-button" href="/hogwarts?mode=live#projects">Open project workspaces</a></p>}
  </>;
 }catch{
  return <><p role="alert">Saved projects could not be loaded.</p><a className="hw-secondary" href="/hogwarts/research">Retry</a></>;
 }
}

export default async function ResearchPage(){
 return <main className="hw-main">
  <a href="/hogwarts?mode=live" className="hw-back">← Back to the Great Hall</a>
  <div className="hw-page-heading"><div><h1>Research launch</h1><p>Review the saved project and decide whether to approve Codex research.</p></div><div className="hw-control-buttons"><a className="hw-secondary" href="/hogwarts/operator">Operator console</a></div></div>
  <div className="hw-connect-card">{await researchContent()}</div>
 </main>;
}
