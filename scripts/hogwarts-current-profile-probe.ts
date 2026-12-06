import {mkdtemp,mkdir,writeFile} from 'node:fs/promises';
import {dirname,join,isAbsolute,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {protectWindowsLaunchDirectory} from '../src/hogwarts/windows-launch-privacy.ts';
import {prepareExecutionInputs} from '../src/hogwarts/execution-inputs.ts';
import {sealExecutionWorkspace} from '../src/hogwarts/execution-workspaces.ts';
import {RunStart} from '../src/hogwarts/runtime-protocol.ts';
import {ledgerDigest} from '../src/hogwarts/run-ledger-contracts.ts';
import {reviewCodexLaunch} from '../src/hogwarts/codex-launch.ts';
import {previewExecutionMigration,applyExecutionMigration} from '../src/hogwarts/execution-migration.ts';
import {initializeCodexLaunchRegistry,openCodexLaunchRegistry} from '../src/hogwarts/codex-launch-registry.ts';
import {runCodexLaunchProbe} from '../src/hogwarts/codex-launch-producer.ts';
// Explicit no-model installed-CLI acceptance. All data, credentials, grants and paths are
// disposable synthetic fixtures. No original auth home, real vault or project state is used.
const executable=process.argv[2];if(process.argv.length!==3||!executable||!isAbsolute(executable)||resolve(executable)!==executable)throw Error('Pass the exact canonical native codex.exe path.');
const root=await mkdtemp(join(dirname(tmpdir()),'bej-current-profile-'));await protectWindowsLaunchDirectory(root);
try{
 const repository=join(root,'repo'),vault=join(root,'vault'),source=join(root,'source'),probes=join(root,'probes'),workspaces=join(root,'snapshots'),execution=join(root,'execution'),registry=join(root,'registry');
 for(const p of [repository,vault,source,probes])await mkdir(p);await protectWindowsLaunchDirectory(probes);await writeFile(join(repository,'selected.txt'),'synthetic-selected-input');await initializeCodexLaunchRegistry(registry);
 const policy={model:'no-model-diagnostic',allowedPaths:['selected.txt'],tools:['read_files'] as ['read_files'],maxMinutes:6,tokenBudget:100,maxCostUsd:0,budgetControl:{mode:'observational' as const,hardStop:false}},context={projectId:'1'.repeat(24),taskId:'2'.repeat(24),taskRevision:'a'.repeat(64),policy,repository,vaultRoots:[vault]},manifest=await prepareExecutionInputs(context),snapshot=await sealExecutionWorkspace(context,manifest,{directory:workspaces});applyExecutionMigration({directory:execution,reviewedDigest:previewExecutionMigration(execution).digest});
 const authFile=join(source,'auth.json');await writeFile(authFile,JSON.stringify({auth_mode:'chatgpt',tokens:{access_token:'synthetic-access-'.repeat(3),refresh_token:'synthetic-refresh-'.repeat(3),id_token:'synthetic-id-'.repeat(3),account_id:'synthetic-account'}}));
 const hash='a'.repeat(64),run=RunStart.parse({version:1,runId:'native-producer-run-001',requestId:'native-producer-request',agentId:'native-producer-agent',role:'research',projectId:context.projectId,taskId:context.taskId,parentTaskId:context.taskId,profileRevision:hash,adapterId:'native-producer-adapter',adapterDescriptorDigest:hash,approvalId:'native-producer-owner',approvalDigest:hash,taskRevision:manifest.taskRevision,workspaceRef:snapshot.reference,inputManifestRef:'manifest:'+manifest.digest,briefRef:'brief:'+ledgerDigest('No model diagnostic'),policyRevision:1,policy,remaining:{milliseconds:360000,tokens:100,costMicrousd:0},delegationDepth:0,maxOutputBytes:2097152});
 const launch={run,brief:'No model diagnostic',executable,authFile,inputs:join(workspaces,snapshot.reference.slice(10),'inputs'),launchDirectory:join(root,'launch'),privateRoots:[probes,registry,vault]},review=await reviewCodexLaunch(launch);
 const produced=await runCodexLaunchProbe({run,review,inputManifest:manifest,workspaceDirectory:workspaces,executionDirectory:execution,probeDirectory:probes,verifyReview:()=>reviewCodexLaunch(launch),authorizeProbe:()=>true});
 const saved=await produced.register(registry,{expectedRevision:0,idempotencyKey:'native-producer-record'}),reader=await openCodexLaunchRegistry({directory:registry});
 const report={version:1,passed:true,privateFixture:root,probeRef:saved.probeRef,evidenceDirectory:produced.evidenceDirectory,executableDigest:review.manifest.executableDigest,configurationDigest:review.manifest.configurationDigest,registryRevision:reader.read().revision,ownerGrants:reader.read().approvals.length,authenticationCopied:false,modelTurnStarted:false,liveDispatchAllowed:false};
 await writeFile(join(root,'acceptance.json'),JSON.stringify(report,null,2),{flag:'wx'});console.log(JSON.stringify(report));
}catch{console.log(JSON.stringify({passed:false,privateFixture:root,authenticationCopied:false,modelTurnStarted:false,liveDispatchAllowed:false}));process.exitCode=1;}
