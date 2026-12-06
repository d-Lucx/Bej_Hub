import { once } from 'node:events';
import { readRecoveryGuidance, readRunStatus, readRunStatusWithWorker, readRunWorkerInspection, readWorkerStopReview, redactRunEvents, watchRunStatus } from '../src/hogwarts/run-status.ts';
import { readTaskLedgerSnapshot, readTaskRunEvidence } from '../src/hogwarts/task-run-evidence.ts';
import { readHistoricalEvidence } from '../src/hogwarts/historical-evidence.ts';
import { reviewQueueTask } from '../src/hogwarts/queue-review.ts';
import { projectQueueIntentStatus, readQueueIntents, recordQueueIntent, withdrawQueueIntent } from '../src/hogwarts/queue-intents.ts';
import { applyWorkerAdmission, observeWorkerAdmission, readWorkerAdmission, reviewWorkerAdmission } from '../src/hogwarts/worker-admission.ts';
import { acknowledgeRunEvent, readPendingRunEvents, reviewRunEventAcknowledgment } from '../src/hogwarts/run-outbox.ts';
import { readWorkerStopStatus, recordWorkerStopRequest } from '../src/hogwarts/worker-stop.ts';
import { acknowledgeDevelopmentInboxReceipt, readDevelopmentInbox, recordDevelopmentHandoff, reviewDevelopmentHandoff,
 reviewDevelopmentInboxAcknowledgment } from '../src/hogwarts/development-inbox.ts';
import { acknowledgeQaInboxReceipt, readQaInbox, recordQaHandoff, reviewQaHandoff,
 reviewQaInboxAcknowledgment } from '../src/hogwarts/agent-inbox.ts';

function positiveRevision(value:string){
 const revision=Number(value);
 if(!/^[1-9]\d*$/.test(value)||!Number.isSafeInteger(revision))throw Error('Use a positive integer revision.');
 return revision;
}

