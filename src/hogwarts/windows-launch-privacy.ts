import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {join,win32} from 'node:path';
import {createHash} from 'node:crypto';
import {z} from 'zod';
const execute=promisify(execFile);
const refused=()=>Error('Windows launch privacy could not be established or verified.');
const prelude=`$ErrorActionPreference='Stop'; $current=[Security.Principal.WindowsIdentity]::GetCurrent().User; $system=[Security.Principal.SecurityIdentifier]::new('S-1-5-18');`;
async function runPowerShell(script:string){
 if(process.platform!=='win32')throw refused();
 const systemRoot=process.env.SystemRoot??'C:\\Windows';if(!/^[A-Za-z]:\\Windows$/i.test(systemRoot))throw refused();
 try{const result=await execute(join(systemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(prelude+script,'utf16le').toString('base64')],{windowsHide:true,timeout:10000,maxBuffer:65536,env:{NODE_ENV:'production',SystemRoot:systemRoot,WINDIR:systemRoot,SystemDrive:systemRoot.slice(0,2),PATH:join(systemRoot,'System32')}});return result.stdout.trim();}catch{throw refused();}
}
async function powershell(script:string){if(await runPowerShell(script)!=='private')throw refused();}
const expression=(value:unknown)=>`[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${Buffer.from(JSON.stringify(value)).toString('base64')}')) | ConvertFrom-Json`;
/** Call only for a newly exclusively created empty directory, before credential writes. */
export async function protectWindowsLaunchDirectory(path:string){
 await powershell(`$target=${expression(path)}; if(@(Get-ChildItem -LiteralPath $target -Force).Count -ne 0){throw 'nonempty'}; $acl=[Security.AccessControl.DirectorySecurity]::new(); $acl.SetOwner($current); $acl.SetAccessRuleProtection($true,$false); foreach($sid in @($current,$system)){$rule=[Security.AccessControl.FileSystemAccessRule]::new($sid,[Security.AccessControl.FileSystemRights]::FullControl,([Security.AccessControl.InheritanceFlags]::ContainerInherit -bor [Security.AccessControl.InheritanceFlags]::ObjectInherit),[Security.AccessControl.PropagationFlags]::None,[Security.AccessControl.AccessControlType]::Allow); $acl.AddAccessRule($rule)}; Set-Acl -LiteralPath $target -AclObject $acl; Write-Output 'private';`);
 await assertWindowsLaunchPrivacy([path]);
}
/** Modes 0700/0600 are insufficient on Windows; verify SID-based NTFS ACLs instead. */
export async function assertWindowsLaunchPrivacy(paths:readonly string[]){
 if(!paths.length||paths.length>16)throw refused();
 await powershell(`$targets=${expression(paths)}; foreach($target in $targets){$item=Get-Item -LiteralPath $target -Force; if(($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw 'linked'}; $acl=Get-Acl -LiteralPath $target; if($acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $current.Value){throw 'owner'}; $full=$false; foreach($rule in $acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])){if($rule.AccessControlType -eq [Security.AccessControl.AccessControlType]::Allow){if($rule.IdentityReference.Value -notin @($current.Value,$system.Value)){throw 'other-reader'}; if($rule.IdentityReference.Value -eq $current.Value -and (($rule.FileSystemRights -band [Security.AccessControl.FileSystemRights]::FullControl) -eq [Security.AccessControl.FileSystemRights]::FullControl)){$full=$true}}}; if(-not $full){throw 'owner-access'}}; Write-Output 'private';`);
}

const sid=z.string().regex(/^S-1-(?:\d+-)*\d+$/);
const chainSchema=z.object({currentSid:sid,nodes:z.array(z.object({path:z.string().min(3).max(1024),owner:sid,reparse:z.boolean(),rules:z.array(z.object({sid,rights:z.number().int().min(-2147483648).max(4294967295),allow:z.boolean(),inheritOnly:z.boolean()}).strict()).max(128)}).strict()).min(1).max(32)}).strict();
const trustedInstaller='S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464';
/** Pure policy; caller-supplied snapshots do not authenticate an OS boundary. */
export function checkWindowsLaunchAncestry(input:unknown,paths:readonly string[]){
 try{
  const snapshot=chainSchema.parse(input);if(snapshot.nodes.length!==paths.length)throw refused();
  const trusted=new Set([snapshot.currentSid,'S-1-5-18','S-1-5-32-544',trustedInstaller]);
  for(let i=0;i<paths.length;i++){
   const node=snapshot.nodes[i];if(node.path.toLowerCase()!==paths[i].toLowerCase()||node.reparse||!trusted.has(node.owner))throw refused();
   const dangerous=0x10000000|0x10000|0x40|0x40000|0x80000|(i===0?0x40000000|0x2|0x4|0x10|0x100:0);
   if(node.rules.some(rule=>rule.allow&&!rule.inheritOnly&&!trusted.has(rule.sid)&&(rule.rights&dangerous)!==0))throw refused();
  }
  return createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
 }catch{throw refused();}
}
/** Read the complete existing staging-parent chain in one bounded OS call; no ACL changes. */
export async function assertWindowsLaunchParent(path:string){
 if(!/^[A-Za-z]:\\/.test(path)||win32.resolve(path).toLowerCase()!==path.toLowerCase())throw refused();
 const paths:string[]=[];let cursor=path;for(;;){paths.push(cursor);if(paths.length>32)throw refused();const next=win32.dirname(cursor);if(next===cursor)break;cursor=next;}
 const raw=await runPowerShell('$targets='+expression(paths)+`; $nodes=@(foreach($target in $targets){$item=Get-Item -LiteralPath $target -Force; $acl=Get-Acl -LiteralPath $target; $rules=@(foreach($rule in $acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])){[pscustomobject]@{sid=$rule.IdentityReference.Value; rights=[long]$rule.FileSystemRights; allow=($rule.AccessControlType -eq [Security.AccessControl.AccessControlType]::Allow); inheritOnly=(($rule.PropagationFlags -band [Security.AccessControl.PropagationFlags]::InheritOnly) -ne 0)}}); [pscustomobject]@{path=$target; owner=$acl.GetOwner([Security.Principal.SecurityIdentifier]).Value; reparse=(($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0); rules=$rules}}); [pscustomobject]@{currentSid=$current.Value; nodes=$nodes} | ConvertTo-Json -Depth 6 -Compress;`);
 try{return checkWindowsLaunchAncestry(JSON.parse(raw),paths);}catch{throw refused();}
}
