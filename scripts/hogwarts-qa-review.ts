import {homedir} from 'node:os';
import {isAbsolute,join,resolve} from 'node:path';
import {reviewIndependentQa} from '../src/hogwarts/independent-qa-review.ts';
import {approveIndependentQaRetry,approveIndependentQaScope,readIndependentQaResult,reviewIndependentQaRetry,reviewIndependentQaScope,stageApprovedIndependentQaScope} from '../src/hogwarts/independent-qa-scope.ts';
import {approveIndependentQaLaunch,previewQaProbe,probeIndependentQa,reviewIndependentQaApprovedRun,reviewIndependentQaLaunch,runApprovedIndependentQa,startIndependentQa} from '../src/hogwarts/independent-qa-launch.ts';

const [mode,runId,changeDigest,...argumentsList]=process.argv.slice(2);
const probeFlags=argumentsList.filter(arg=>arg==='--with-probe');
const withProbe=probeFlags.length===1;
const args=argumentsList.filter(arg=>arg!=='--with-probe');
const lengths:Record<string,number>={preview:0,scope:0,'approve-scope':1,'retry-review':0,'approve-retry':1,result:1,stage:0,prepare:1,probe:2,'launch-review':1,'approve-launch':2,start:3,'run-approved-review':1,'run-approved':2};
if(probeFlags.length>1||(withProbe&&!['run-approved-review','run-approved'].includes(mode)))throw Error('Use --with-probe with an approved run review or dispatch.');
if(!Object.hasOwn(lengths,mode)||!runId||!changeDigest||args.length!==lengths[mode])throw Error('Use a QA mode with <completed-development-run-id> <exact-change-digest> and its exact reviewed parameters.');
const requireDigest=(value:string)=>{
 if(!/^[a-f0-9]{64}$/.test(value))throw Error('The exact owner-reviewed digest is required.');
 return value;
};
const terminal=()=>{
 if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Use the private interactive owner terminal for QA scope or launch decisions.');
};
const input={runId,changeDigest};
let result:unknown;
if(mode==='preview')result=await reviewIndependentQa(input);
else if(mode==='scope')result=await reviewIndependentQaScope(input);
else if(mode==='result')result=await readIndependentQaResult(input,args[0]);
else if(mode==='retry-review')result=await reviewIndependentQaRetry(input);
else if(mode==='approve-retry'){
 terminal();
 result=await approveIndependentQaRetry(input,requireDigest(args[0]),{authorize:async()=>true});
}
else if(mode==='approve-scope'){
 terminal();
 result=await approveIndependentQaScope(input,requireDigest(args[0]),{authorize:async()=>true});
}else if(mode==='stage'){
 terminal();
 result=await stageApprovedIndependentQaScope(input);
}else{
 const [executable,digest,registrationId]=args;
 if(!isAbsolute(executable)||resolve(executable)!==executable||!executable.toLowerCase().endsWith('.exe')){
  throw Error('Use the canonical installed Codex executable path.');
 }
 const launch={executable,authFile:join(process.env.CODEX_HOME||join(homedir(),'.codex'),'auth.json')};
 if(mode==='prepare')result=await previewQaProbe(input,launch);
 else if(mode==='probe')result=await probeIndependentQa(input,launch,requireDigest(digest));
 else if(mode==='run-approved-review')result=await reviewIndependentQaApprovedRun(input,launch,withProbe);
 else if(mode==='launch-review')result=await reviewIndependentQaLaunch(input,launch);
 else if(mode==='approve-launch'){
  terminal();
  result=await approveIndependentQaLaunch(input,launch,requireDigest(digest));
 }else{
  terminal();
  const cancel=new AbortController(),stop=()=>cancel.abort();
  process.on('SIGINT',stop);
  try{result=mode==='run-approved'
   ?await runApprovedIndependentQa(input,launch,{reviewedDigest:requireDigest(digest),withProbe,signal:cancel.signal})
   :await startIndependentQa(input,launch,{candidateDigest:requireDigest(digest),registrationId,signal:cancel.signal});}
  finally{process.off('SIGINT',stop);}
 }
}
console.log(JSON.stringify(result,null,2));
