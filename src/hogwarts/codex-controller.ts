import {createHash} from 'node:crypto';
import {win32} from 'node:path';
import {z} from 'zod';

function root(path:string){if(!/^[A-Za-z]:\\/.test(path)||/[\x00-\x1f"<>|*?]/.test(path)||win32.resolve(path).toLowerCase()!==path.toLowerCase())throw Error('Exact absolute Windows controller roots required.');return path;}
function contains(a:string,b:string){const rel=win32.relative(a.toLowerCase(),b.toLowerCase());return rel===''||(!win32.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..\\'));}
/** Generated only into a fresh controller-owned CLI home, never seeded with ambient config.
 * The live driver must separately validate roots, current probe evidence and authentication. */
export function buildCodexControllerConfig(options:{inputs:string;scratch:string;privateRoots?:string[];runtimeRoots?:string[];readOnlyScratch?:boolean}){
 const inputs=root(options.inputs),scratch=root(options.scratch);
 if(contains(inputs,scratch)||contains(scratch,inputs))throw Error('Controller input and scratch roots must not overlap.');
 const privateRoots=options.privateRoots??[];if(privateRoots.length>16)throw Error('Too many private controller roots.');
 for(const value of privateRoots){root(value);if([inputs,scratch].some(allowed=>contains(value,allowed)||contains(allowed,value)))throw Error('Private controller roots overlap worker access.');}
 const runtimeRoots=options.runtimeRoots??[];if(runtimeRoots.length>16)throw Error('Too many registered runtime roots.');
 for(const value of runtimeRoots){root(value);if([inputs,scratch,...privateRoots].some(other=>contains(value,other)||contains(other,value)))throw Error('Registered runtime roots overlap controller or worker data.');}
 return `approval_policy = "never"
default_permissions = "bej-worker"
project_doc_max_bytes = 0
web_search = "disabled"
cli_auth_credentials_store = "file"
[windows]
sandbox = "mxc"
[features]
shell_tool = false
shell_snapshot = false
codex_hooks = false
hooks = false
apps = false
connectors = false
remote_plugin = false
multi_agent_v2 = false
code_mode = false
computer_use = false
browser_use = false
memories = false
[agents]
enabled = false
[plugins._default]
enabled = false
[apps._default]
enabled = false
[permissions.bej-worker.filesystem]
":root" = "deny"
":minimal" = "read"
":tmpdir" = "deny"
":slash_tmp" = "deny"
${JSON.stringify(inputs)} = "read"
${JSON.stringify(scratch)} = ${options.readOnlyScratch?'"read"':'"write"'}
${runtimeRoots.map(value=>`${JSON.stringify(value)} = "read"`).join('\n')}
${privateRoots.map(value=>`${JSON.stringify(value)} = "deny"`).join('\n')}
[permissions.bej-worker.network]
enabled = false
`;
}
type ControlPlane={request:(method:'initialize'|'permissionProfile/list',params:unknown)=>Promise<unknown>;initialized:()=>void};
/** Local protocol/config compatibility only. This function has no model-start operation. */
export async function inspectCodexControlPlane(rpc:ControlPlane){
 const initialized=await rpc.request('initialize',{clientInfo:{name:'bej_hub',title:'Bej Hub local controller',version:'1.0.0'},capabilities:{experimentalApi:true}});
 if(!z.object({}).passthrough().safeParse(initialized).success)throw Error('Codex initialization response is invalid.');
 rpc.initialized();
 const profiles=await rpc.request('permissionProfile/list',{});
 const inventory=z.object({data:z.array(z.object({id:z.string(),allowed:z.boolean()}).passthrough()).max(128),nextCursor:z.string().nullable()}).passthrough().safeParse(profiles);
 if(!inventory.success||inventory.data.nextCursor!==null||!inventory.data.data.some(profile=>profile.id==='bej-worker'&&profile.allowed))throw Error('Codex worker permission profile is unavailable or prohibited.');
 return {version:1 as const,controlPlaneResponded:true,modelTurnStarted:false as const,liveDispatchAllowed:false as const,profileInventory:profiles};
}
/** Discovery only. Catalog presence is not proof that an inference request will succeed. */
export async function inspectCodexAccountAndModel(rpc:{request:(method:'account/read'|'model/list',params:unknown)=>Promise<unknown>},expected:{accountRef:string;model:string}){
 try{
  if(!/^account:[a-f0-9]{64}$/.test(expected.accountRef)||!expected.model||expected.model.length>100)throw Error();
  const account=z.object({account:z.object({type:z.literal('chatgpt')}).passthrough(),requiresOpenaiAuth:z.literal(true),workspaceRouting:z.object({chatgptAccountId:z.string().min(1).max(512)}).passthrough()}).passthrough().parse(await rpc.request('account/read',{refreshToken:false}));
  const accountRef='account:'+createHash('sha256').update(account.workspaceRouting.chatgptAccountId).digest('hex');if(accountRef!==expected.accountRef)throw Error();
  let cursor:string|null=null,matches=0,complete=false;const seen=new Set<string>();
  for(let page=0;page<4;page++){
   const inventory=z.object({data:z.array(z.object({id:z.string().min(1).max(200),model:z.string().min(1).max(100),hidden:z.boolean()}).passthrough()).max(128),nextCursor:z.string().min(1).max(512).nullable().optional()}).passthrough().parse(await rpc.request('model/list',{cursor,limit:128,includeHidden:false}));
   matches+=inventory.data.filter(item=>!item.hidden&&item.model===expected.model).length;
   cursor=inventory.nextCursor??null;if(cursor===null){complete=true;break;}if(seen.has(cursor))throw Error();seen.add(cursor);
  }
  if(!complete||matches!==1)throw Error();return {accountRef,accountType:'chatgpt' as const,model:expected.model,modelTurnStarted:false as const,liveDispatchAllowed:false as const};
 }catch{throw Error('Authenticated Codex account/model discovery refused: current pinned account and complete model inventory are required.');}
}