const args=process.argv.slice(2);
if(args.length===0){
 console.log(JSON.stringify(await readRunStatus(),null,2));
}else if(args.length===1&&args[0]==='--inspect-worker'){
 console.log(JSON.stringify({...await readRunWorkerInspection(),admission:observeWorkerAdmission()},null,2));
}else if(args.length===1&&args[0]==='--review-recovery'){
 console.log(JSON.stringify(await readRecoveryGuidance(),null,2));
}else if(args.length===1&&args[0]==='--review-emergency-stop'){
 console.log(JSON.stringify(await readWorkerStopReview(),null,2));
}else if(args.length===4&&args[0]==='--request-emergency-stop'){
 console.log(JSON.stringify(await recordWorkerStopRequest({runId:args[1],fence:positiveRevision(args[2]),digest:args[3]},readWorkerStopReview),null,2));
}else if(args.length===3&&args[0]==='--emergency-stop-status'){
 console.log(JSON.stringify(readWorkerStopStatus({runId:args[1],fence:positiveRevision(args[2])}),null,2));
}else if(args[0]==='--pending-outbox'&&args.length<=2){
 console.log(JSON.stringify(await readPendingRunEvents(args.length===2?positiveRevision(args[1]):0),null,2));
}else if(args.length===2&&args[0]==='--review-outbox'){
 console.log(JSON.stringify(await reviewRunEventAcknowledgment(positiveRevision(args[1])),null,2));
}else if(args.length===4&&args[0]==='--ack-outbox'){
 console.log(JSON.stringify(await acknowledgeRunEvent(positiveRevision(args[1]),positiveRevision(args[2]),args[3]),null,2));
}else if(args.length===1&&args[0]==='--development-inbox'){
 console.log(JSON.stringify(await readDevelopmentInbox(),null,2));
}else if(args.length===2&&args[0]==='--review-development-handoff'){
 console.log(JSON.stringify(await reviewDevelopmentHandoff(positiveRevision(args[1])),null,2));
}else if(args.length===3&&args[0]==='--record-development-handoff'){
 console.log(JSON.stringify(await recordDevelopmentHandoff(positiveRevision(args[1]),args[2]),null,2));
}else if(args.length===2&&args[0]==='--review-development-inbox-ack'){
 const selection=/^[a-f0-9]{64}$/.test(args[1])?args[1]:positiveRevision(args[1]);
 console.log(JSON.stringify(await reviewDevelopmentInboxAcknowledgment(selection),null,2));
}else if(args.length===3&&args[0]==='--ack-development-inbox'){
 console.log(JSON.stringify(await acknowledgeDevelopmentInboxReceipt(args[1],args[2]),null,2));
}else if(args.length===1&&args[0]==='--qa-inbox'){
 console.log(JSON.stringify(await readQaInbox(),null,2));
}else if(args.length===2&&args[0]==='--review-qa-handoff'){
 console.log(JSON.stringify(await reviewQaHandoff(positiveRevision(args[1])),null,2));
}else if(args.length===3&&args[0]==='--record-qa-handoff'){
 console.log(JSON.stringify(await recordQaHandoff(positiveRevision(args[1]),args[2]),null,2));
}else if(args.length===2&&args[0]==='--review-qa-inbox-ack'){
 const selection=/^[a-f0-9]{64}$/.test(args[1])?args[1]:positiveRevision(args[1]);
 console.log(JSON.stringify(await reviewQaInboxAcknowledgment(selection),null,2));
}else if(args.length===3&&args[0]==='--ack-qa-inbox'){
 console.log(JSON.stringify(await acknowledgeQaInboxReceipt(args[1],args[2]),null,2));
}else if(args[0]==='--worker-admission'&&args.length<=3){
 const result=args.length===1?readWorkerAdmission():args.length===2?reviewWorkerAdmission(args[1]):await applyWorkerAdmission(args[1],args[2]);
 console.log(JSON.stringify(result,null,2));
}else if(args.length===3&&args[0]==='--task-evidence'){
 const report=await readTaskRunEvidence(args[1],args[2]);
 console.log(JSON.stringify({...report,historicalEvidence:await readHistoricalEvidence(report.projectId,report.taskId)},null,2));
}else if(args.length===3&&args[0]==='--queue-review'){
 const {projects,ledger}=await readTaskLedgerSnapshot(args[1],args[2]);
 const now=new Date();
 const review=reviewQueueTask(projects,ledger,args[1],args[2],now);
 const history=(await readQueueIntents(review.projectId,review.taskId)).map(entry=>projectQueueIntentStatus(entry,review,now,ledger.runs));
 console.log(JSON.stringify({...review,pendingIntents:history.filter(entry=>entry.state==='pending_launch_review'&&entry.reviewState!=='matched_run'),
  matchedIntents:history.filter(entry=>entry.reviewState==='matched_run'),withdrawnIntents:history.filter(entry=>entry.state==='withdrawn')},null,2));
}else if(args.length===4&&args[0]==='--record-queue-intent'){
 console.log(JSON.stringify(await recordQueueIntent({projectId:args[1],taskId:args[2],approvedDigest:args[3]}),null,2));
}else if(args.length===4&&args[0]==='--withdraw-queue-intent'){
 console.log(JSON.stringify(await withdrawQueueIntent({projectId:args[1],taskId:args[2],intentDigest:args[3]}),null,2));
}else if(args[0]==='--watch'){
 const inspectWorker=args[1]==='--inspect-worker';
 const redactedEvents=args[1]==='--redacted-events';
 const options=args.slice(inspectWorker||redactedEvents?2:1);
 if(options.length!==0&&(options.length!==2||options[0]!=='--after-revision')){
  throw Error('Use --watch [--inspect-worker | --redacted-events] [--after-revision <revision>].');
 }
 const afterRevision=options.length===2?Number(options[1]):undefined;
 if(afterRevision!==undefined&&(!/^\d+$/.test(options[1])||!Number.isSafeInteger(afterRevision))){
  throw Error('Use a non-negative integer ledger revision.');
 }
 const controller=new AbortController();
 const stop=()=>controller.abort();
 process.on('SIGINT',stop);
 try{
  let emittedRevision:number|undefined;
  for await(const snapshot of watchRunStatus(controller.signal,{afterRevision,read:inspectWorker?readRunStatusWithWorker:readRunStatus})){
   if(redactedEvents&&snapshot.ledgerRevision===emittedRevision)continue;
   const output=redactedEvents?redactRunEvents(snapshot):snapshot;
   if(!process.stdout.write(JSON.stringify(output)+'\n'))await once(process.stdout,'drain',{signal:controller.signal});
   emittedRevision=snapshot.ledgerRevision;
  }
 }catch(error){
  if(!controller.signal.aborted||(error as NodeJS.ErrnoException).code!=='ABORT_ERR')throw error;
 }finally{process.off('SIGINT',stop);}
}else{
 console.error('Emergency stop: --review-emergency-stop, --request-emergency-stop <run-id> <fence> <approved-digest>, --emergency-stop-status <run-id> <fence>.');
 console.error('Development inbox: --development-inbox, --review-development-handoff <event-revision>, --record-development-handoff <event-revision> <approved-digest>.');
 console.error('QA inbox: --qa-inbox, --review-qa-handoff <event-revision>, --record-qa-handoff <event-revision> <approved-digest>, --review-qa-inbox-ack <source-event-revision|message-id>, --ack-qa-inbox <message-id> <approved-digest>.');
 console.error('Inbox acknowledgment: --review-development-inbox-ack <source-event-revision|message-id>, --ack-development-inbox <message-id> <approved-digest>.');
 throw Error('Run this command from the Hub checkout with no arguments, --inspect-worker, --review-recovery, --review-emergency-stop, --pending-outbox [after-event-revision], --review-outbox <event-revision>, --ack-outbox <event-revision> <ledger-revision> <approved-digest>, --worker-admission [pause|resume [approved-digest]], --task-evidence <project-id> <task-id>, --queue-review <project-id> <task-id>, --record-queue-intent <project-id> <task-id> <approved-digest>, --withdraw-queue-intent <project-id> <task-id> <intent-digest> or --watch [--inspect-worker | --redacted-events] [--after-revision <revision>].');
}
