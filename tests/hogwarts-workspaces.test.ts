import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,rmdir,readdir,link,symlink,open} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {prepareExecutionInputs,captureExecutionInputs,type ExecutionInputContext} from '../src/hogwarts/execution-inputs.ts';
import {sealExecutionWorkspace,verifyExecutionWorkspace} from '../src/hogwarts/execution-workspaces.ts';

async function fixture(run:(ctx:ExecutionInputContext,directory:string,base:string)=>Promise<void>){
 const base=await mkdtemp(join(tmpdir(),'hw-workspace-'));try{
 const repository=join(base,'repo'),vault=join(base,'vault');await mkdir(join(repository,'src'),{recursive:true});await mkdir(vault);
 await writeFile(join(repository,'src/a.ts'),'approved project bytes\n');await writeFile(join(repository,'.env'),'secret not selected');await writeFile(join(vault,'note.md'),'private note not selected');
 await run({projectId:'1'.repeat(24),taskId:'2'.repeat(24),taskRevision:'3'.repeat(64),repository,vaultRoots:[vault],policy:{model:'owner-model',allowedPaths:['src/a.ts'],tools:['read_files'],maxMinutes:1,tokenBudget:100,maxCostUsd:0}},join(base,'store'),base);
 }finally{await rm(base,{recursive:true,force:true});}
}
const location=(directory:string,reference:string)=>join(directory,reference.split(':')[1]);

test('same-handle capture returns only exact approved bytes and refuses a stale manifest',()=>fixture(async ctx=>{
 const expected=await prepareExecutionInputs(ctx),captured=await captureExecutionInputs(ctx,expected);
 assert.equal(captured.files.length,1);assert.equal(captured.files[0].path,'src/a.ts');assert.equal(captured.files[0].content.toString(),'approved project bytes\n');
 await writeFile(join(ctx.repository,'src/a.ts'),'changed');await assert.rejects(captureExecutionInputs(ctx,expected),/input|changed|stale/i);
}));

test('publication copies only approved files, verifies exact bytes and safely reuses the same snapshot',()=>fixture(async(ctx,directory,base)=>{
 const expected=await prepareExecutionInputs(ctx),sealed=await sealExecutionWorkspace(ctx,expected,{directory});
 assert.match(sealed.reference,/^workspace:[a-f0-9]{64}$/);assert.equal(sealed.fileCount,1);assert.equal(sealed.inputManifestDigest,expected.digest);assert.doesNotMatch(JSON.stringify(sealed),new RegExp(base.replaceAll('\\','\\\\')));
 const root=location(directory,sealed.reference);assert.deepEqual((await readdir(root)).sort(),['inputs','seal.json']);assert.deepEqual(await readdir(join(root,'inputs')),['src']);assert.equal(await readFile(join(root,'inputs/src/a.ts'),'utf8'),'approved project bytes\n');
 assert.equal(await verifyExecutionWorkspace(sealed.reference,expected,{directory}),true);assert.deepEqual(await sealExecutionWorkspace(ctx,expected,{directory}),sealed);
 await writeFile(join(ctx.repository,'src/a.ts'),'owner edits after capture');assert.equal(await verifyExecutionWorkspace(sealed.reference,expected,{directory}),true);assert.equal(await readFile(join(root,'inputs/src/a.ts'),'utf8'),'approved project bytes\n');
 await assert.rejects(sealExecutionWorkspace(ctx,expected,{directory}));
}));

test('stale approval inputs never publish a workspace or return content',()=>fixture(async(ctx,directory)=>{
 const expected=await prepareExecutionInputs(ctx);await writeFile(join(ctx.repository,'src/a.ts'),'different');
 await assert.rejects(sealExecutionWorkspace(ctx,expected,{directory}),/input|workspace/i);
 assert.deepEqual(await readdir(directory).catch(()=>[]),[]);
}));

test('controller private data storage inside Hub remains excluded from subsequent input capture',()=>fixture(async ctx=>{
 const directory=join(ctx.repository,'data','hogwarts-execution','workspaces'),expected=await prepareExecutionInputs(ctx);
 const sealed=await sealExecutionWorkspace(ctx,expected,{directory});assert.equal(await verifyExecutionWorkspace(sealed.reference,expected,{directory}),true);
 assert.deepEqual(await prepareExecutionInputs(ctx),expected);assert.deepEqual(await sealExecutionWorkspace(ctx,expected,{directory}),sealed);
}));

test('busy or unknown publication ownership is retained without automatic recovery',()=>fixture(async(ctx,directory)=>{
 const expected=await prepareExecutionInputs(ctx);await mkdir(directory);await writeFile(join(directory,'publish.lock'),'existing controller evidence');
 await assert.rejects(sealExecutionWorkspace(ctx,expected,{directory}),/busy|publication/i);
 assert.equal(await readFile(join(directory,'publish.lock'),'utf8'),'existing controller evidence');assert.deepEqual(await readdir(directory),['publish.lock']);
}));

