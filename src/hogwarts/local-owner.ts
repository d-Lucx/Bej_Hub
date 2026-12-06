import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, unlink, readdir, open } from 'node:fs/promises';
import { join,isAbsolute,resolve } from 'node:path';

export const ownerDirectory = () => {
  const configured=process.env.BEJ_HOGWARTS_OWNER_DIRECTORY;
  if(configured===undefined)return join(process.cwd(),'data','hogwarts-owner');
  if(!isAbsolute(configured)||resolve(configured)!==configured||configured.startsWith('\\\\')||configured.slice(2).includes(':'))throw Error('Verify the configured private owner-session directory.');
  return configured;
};
const digest = (value:string) => createHash('sha256').update(value).digest('hex');
const safeEqual = (a:string,b:string) => a.length===b.length && timingSafeEqual(Buffer.from(a),Buffer.from(b));
export async function createOwnerBootstrap(directory = ownerDirectory(), now = Date.now()) {
  await mkdir(directory,{recursive:true,mode:0o700});
  const code = randomBytes(24).toString('base64url');
  const next = join(directory,`bootstrap-${randomBytes(8).toString('hex')}.tmp`);
  await writeFile(next,JSON.stringify({hash:digest(code),expires:now+10*60*1000}),{mode:0o600,flag:'wx'});
  await rename(next,join(directory,'bootstrap.json'));
  return code;
}
export async function consumeOwnerBootstrap(code:string,directory=ownerDirectory(),now=Date.now()):Promise<string|null> {
  if (!/^[\w-]{32}$/.test(code)) return null;
  // Exclusive creation serializes consumers across Windows processes too.
  const lockPath=join(directory,'consume.lock');
  let lock:Awaited<ReturnType<typeof open>>|undefined;
  let raw: {hash:string;expires:number};
  try {
    lock=await open(lockPath,'wx',0o600);
    raw = JSON.parse(await readFile(join(directory,'bootstrap.json'),'utf8'));
    if (raw.expires<=now || !safeEqual(raw.hash,digest(code))) return null;
    await unlink(join(directory,'bootstrap.json'));
    const token = randomBytes(32).toString('base64url');
    await writeFile(join(directory,`session-${digest(token)}.json`),JSON.stringify({expires:now+8*60*60*1000}),{mode:0o600,flag:'wx'});
    return token;
  } catch { return null; }
  finally { if(lock){await lock.close();await unlink(lockPath).catch(()=>{});} }
}
export function trustedLocal(request:Request,mutation=false) {
  const host=request.headers.get('host');
  if (!['127.0.0.1:3000','localhost:3000'].includes(host??'')) return false;
  const origin=request.headers.get('origin');
  const fetchSite=request.headers.get('sec-fetch-site');
  return (!fetchSite || fetchSite==='same-origin' || fetchSite==='none') && (origin===`http://${host}` || (!mutation && !origin));
}
export async function localOwnerAccess(request:Request,directory=ownerDirectory(),now=Date.now()) {
  if (!trustedLocal(request)) return false;
  const token=request.headers.get('cookie')?.split(';').map(item=>item.trim()).find(item=>item.startsWith('bej_hogwarts='))?.slice(13);
  if (!token || !/^[\w-]{43}$/.test(token)) return false;
  try { const session=JSON.parse(await readFile(join(directory,`session-${digest(token)}.json`),'utf8'));return typeof session.expires==='number'&&session.expires>now; } catch { return false; }
}
export async function revokeOwnerSessions(directory=ownerDirectory()) {
  for (const name of await readdir(directory).catch(()=>[] as string[])) if (/^(session-[a-f0-9]{64}\.json|bootstrap\.json)$/.test(name)) await unlink(join(directory,name));
}
/** Explicit recovery only after the local Hub service is stopped. */
export async function resetOwnerAccess(directory=ownerDirectory()) {
  await revokeOwnerSessions(directory);
  await unlink(join(directory,'consume.lock')).catch(error=>{if(error.code!=='ENOENT')throw error;});
}
export async function endOwnerSession(request:Request) {
  const token=request.headers.get('cookie')?.split(';').map(v=>v.trim()).find(v=>v.startsWith('bej_hogwarts='))?.slice(13);
  if (token&&/^[\w-]{43}$/.test(token)) await unlink(join(ownerDirectory(),`session-${digest(token)}.json`)).catch(()=>{});
}
