import {homedir} from 'node:os';
import {isAbsolute,join,resolve} from 'node:path';
import {createInterface} from 'node:readline/promises';
import {approveDevelopmentRetry,developmentCandidateMarkdown,probeApprovedDevelopmentCandidate,reviewDevelopmentCandidate,reviewDevelopmentRetry} from '../src/hogwarts/development-candidate.ts';
import {approveDevelopmentLaunch,reviewDevelopmentApprovedRun,reviewDevelopmentLaunch,runApprovedDevelopment,startDevelopmentLaunch} from '../src/hogwarts/development-launch-operator.ts';

const [mode,...argumentsList]=process.argv.slice(2);
const probeFlags=argumentsList.filter(arg=>arg==='--with-probe');
const withProbe=probeFlags.length===1;
const args=argumentsList.filter(arg=>arg!=='--with-probe');
const usage='Use run-approved-review, run-approved, retry-review, approve-retry, prepare, probe, launch-review, approve-launch or start with --research-run <completed run> and --executable <canonical codex.exe>. Mutations require --reviewed-digest for their exact review. Use --loopback-proof differential to opt in to the Windows comparison. Receipt 561 launch modes require --support-ref and --dependency-ref for approved check bundles. Start also requires --registration-id.';
if(probeFlags.length>1||(withProbe&&!['run-approved-review','run-approved'].includes(mode)))throw Error(usage);
if(!['run-approved-review','run-approved','retry-review','approve-retry','prepare','probe','launch-review','approve-launch','start'].includes(mode)||args.length%2!==0)throw Error(usage);
const values=new Map<string,string>();
for(let i=0;i<args.length;i+=2){
 if(!['--research-run','--executable','--reviewed-digest','--registration-id','--support-ref','--dependency-ref','--loopback-proof'].includes(args[i])||values.has(args[i])||!args[i+1])throw Error(usage);
 values.set(args[i],args[i+1]);
}
const executable=values.get('--executable')??process.env.BEJ_HOGWARTS_CODEX_EXECUTABLE,researchRunId=values.get('--research-run');
if(!executable||!isAbsolute(executable)||resolve(executable)!==executable||!executable.toLowerCase().endsWith('.exe')||!researchRunId)throw Error(usage);
const proof=values.get('--loopback-proof');
if(proof!==undefined&&(proof!=='differential'||mode==='retry-review'||mode==='approve-retry'))throw Error(usage);
const options={executable,researchRunId,windowsLoopbackComparison:proof==='differential'?true as const:undefined,supportRef:values.get('--support-ref'),dependencyRef:values.get('--dependency-ref'),authFile:join(process.env.CODEX_HOME||join(homedir(),'.codex'),'auth.json')};
const reviewedDigest=values.get('--reviewed-digest'),registrationId=values.get('--registration-id');
if((mode==='start')!==!!registrationId)throw Error(usage);
const requireDigest=()=>{
 if(!reviewedDigest||!/^[a-f0-9]{64}$/.test(reviewedDigest))throw Error(usage);
 return reviewedDigest;
};
const requireTerminal=()=>{
 if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Use the private interactive owner terminal for Development launch decisions.');
};
if(mode==='retry-review'){
 if(reviewedDigest)throw Error(usage);
 const {preview}=await reviewDevelopmentRetry(options);
 console.log(JSON.stringify(preview,null,2));
}else if(mode==='approve-retry'){
 requireTerminal();
 console.log(JSON.stringify(await approveDevelopmentRetry(options,requireDigest())));
}else if(mode==='prepare'){
 if(reviewedDigest)throw Error('The read-only review does not accept probe consent.');
 const candidate=await reviewDevelopmentCandidate(options);
 if(candidate.workerBusy)throw Error('An active or unknown worker lock prevents probe preparation.');
 console.log(developmentCandidateMarkdown(candidate));
}else if(mode==='probe'){
 console.log(JSON.stringify(await probeApprovedDevelopmentCandidate(options,requireDigest())));
}else if(mode==='run-approved-review'){
 if(reviewedDigest)throw Error(usage);
 console.log(JSON.stringify(await reviewDevelopmentApprovedRun(options,withProbe),null,2));
}else if(mode==='run-approved'){
 requireTerminal();
 const cancel=new AbortController(),stop=()=>cancel.abort();
 process.on('SIGINT',stop);
 try{console.log(JSON.stringify(await runApprovedDevelopment(options,{reviewedDigest:requireDigest(),withProbe,signal:cancel.signal})));}
 finally{process.off('SIGINT',stop);}
}else if(mode==='launch-review'){
 if(reviewedDigest)throw Error(usage);
 const {preview}=await reviewDevelopmentLaunch(options);
 console.log(JSON.stringify(preview,null,2));
}else if(mode==='approve-launch'){
 requireTerminal();
 console.log(JSON.stringify(await approveDevelopmentLaunch(options,requireDigest())));
}else{
 requireTerminal();
 const candidateDigest=requireDigest(),stop=new AbortController(),terminal=createInterface({input:process.stdin,output:process.stdout});
 const cancel=()=>stop.abort();
 terminal.on('SIGINT',cancel);
 terminal.once('close',cancel);
 process.on('SIGINT',cancel);
 try{
  const result=await startDevelopmentLaunch(options,{candidateDigest,registrationId:registrationId!},{
   signal:stop.signal,
   async approveCheck(draft,signal){
    console.log(JSON.stringify(draft,null,2));
    return (await terminal.question('Enter the exact candidate check SHA-256 to approve. Press Enter to decline. ',{signal})).trim()||null;
   }
  });
  console.log(JSON.stringify(result));
 }finally{
  process.off('SIGINT',cancel);
  terminal.close();
 }
}