test('changed bytes, extra files/directories and malformed seals fail verification without repair',()=>fixture(async(ctx,directory)=>{
 const expected=await prepareExecutionInputs(ctx),sealed=await sealExecutionWorkspace(ctx,expected,{directory}),root=location(directory,sealed.reference);
 await writeFile(join(root,'inputs/src/a.ts'),'tampered');await assert.rejects(verifyExecutionWorkspace(sealed.reference,expected,{directory}));
 await writeFile(join(root,'inputs/src/a.ts'),'approved project bytes\n');await writeFile(join(root,'inputs/extra.txt'),'unexpected');await assert.rejects(verifyExecutionWorkspace(sealed.reference,expected,{directory}));await rm(join(root,'inputs/extra.txt'));
 await mkdir(join(root,'inputs/extra'));await assert.rejects(verifyExecutionWorkspace(sealed.reference,expected,{directory}));await rmdir(join(root,'inputs/extra'));
 await writeFile(join(root,'seal.json'),'{}');await assert.rejects(verifyExecutionWorkspace(sealed.reference,expected,{directory}));await assert.rejects(sealExecutionWorkspace(ctx,expected,{directory}));
 assert.equal(await readFile(join(root,'seal.json'),'utf8'),'{}');
}));

test('wrong references/manifests, unsafe stores and linked source/storage paths are refused',()=>fixture(async(ctx,directory,base)=>{
 const expected=await prepareExecutionInputs(ctx);
 for(const reference of ['../escape','workspace:../escape','workspace:'+'0'.repeat(64)])await assert.rejects(verifyExecutionWorkspace(reference,expected,{directory}));
 for(const store of [ctx.repository,base,ctx.vaultRoots[0],join(ctx.vaultRoots[0],'store'),join(ctx.repository,'src')])await assert.rejects(sealExecutionWorkspace(ctx,expected,{directory:store}));
 await mkdir(directory);const alias=join(base,'store-alias');await symlink(directory,alias,process.platform==='win32'?'junction':'dir');await assert.rejects(sealExecutionWorkspace(ctx,expected,{directory:alias}));
 await link(join(ctx.repository,'src/a.ts'),join(base,'hardlinked.ts'));await assert.rejects(sealExecutionWorkspace(ctx,expected,{directory}));
}));

test('linked snapshot files are refused, even when bytes match the seal',()=>fixture(async(ctx,directory,base)=>{
 const expected=await prepareExecutionInputs(ctx),sealed=await sealExecutionWorkspace(ctx,expected,{directory});
 const file=join(location(directory,sealed.reference),'inputs/src/a.ts');await link(file,join(base,'snapshot-link.ts'));
 await assert.rejects(verifyExecutionWorkspace(sealed.reference,expected,{directory}));
}));

test('an earlier snapshot file changing during later verification invalidates the seal',async context=>fixture(async(ctx,directory)=>{
 await writeFile(join(ctx.repository,'src/b.ts'),'WORKSPACE SECOND');const scope={...ctx,policy:{...ctx.policy,allowedPaths:['src/a.ts','src/b.ts']}};
 const expected=await prepareExecutionInputs(scope),sealed=await sealExecutionWorkspace(scope,expected,{directory}),root=location(directory,sealed.reference);
 const probe=await open(join(root,'inputs/src/a.ts'),'r');const prototype=Object.getPrototypeOf(probe);await probe.close();const original=prototype.read;let changed=false;
 context.mock.method(prototype,'read',async function(this:unknown,...args:unknown[]){const result=await Reflect.apply(original,this,args) as {bytesRead:number};if(!changed&&result.bytesRead>0&&(args[0] as Buffer).subarray(0,result.bytesRead).toString()==='WORKSPACE SECOND'){changed=true;await writeFile(join(root,'inputs/src/a.ts'),'changed after verification');}return result;});
 try{await assert.rejects(verifyExecutionWorkspace(sealed.reference,expected,{directory}));assert.equal(changed,true);}finally{context.mock.restoreAll();}
}));

test('failed seal writes leave only unpublished staging evidence and release the publication lock',async context=>fixture(async(ctx,directory)=>{
 const expected=await prepareExecutionInputs(ctx),probe=await open(join(ctx.repository,'src/a.ts'),'r');const prototype=Object.getPrototypeOf(probe);await probe.close();
 const original=prototype.writeFile;let failed=false;
 context.mock.method(prototype,'writeFile',async function(this:unknown,...args:unknown[]){if(typeof args[0]==='string'&&args[0].startsWith('{"version":1,"inputManifest":')){failed=true;throw Error('synthetic seal write failure');}return Reflect.apply(original,this,args);});
 try{await assert.rejects(sealExecutionWorkspace(ctx,expected,{directory}));assert.equal(failed,true);}finally{context.mock.restoreAll();}
 const names=await readdir(directory);assert.equal(names.includes('publish.lock'),false);assert(names.every(name=>name.startsWith('staging-')));assert.equal(names.length,1);
 const sealed=await sealExecutionWorkspace(ctx,expected,{directory});assert.equal(await verifyExecutionWorkspace(sealed.reference,expected,{directory}),true);
}));
