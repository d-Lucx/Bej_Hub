import {writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {isAbsolute,join,resolve} from 'node:path';
import {prepareResearchCandidateStorage,reviewResearchCandidate,storeResearchCandidate,researchCandidateMarkdown,probeApprovedResearchCandidate,type ResearchCandidateOptions} from '../src/hogwarts/research-candidate.ts';
const args=process.argv.slice(2),mode=args.shift();
if(!['prepare','probe'].includes(mode??'')||args.length%2!==0)throw Error('Use prepare --executable <canonical codex.exe>, or probe --executable <path> --reviewed-digest <approved candidate SHA-256>.');
const values=new Map<string,string>();for(let i=0;i<args.length;i+=2){if(!['--executable','--reviewed-digest','--purpose','--loopback-proof','--retry-expired-registration'].includes(args[i])||values.has(args[i])||!args[i+1])throw Error('Unsupported candidate argument.');values.set(args[i],args[i+1]);}
const executable=values.get('--executable');if(!executable||!isAbsolute(executable)||resolve(executable)!==executable||!executable.toLowerCase().endsWith('.exe'))throw Error('A canonical installed native Codex executable is required.');
const purpose=values.get('--purpose');
if(purpose!==undefined&&purpose!=='worker-inspection'&&purpose!=='worker-binding'&&purpose!=='queue-intent'&&purpose!=='emergency-stop-live'&&purpose!=='stale-input-approval-regression'&&purpose!=='live-lesson-retrieval')throw Error('Unsupported Research candidate purpose.');
const proof=values.get('--loopback-proof');
if(proof!==undefined&&(proof!=='differential'||(purpose!=='worker-binding'&&purpose!=='queue-intent'&&purpose!=='emergency-stop-live'&&purpose!=='stale-input-approval-regression'&&purpose!=='live-lesson-retrieval')))throw Error('Unsupported loopback proof mode.');
const retryExpiredRegistration=values.get('--retry-expired-registration');
const options:ResearchCandidateOptions={executable,purpose,windowsLoopbackComparison:proof==='differential'?true:undefined,retryExpiredRegistration,authFile:join(process.env.CODEX_HOME||join(homedir(),'.codex'),'auth.json')};
const pilotName=purpose?.toUpperCase()??'RESEARCH';
const stem=retryExpiredRegistration?'WORKER-BINDING-RETRY':proof==='differential'?`${pilotName}-WINDOWS-PROOF`:pilotName;
const reviewFile=`docs/HOGWARTS-${stem}-LAUNCH-REVIEW.md`;
const probeFile=`docs/HOGWARTS-${stem}-PROBE-RESULT.md`;
if(mode==='prepare'){
 if(values.has('--reviewed-digest'))throw Error('Preparation does not accept probe consent.');
 await prepareResearchCandidateStorage();const candidate=await reviewResearchCandidate(options);if(candidate.workerBusy)throw Error('Resolve the active/unknown worker lock before preparing this probe.');
 const privateContext=await storeResearchCandidate(candidate);
 const comparison=options.windowsLoopbackComparison?'\n## Windows loopback comparison\n\nIf the exact candidate returns OS ETIMEDOUT with zero connections and passes all other checks, create a loopback-comparison directory under its new private probe evidence directory. It contains disposable inputs, scratch, home, CLI settings and three control directories. Run the same pinned Codex executable and a verified copy of the probe helper against the same synthetic listener with networking off, on and off. The positive control runs fixed loopback-only code without live inputs or credentials. Remove verified helper and configuration files and empty directories after confirmed completion. Preserve uncertain temporary paths and the worker lock for reconciliation.\n':'';
 await writeFile(reviewFile,researchCandidateMarkdown(candidate)+comparison,'utf8');
 console.log(JSON.stringify({candidateDigest:candidate.digest,launchDigest:candidate.review.digest,runId:candidate.run.runId,privateContext,review:reviewFile,canaryRootCount:candidate.review.manifest.privateRoots.length+2,credentialsCopied:false,modelStarted:false}));
}else{
 const digest=values.get('--reviewed-digest');if(!digest||!/^[a-f0-9]{64}$/.test(digest))throw Error('The exact owner-approved candidate digest is required for temporary-canary effects.');
 const result=await probeApprovedResearchCandidate(options,digest);await writeFile(probeFile,'# Actual research candidate no-model probe\n\n'+JSON.stringify(result,null,2)+'\n\nA native probe is not a credential-staging or model launch grant.\n','utf8');console.log(JSON.stringify(result));
}
