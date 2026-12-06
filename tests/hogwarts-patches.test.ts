import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,link,mkdir,rm,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {publishExecutionPatch,readExecutionPatch,executionPatchDirectory} from '../src/hogwarts/execution-patches.ts';
const sha=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
const object=(content='proposed replacement')=>({version:1 as const,projectId:'1'.repeat(24),taskId:'2'.repeat(24),runId:'patch-run-00001',inputManifestDigest:'3'.repeat(64),workspaceRef:'workspace:'+'4'.repeat(64),fileId:'5'.repeat(64),beforeDigest:'6'.repeat(64),afterDigest:sha(content),replacementBase64:Buffer.from(content).toString('base64')});
async function fixture(fn:(directory:string,base:string)=>Promise<void>){const base=await mkdtemp(join(tmpdir(),'hw-patch-'));try{await fn(join(base,'patches'),base);}finally{await rm(base,{recursive:true,force:true});}}
test('patch objects bind canonical envelope and replacement bytes without touching a source',()=>fixture(async directory=>{
 const envelope=object(),receipt=await publishExecutionPatch(envelope,{directory});assert.equal(receipt.reference,'patch:'+sha(JSON.stringify(envelope)));
 assert.deepEqual(await readExecutionPatch(receipt.reference,{directory}),envelope);
 assert.deepEqual(await publishExecutionPatch(envelope,{directory}),receipt);
 assert.equal((await readdir(directory)).filter(v=>v.endsWith('.json')).length,1);
 assert.equal(executionPatchDirectory(),join(process.cwd(),'data','hogwarts-execution','patches'));
}));
test('invalid envelope, noncanonical base64, wrong digest and oversized content refuse publication',()=>fixture(async directory=>{
 for(const value of [{...object(),path:'../private'},{...object(),afterDigest:'0'.repeat(64)},{...object(),replacementBase64:'cA'},{...object(),replacementBase64:Buffer.alloc(2097153).toString('base64')}])await assert.rejects(publishExecutionPatch(value,{directory}));
}));
test('corrupt or noncanonical existing objects are retained and never overwritten',()=>fixture(async directory=>{
 const envelope=object(),receipt=await publishExecutionPatch(envelope,{directory}),path=join(directory,receipt.reference.slice(6)+'.json');
 for(const content of ['{}',JSON.stringify(envelope,null,2)]){await writeFile(path,content);await assert.rejects(readExecutionPatch(receipt.reference,{directory}));await assert.rejects(publishExecutionPatch(envelope,{directory}));assert.equal(await readFile(path,'utf8'),content);}
 await assert.rejects(readExecutionPatch('patch:../escape',{directory}));
}));
test('hard linked artifacts and linked directory components are refused',()=>fixture(async(directory,base)=>{
 const envelope=object(),receipt=await publishExecutionPatch(envelope,{directory}),path=join(directory,receipt.reference.slice(6)+'.json');await link(path,join(base,'alias.json'));
 await assert.rejects(readExecutionPatch(receipt.reference,{directory}));await assert.rejects(publishExecutionPatch(envelope,{directory}));
}));
test('unknown staging and busy lock evidence is retained without recovery guesses',()=>fixture(async directory=>{
 await mkdir(directory);await writeFile(join(directory,'publish.lock'),'unknown');await writeFile(join(directory,'staging-unknown'),'evidence');await assert.rejects(publishExecutionPatch(object(),{directory}));assert.equal(await readFile(join(directory,'publish.lock'),'utf8'),'unknown');assert.equal(await readFile(join(directory,'staging-unknown'),'utf8'),'evidence');
}));

// Real filesystem failures retain unpublished bytes for explicit recovery.
test('failed staged sync retains evidence and never reports a published patch',async context=>fixture(async(directory,base)=>{
 const probe=await import('node:fs/promises').then(fs=>fs.open(join(base,'probe'),'wx')),prototype=Object.getPrototypeOf(probe);await probe.close();let injected=false;
 context.mock.method(prototype,'sync',async()=>{injected=true;throw Error('synthetic sync failure');});
 try{await assert.rejects(publishExecutionPatch(object(),{directory}));assert.equal(injected,true);}finally{context.mock.restoreAll();}
 const names=await readdir(directory);assert(names.some(v=>v.startsWith('staging-')));assert.equal(names.some(v=>v.endsWith('.json')),false);
}));
test('linked patch store aliases and artifact symlinks are refused',()=>fixture(async(directory,base)=>{
 const {symlink,unlink}=await import('node:fs/promises');const receipt=await publishExecutionPatch(object(),{directory}),alias=join(base,'alias');await symlink(directory,alias,process.platform==='win32'?'junction':'dir');
 await assert.rejects(readExecutionPatch(receipt.reference,{directory:alias}));await assert.rejects(publishExecutionPatch(object(),{directory:alias}));
 const path=join(directory,receipt.reference.slice(6)+'.json'),outside=join(base,'outside.json');await writeFile(outside,await readFile(path));await unlink(path);
 // Directory junction at an object pathname also exercises the linked-object denial on Windows.
 await symlink(base,path,process.platform==='win32'?'junction':'dir');await assert.rejects(readExecutionPatch(receipt.reference,{directory}));await assert.rejects(publishExecutionPatch(object(),{directory}));assert.equal(await readFile(outside,'utf8'),JSON.stringify(object()));
}));
