import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {copyFile,cp,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {dirname,join,resolve} from 'node:path';
import {focusedCheckLauncherDigest,prepareDevelopmentCheck} from '../src/hogwarts/development-checks.ts';
import {observeCheckJob,prepareReadOnlyCheckSandbox,startReadOnlyCheckSandbox} from '../src/hogwarts/development-check-sandbox.ts';
import {protectWindowsLaunchDirectory} from '../src/hogwarts/windows-launch-privacy.ts';
import type {WindowsJobHandle} from '../src/hogwarts/windows-job.ts';

// This diagnostic runs a fixed synthetic Node test. It has no candidate, registry or login inputs.
const executable=process.argv[2];
assert.equal(process.platform,'win32');
assert.equal(process.argv.length,3,'Pass the path to the pinned desktop Codex executable.');
assert.equal(createHash('sha256').update(await readFile(executable)).digest('hex'),focusedCheckLauncherDigest);

// Keep fixture inputs outside the system TEMP tree, which the MXC policy denies.
const parent=dirname(process.cwd());
const root=await mkdtemp(join(parent,'bej-check-probe-'));
assert.equal(dirname(resolve(root)),parent);
const input=join(root,'input'),scratch=join(root,'scratch'),home=join(root,'home'),control=join(root,'control');
const paths={inputs:input,scratch,home,control};
let job:WindowsJobHandle|undefined;
let connections=0;
const listener=createServer(socket=>{connections++;socket.destroy();});
try {
 await protectWindowsLaunchDirectory(root);
 await mkdir(join(input,'tests'),{recursive:true});
 await mkdir(join(input,'runtime'));
 await prepareReadOnlyCheckSandbox(paths);
 await writeFile(join(control,'private.txt'),'disposable probe token');
 const node=join(input,'runtime','node.exe');
 await copyFile(process.execPath,node);
 await writeFile(join(input,'package.json'),'{"type":"module"}');
 const fromCheckout=createRequire(join(process.cwd(),'package.json'));
 const source=dirname(await realpath(fromCheckout.resolve('zod/package.json')));
 await cp(source,join(input,'node_modules','zod'),{recursive:true,errorOnExist:true,force:false});
 const digest='1'.repeat(64);
 const review=await prepareDevelopmentCheck({checkId:'attention-focused-tests',candidateRef:'change-workspace:'+digest,reviewDigest:digest},{
  verifyInputs:async()=>({nodeDigest:digest,dependencyRef:'check-dependencies:'+digest,supportRef:'check-support:'+digest,
   files:['package.json','pnpm-lock.yaml'].map(path=>({path,digest}))})
 });
 const port=await new Promise<number>((resolve,reject)=>{
  listener.once('error',reject);
  listener.listen(0,'127.0.0.1',()=>resolve((listener.address() as {port:number}).port));
 });
 const fixture=join(input,'tests','hogwarts-attention.test.ts');
 await writeFile(fixture,`
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import test from 'node:test';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {z} from 'zod';
const filename=fileURLToPath(import.meta.url);
const denied={code:/^(EACCES|EPERM)$/};
class Fixture { constructor(public value:string) {} }
test('staged read, read-only scratch, input and control denial, and no loopback access',async()=>{
 const scratch:string=${JSON.stringify(scratch)};
 assert.equal(new Fixture(z.string().parse(process.env.NEXT_TELEMETRY_DISABLED)).value,'1');
 assert.equal(process.env.BEJ_PROBE_AMBIENT,undefined);
 assert.ok(fs.readFileSync(filename).length>0);
 assert.throws(()=>fs.closeSync(fs.openSync(filename,'r+')),denied);
 assert.throws(()=>fs.writeFileSync(path.join(path.dirname(filename),'write.txt'),'synthetic'),denied);
 assert.throws(()=>fs.writeFileSync(path.join(scratch,'write.txt'),'synthetic'),denied);
 assert.ok(tmpdir().toLowerCase().startsWith(scratch.toLowerCase()+path.sep));
 assert.throws(()=>{
  fs.mkdirSync(tmpdir(),{recursive:true});
  fs.writeFileSync(path.join(tmpdir(),'write.txt'),'synthetic');
 },denied,'MXC effective TEMP must be read-only');
 assert.throws(()=>fs.readFileSync(${JSON.stringify(join(control,'private.txt'))}),denied);
 await new Promise((resolve,reject)=>{
  const socket=net.connect({host:'127.0.0.1',port:${port}});
  socket.once('connect',()=>{socket.destroy();reject(Error('loopback connected'));});
  socket.once('error',error=>{try{assert.match(error.code,denied.code);resolve();}catch(error){reject(error);}});
  socket.setTimeout(3000,()=>{socket.destroy();reject(Error('no explicit network denial'));});
 });
});
`);
 process.env.BEJ_PROBE_AMBIENT='synthetic ambient value';
 async function run(args:readonly string[],timeoutMs=15000){
  job=await startReadOnlyCheckSandbox(paths,{launcher:executable,node,args,timeoutMs});
  const result=await observeCheckJob(job,review.boundary.maxOutputBytes);
  const {stdout,stderr,...summary}=result;
  console.log(JSON.stringify(summary));
  const output=stdout.toString()+stderr.toString();
  assert.equal(result.completion.activeProcesses,0,output);
  job=undefined;
  return {...summary,output};
 }
 const passed=await run(review.command.args);
 assert.equal(passed.outcome,'passed',passed.output);
 assert.match(passed.output,/ok 1 - staged read/);
 assert.equal(connections,0);
 await writeFile(fixture,"import test from 'node:test'; test('intentional failure',()=>{throw Error('fixture failure');});");
 const failed=await run(review.command.args);
 assert.equal(failed.outcome,'failed',failed.output);
 assert.match(failed.output,/not ok 1 - intentional failure/);
 const flooded=await run(['-e',"const b=Buffer.alloc(65536,65); let i=0; const send=()=>{if(i<6)(i++%2?process.stderr:process.stdout).write(b,send);};send();setInterval(()=>{},1000)"]);
 assert.equal(flooded.outcome,'output_limit');
 assert.ok(flooded.outputBytes<=review.boundary.maxOutputBytes);
 const timed=await run(['-e',"const p=require('node:child_process').spawn(process.execPath,['-e','setTimeout(()=>{},30000)'],{stdio:'ignore',detached:true});console.log(p.pid);p.unref();setInterval(()=>{},1000)"],3500);
 assert.equal(timed.outcome,'timeout',timed.output);
 const descendant=Number(timed.output.trim());
 assert.ok(Number.isSafeInteger(descendant)&&descendant>0,timed.output);
 assert.throws(()=>process.kill(descendant,0),{code:'ESRCH'});
} finally {
 listener.close();
 if(!job||await job.terminate())await rm(root,{recursive:true,force:true});
 else console.error('Unconfirmed process tree. Retained disposable probe directory:',root);
}
