import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createResearchLaunchHandlers} from '../src/hogwarts/research-launch-handler.ts';
import {retainLaunchPreview} from '../src/hogwarts/research-launch-controller.ts';

test('full preview retention stays bounded while admitting an authenticated withdrawal',()=>{
 const previews=new Map<string,number>();for(let i=0;i<64;i++)retainLaunchPreview(previews,String(i),i,false);
 assert.throws(()=>retainLaunchPreview(previews,'overflow',65,false));assert.equal(previews.size,64);
 retainLaunchPreview(previews,'withdraw',66,true);assert.equal(previews.size,64);assert.equal(previews.has('0'),false);assert.equal(previews.get('withdraw'),66);
});

const projectId='1'.repeat(24),previewId='2'.repeat(48),commandDigest='3'.repeat(64);
function request(method='GET',body?:unknown,query='?projectId='+projectId,origin='http://localhost:3000'){
 return new Request('http://localhost:3000/api/hogwarts/research-launch'+query,{method,headers:{host:'localhost:3000',origin,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
}
test('launch HTTP boundary refuses untrusted requests before touching controller authority',async()=>{
 let calls=0;const controller={preview:async()=>{calls++;return {};},approve:async()=>{calls++;return {};},revoke:async()=>{calls++;return {};}};
 const denied=createResearchLaunchHandlers({authorize:async()=>false,controller});
 assert.equal((await denied.GET(request())).status,401);
 assert.equal((await denied.POST(request('POST',{action:'approve_launch',previewId,commandDigest,credentialStaging:true},'', 'http://evil.test'))).status,403);
 assert.equal((await createResearchLaunchHandlers({localMode:()=>false,authorize:async()=>true,controller}).GET(request())).status,403);
 assert.equal(calls,0);
});
test('launch HTTP boundary accepts only exact selectors and bounded explicit confirmations',async()=>{
 const seen:unknown[]=[];const controller={preview:async(_r:Request,input:unknown)=>{seen.push(input);return {status:'preview'};},approve:async(_r:Request,input:unknown)=>{seen.push(input);return {status:'registered'};},revoke:async(_r:Request,input:unknown)=>{seen.push(input);return {status:'revoked'};}};
 const api=createResearchLaunchHandlers({authorize:async()=>true,controller});
 for(const query of ['', '?projectId='+projectId+'&projectId='+projectId,'?projectId='+projectId+'&executable=evil','?projectId='+projectId+'&runId=../evil'])assert.equal((await api.GET(request('GET',undefined,query))).status,400);
 const review=await api.GET(request());assert.equal(review.status,200);assert.match(review.headers.get('cache-control')!,/private, no-store/);assert.deepEqual(seen.pop(),{projectId});
 assert.equal((await api.GET(request('GET',undefined,'?projectId='+projectId+'&attempt=next'))).status,200);
 assert.deepEqual(seen.pop(),{projectId,attempt:'next'});
 assert.equal((await api.GET(request('GET',undefined,'?projectId='+projectId+'&attempt=next&runId=research-'+'a'.repeat(32)))).status,400);
 for(const input of [{action:'record_probe'},{action:'approve_launch',previewId,commandDigest},{action:'approve_launch',previewId,commandDigest,credentialStaging:true,run:{}},{action:'revoke_launch',previewId,commandDigest,credentialStaging:true}])assert.equal((await api.POST(request('POST',input,''))).status,400);
 assert.equal((await api.POST(request('POST',{action:'approve_launch',previewId,commandDigest,credentialStaging:true},'?projectId='+projectId))).status,400);
 assert.equal((await api.POST(request('POST',{action:'approve_launch',previewId,commandDigest,credentialStaging:true},''))).status,200);
 assert.deepEqual(seen.pop(),{previewId,commandDigest,credentialStaging:true});
 assert.equal((await api.POST(request('POST',{action:'revoke_launch',previewId,commandDigest},''))).status,200);
 assert.deepEqual(seen.pop(),{previewId,commandDigest});
 const oversized=new Request('http://localhost:3000/api/hogwarts/research-launch',{method:'POST',headers:{host:'localhost:3000',origin:'http://localhost:3000','content-type':'application/json'},body:' '.repeat(5000)+JSON.stringify({action:'revoke_launch',previewId,commandDigest})});
 assert.equal((await api.POST(oversized)).status,400);assert.equal(seen.length,0);
});
test('launch HTTP boundary rechecks owner after review and redacts private failures',async()=>{
 let checks=0;const controller={preview:async()=>({private:'not delivered'}),approve:async()=>({}),revoke:async()=>({})};
 const changed=createResearchLaunchHandlers({authorize:async()=>++checks===1,controller});assert.equal((await changed.GET(request())).status,401);
 const broken=createResearchLaunchHandlers({authorize:async()=>true,controller:{...controller,preview:async()=>{throw Error('private account secret');}}});
 const result=await broken.GET(request());assert.equal(result.status,409);assert.doesNotMatch(await result.text(),/private account secret/);
});

test('approve and run accepts only the combined owner decision over the same origin',async()=>{
 let calls=0,owner=true;
 const input={previewId,commandDigest,credentialStaging:true};
 const api=createResearchLaunchHandlers({authorize:async()=>owner,controller:{preview:async()=>({}),approve:async()=>assert.fail('Unexpected grant-only request'),revoke:async()=>({}),
  async approveAndRun(_request,decision,confirmOwner){calls++;assert.deepEqual(decision,input);assert.equal(await confirmOwner(),true);return {status:'completed'};}
 }});
 const command={action:'approve_and_run',...input};
 assert.equal((await api.POST(request('POST',command,'','http://evil.test'))).status,403);
 assert.equal((await api.POST(request('POST',{...command,credentialStaging:false},''))).status,400);
 owner=false;
 assert.equal((await api.POST(request('POST',command,''))).status,401);
 assert.equal(calls,0);
 owner=true;
 const result=await api.POST(request('POST',command,''));
 assert.equal(result.status,200);assert.equal(calls,1);
 assert.equal(result.headers.get('cache-control'),'private, no-store');
});

test('starting requires a separate local owner POST for one registered run',async()=>{
 const input={projectId,runId:'research-'+'a'.repeat(32),registrationId:'b'.repeat(48)};
 let calls=0,owner=true;
 const controller={
  preview:async()=>({}),approve:async()=>({}),revoke:async()=>({}),
  start:async(_request:Request,selected:unknown,recheck:()=>Promise<boolean>)=>{
   calls++;
   assert.deepEqual(selected,input);
   if(!await recheck())throw Error('private local evidence');
   return {status:'completed',...input};
  }
 };
 const api=createResearchLaunchHandlers({authorize:async()=>owner,controller});
 const start={action:'start_research',...input};
 assert.equal((await api.GET(request())).status,200);
 assert.equal((await api.POST(request('POST',{...start,model:'other'},''))).status,400);
 assert.equal((await api.POST(request('POST',start,'','http://evil.test'))).status,403);
 owner=false;
 assert.equal((await api.POST(request('POST',start,''))).status,401);
 assert.equal(calls,0);
 owner=true;
 const result=await api.POST(request('POST',start,''));
 assert.equal(result.status,200);assert.deepEqual(await result.json(),{status:'completed',...input});assert.equal(calls,1);
});
