import {homedir} from 'node:os';
import {isAbsolute,join,resolve} from 'node:path';
import {createInterface} from 'node:readline/promises';
import {approveDevelopmentRetry,developmentCandidateMarkdown,probeApprovedDevelopmentCandidate,reviewDevelopmentCandidate,reviewDevelopmentRetry} from '../src/hogwarts/development-candidate.ts';
import {approveDevelopmentLaunch,reviewDevelopmentLaunch,startDevelopmentLaunch} from '../src/hogwarts/development-launch-operator.ts';

const [mode,...args]=process.argv.slice(2);
const usage='Use retry-review, approve-retry, prepare, probe, launch-review, approve-launch or start with --research-run <completed run> and --executable <canonical codex.exe>. Mutations require --reviewed-digest for their exact review. Start also requires --registration-id.';
if(!['retry-review','approve-retry','prepare','probe','launch-review','approve-launch','start'].includes(mode)||args.length%2!==0)throw Error(usage);
const values=new Map<string,string>();
for(let i=0;i<args.length;i+=2){
 if(!['--research-run','--executable','--reviewed-digest','--registration-id'].includes(args[i])||values.has(args[i])||!args[i+1])throw Error(usage);
 values.set(args[i],args[i+1]);
}
const executable=values.get('--executable')??process.env.BEJ_HOGWARTS_CODEX_EXECUTABLE,researchRunId=values.get('--research-run');
if(!executable||!isAbsolute(executable)||resolve(executable)!==executable||!executable.toLowerCase().endsWith('.exe')||!researchRunId)throw Error(usage);
const options={executable,researchRunId,authFile:join(process.env.CODEX_HOME||join(homedir(),'.codex'),'auth.json')};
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
