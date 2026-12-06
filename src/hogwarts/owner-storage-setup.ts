import {lstat,mkdir} from 'node:fs/promises';
import {homedir} from 'node:os';
import {dirname,isAbsolute,join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {assertWindowsLaunchParent,assertWindowsLaunchPrivacy,protectWindowsLaunchDirectory} from './windows-launch-privacy.ts';
const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
/** Creates a review package only. It changes no ACL, session, environment or running service. */
export async function planPrivateOwnerStorage(root=join(homedir(),'AppData','Local','BejHub-Hogwarts')){
 if(!isAbsolute(root)||resolve(root)!==root||root.startsWith('\\\\')||root.slice(2).includes(':'))throw Error('A canonical local private-storage path is required.');
 await assertWindowsLaunchParent(dirname(root));
 let present=false;try{await lstat(root);present=true;}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
 const body={version:1 as const,root,ownerDirectory:join(root,'owner'),environmentKey:'BEJ_HOGWARTS_OWNER_DIRECTORY',existingRoot:present,actions:['Create only this new root with owner/SYSTEM-only NTFS access','Create a fresh owner-session directory; do not copy existing sessions','Configure the Hub owner-directory environment setting and reconnect manually in a later maintenance step'],unchanged:['Existing directory ACLs','Original owner sessions','Secretary','Discord reader','Vault','Outlook','Codex credentials'],credentialsCopied:false,modelsStarted:false};
 return {...body,digest:digest(body)};
}
/** Controller CLI setup only, after owner approval of the exact package. Existing roots are never altered. */
export async function applyPrivateOwnerStorage(reviewedDigest:string,root?:string){
 const plan=await planPrivateOwnerStorage(root);if(plan.digest!==reviewedDigest||plan.existingRoot)throw Error('Review the exact fresh-directory setup before applying.');
 await mkdir(plan.root);await protectWindowsLaunchDirectory(plan.root);await mkdir(plan.ownerDirectory);
 await assertWindowsLaunchParent(plan.ownerDirectory);await assertWindowsLaunchPrivacy([plan.root,plan.ownerDirectory]);
 return {root:plan.root,ownerDirectory:plan.ownerDirectory,private:true,environmentChanged:false,sessionsCopied:false,serviceRestarted:false,credentialsCopied:false,modelsStarted:false};
}
