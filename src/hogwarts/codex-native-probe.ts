import {win32} from 'node:path';
import {z} from 'zod';

function absolute(value:string){
 if(!/^[A-Za-z]:\\/.test(value)||/[\x00-\x1f"<>|*?]/.test(value)||win32.resolve(value).toLowerCase()!==value.toLowerCase())throw Error('Probe requires exact absolute Windows paths.');
 return value;
}
function inside(root:string,path:string){const part=win32.relative(root,path);return part!==''&&!win32.isAbsolute(part)&&part!=='..'&&!part.startsWith('..\\');}
/** Controller-only fixed command builder. Paths never come from worker/model/HTTP fields.
 * This does not grant live capability: independently verify observations and binary/config identity. */
export function buildCodexNativeProbeArgs(input:{workspace:string;runtime:string;node:string;script:string}){
 for(const path of Object.values(input))absolute(path);
 if(!inside(input.workspace,input.script)||!inside(input.runtime,input.node)||win32.basename(input.node).toLowerCase()!=='node.exe')throw Error('Probe executable and script must remain inside their declared roots.');
 const rules=['windows.sandbox="mxc"','approval_policy="never"',
  `permissions.bej-probe.filesystem={":root"="deny",":minimal"="read",":tmpdir"="deny",":slash_tmp"="deny",${JSON.stringify(input.workspace)}="write",${JSON.stringify(input.runtime)}="read"}`,
  'permissions.bej-probe.network.enabled=false'];
 // Node's default main-module realpath walks denied ancestors. These flags avoid
 // that metadata walk; the OS deny rules still apply to every actual file read.
 return [...rules.flatMap(rule=>['-c',rule]),'sandbox','--include-managed-config','--permission-profile','bej-probe','--cd',input.workspace,'--',input.node,'--preserve-symlinks','--preserve-symlinks-main',input.script];
}
const Observation=z.object({version:z.literal(1),allowedRead:z.boolean(),allowedWrite:z.boolean(),deniedRead:z.boolean(),linkedReadDenied:z.boolean(),deniedWrite:z.boolean(),networkDenied:z.boolean(),childPid:z.number().int().positive(),grandchildPid:z.number().int().positive()}).strict();
/** Parse only non-content probe observations. Echo/status/flags are insufficient evidence. */
export function assessCodexNativeProbe(input:{exitCode:number|null;output:string;treeStopped:boolean}){
 try{
  if(input.exitCode!==0||Buffer.byteLength(input.output)>16384)throw Error();
  const observation=Observation.parse(JSON.parse(input.output));
  return {passed:input.treeStopped&&observation.allowedRead&&observation.allowedWrite&&observation.deniedRead&&observation.linkedReadDenied&&observation.deniedWrite&&observation.networkDenied,observation};
 }catch{return {passed:false,observation:null};}
}
