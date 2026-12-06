import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {startWindowsJob} from '../src/hogwarts/windows-job.ts';
import {CodexStdioRpc} from '../src/hogwarts/codex-rpc.ts';
import {buildCodexControllerConfig,inspectCodexControlPlane} from '../src/hogwarts/codex-controller.ts';

// Operator-only, no credentials copied, no thread or model turn created.
// This checks local protocol/config/process containment, not full pilot readiness.
const executable=process.argv[2];
if(process.argv.length!==3||!executable)throw Error('Pass the canonical installed native codex.exe path.');
const root=resolve('data','diagnostics','codex-control-'+randomUUID());
const home=join(root,'home'),inputs=join(root,'inputs'),scratch=join(root,'scratch'),control=join(root,'control');
for(const path of [home,inputs,scratch,control,join(home,'appdata'),join(home,'localappdata')])await mkdir(path,{recursive:true,mode:0o700});
const config=buildCodexControllerConfig({inputs,scratch,privateRoots:[home,control]});await writeFile(join(home,'config.toml'),config,{flag:'wx',mode:0o600});
const digest=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
const executableSha256=digest(await readFile(executable));
const systemRoot=process.env.SystemRoot??'C:\\Windows';
const job=await startWindowsJob({executable,executableSha256,args:['app-server','--stdio','--strict-config'],cwd:inputs,environment:{SystemRoot:systemRoot,SystemDrive:systemRoot.slice(0,2),WINDIR:systemRoot,USERPROFILE:home,APPDATA:join(home,'appdata'),LOCALAPPDATA:join(home,'localappdata'),TEMP:scratch,TMP:scratch,PATH:join(systemRoot,'System32'),CODEX_HOME:home},controlDirectory:control,workerReadableRoots:[inputs,scratch],timeoutMs:60000});
let stderr='';job.stderr.on('data',bytes=>{if(Buffer.byteLength(stderr)+bytes.length<=65536)stderr+=bytes;});
let failure:Error|undefined;
const rpc=new CodexStdioRpc({input:job.stdin,output:job.stdout,onFailure:error=>{failure=error;void job.terminate();},authorizeTool:async()=>false,onTool:async()=>({success:false,text:'No worker is authorized during readiness inspection.'}),maxOutputBytes:1048576,requestTimeoutMs:20000});
let compatible=false,reason='Local control-plane inspection failed.';
try{
 await job.ready;
 const result=await inspectCodexControlPlane(rpc);
 // Inventory is kept private; a profile name is only config compatibility, not OS proof.
 await writeFile(join(root,'profile-inventory.json'),JSON.stringify(result.profileInventory),{flag:'wx',mode:0o600});
 compatible=!failure;reason=compatible?'Local control plane responded without a model turn.':reason;
}catch{/* Do not echo provider/config diagnostics or credentials into the user-facing result. */}
finally{rpc.close();}
const stopped=await job.terminate();const completion=await job.completion;
await writeFile(join(root,'diagnostics.txt'),stderr,{flag:'wx',mode:0o600});
const evidence={version:1,scope:'no-model-control-plane',at:new Date().toISOString(),executableSha256,configurationDigest:digest(config),compatible,terminationConfirmed:stopped&&completion.confirmed,completion,modelTurnStarted:false,authenticationCopied:false,liveDispatchAllowed:false,reason};
await writeFile(join(root,'result.json'),JSON.stringify(evidence,null,2),{flag:'wx',mode:0o600});
console.log(JSON.stringify({evidenceDirectory:root,...evidence}));
process.exitCode=compatible&&stopped?0:1;
