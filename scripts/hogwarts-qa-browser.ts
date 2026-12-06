import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,isAbsolute,join,relative,resolve,sep} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {captureDevelopmentWorkspace} from '../src/hogwarts/development-workspace.ts';
import {inspectIndependentQaCandidate} from '../src/hogwarts/independent-qa-review.ts';
import {ledgerDigest} from '../src/hogwarts/run-ledger-contracts.ts';

const [runId,changeDigest,browser,...extra]=process.argv.slice(2);
const local=runId==='--identity-boundary';
const chrome=local?changeDigest:browser;
if(!chrome||!isAbsolute(chrome)||resolve(chrome)!==chrome||!chrome.toLowerCase().endsWith('chrome.exe')||extra.length||(local?browser!==undefined:!runId||!changeDigest)){
 throw Error('Provide the completed Development run ID, exact change digest and absolute Chrome path, or --identity-boundary and the absolute Chrome path.');
}
const required=['app/hogwarts/attention-desk.tsx','app/hogwarts/hogwarts.css','app/hogwarts/project-board.tsx','src/hogwarts/attention.ts'];
const source=await (async()=>{
 if(local)return {files:new Map(await Promise.all(required.map(async path=>[path,await readFile(path)] as const))),metadata:{source:'working_checkout'}};
 const {candidate,ownerRoot,workspaces}=await inspectIndependentQaCandidate({runId,changeDigest});
 const revision=ledgerDigest(candidate.revision);
 const files=await captureDevelopmentWorkspace(candidate,{ownerRoot,baselineDirectory:workspaces,
  authorize:async binding=>ledgerDigest({...binding,id:candidate.revision.id})===revision});
 return {files,metadata:{runId,changeDigest,candidateRef:candidate.reference}};
})();
const {files}=source;
if(required.some(path=>!files.has(path)))throw Error('The selected source lacks required browser files.');
const require=createRequire(import.meta.url);
type ModuleLoader={onLoad:(options:{filter:RegExp},load:(input:{path:string})=>{contents:Uint8Array;loader:'ts'|'tsx';resolveDir:string}|undefined)=>void};
const {build}=createRequire(require.resolve('tsx/package.json'))('esbuild');
const loaded=new Set<string>();
const output:{outputFiles:{contents:Uint8Array}[]}=await build({entryPoints:['scripts/fixtures/hogwarts-attention-browser-fixture.tsx'],bundle:true,write:false,
 platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'fixture-source',setup(plugin:ModuleLoader){
  plugin.onLoad({filter:/\.[jt]sx?$/},({path})=>{
   const name=relative(process.cwd(),path).split(sep).join('/'),bytes=files.get(name);
   if(!bytes)return;
   loaded.add(name);
   return {contents:bytes,loader:name.endsWith('.tsx')?'tsx':'ts',resolveDir:dirname(path)};
  });
 }}]});
if(required.filter(path=>!path.endsWith('.css')).some(path=>!loaded.has(path))||output.outputFiles.length!==1)throw Error('The browser bundle did not use the selected source modules.');
const bundle=output.outputFiles[0].contents,css=files.get(required[1])!;
const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/fixture.css"><main class="hw" id="fixture"></main><script defer src="/fixture.js"></script>';
const assets=new Map([['/',['text/html',Buffer.from(html)]],['/fixture.css',['text/css',css]],['/fixture.js',['text/javascript',Buffer.from(bundle)]]] as const);
const server=createServer((request,response)=>{
 const item=assets.get(new URL(request.url??'/', 'http://127.0.0.1').pathname as '/'|'/fixture.css'|'/fixture.js');
 if(request.method!=='GET'||!item){response.writeHead(404).end();return;}
 response.writeHead(200,{'Content-Type':item[0],'Cache-Control':'no-store',
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'"});
 response.end(item[1]);
});

type Reply={id?:number;result?:Record<string,unknown>;error?:{message:string}};
async function devtools(url:string){
 const socket=new WebSocket(url),replies=new Map<number,(reply:Reply)=>void>();
 let sequence=0;
 socket.addEventListener('message',event=>{const reply=JSON.parse(String(event.data)) as Reply;if(reply.id)replies.get(reply.id)?.(reply);});
 await new Promise<void>((accept,reject)=>{
  const timeout=setTimeout(()=>reject(Error('Chrome DevTools connection timed out.')),5000);
  socket.addEventListener('open',()=>{clearTimeout(timeout);accept();},{once:true});
  socket.addEventListener('error',()=>{clearTimeout(timeout);reject(Error('Chrome DevTools connection failed.'));},{once:true});
 });
 return {close:()=>{
  if(socket.readyState!==WebSocket.OPEN)return;
  socket.send(JSON.stringify({id:++sequence,method:'Browser.close'}));
  socket.close();
 },async command(method:string,params:object={}){
  const id=++sequence;
  return new Promise<Record<string,unknown>>((accept,reject)=>{
   const timer=setTimeout(()=>{replies.delete(id);reject(Error('Chrome command timed out: '+method));},6000);
   replies.set(id,reply=>{
    clearTimeout(timer);replies.delete(id);
    if(reply.error)reject(Error(reply.error.message));else accept(reply.result??{});
   });
   socket.send(JSON.stringify({id,method,params}));
  });
 }};
}

const temporary=resolve(tmpdir()),profile=await mkdtemp(join(temporary,'bej-qa-browser-'));
let child:ReturnType<typeof spawn>|undefined,closePage:(()=>void)|undefined;
try{
 server.listen(0,'127.0.0.1');
 await once(server,'listening');
 const address=server.address();
 assert.ok(address&&typeof address!=='string');
 const url='http://127.0.0.1:'+address.port+'/';
 child=spawn(chrome,['--headless=new','--disable-background-networking','--disable-extensions','--disable-sync','--no-proxy-server',
  '--no-first-run','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],
 {windowsHide:true,stdio:'ignore'});
 let launchError:Error|undefined;
 child.once('error',error=>{launchError=error;});
 let browserPort='';
 for(let attempt=0;attempt<80&&!browserPort;attempt++){
  if(launchError)throw launchError;
  if(child.exitCode!==null)throw Error('The disposable Chrome process exited before setup.');
  browserPort=(await readFile(join(profile,'DevToolsActivePort'),'utf8').catch(()=>'' )).split(/\r?\n/)[0];
  if(!browserPort)await delay(100);
 }
 assert.match(browserPort,/^\d{1,5}$/);
 const endpoint=await fetch('http://127.0.0.1:'+browserPort+'/json/list',{signal:AbortSignal.timeout(6000)});
 const targets=await endpoint.json() as {type:string;webSocketDebuggerUrl:string}[];
 const debuggerUrl=targets.find(item=>item.type==='page')?.webSocketDebuggerUrl;
 assert.ok(debuggerUrl?.startsWith('ws://127.0.0.1:'+browserPort+'/devtools/page/'));
 const page=await devtools(debuggerUrl!);
 closePage=page.close;
 const evaluate=async(code:string)=>{
  const response=await page.command('Runtime.evaluate',{expression:code,returnByValue:true,awaitPromise:true});
  if(response.exceptionDetails)throw Error('Browser fixture evaluation failed: '+code);
  return (response.result as {value?:unknown})?.value;
 };
 const until=async(code:string)=>{
  for(let attempt=0;attempt<60;attempt++){
   if(await evaluate(code))return;
   await delay(40);
  }
  const detail=await evaluate("({selection:document.querySelector('.hw-attention-project select')?.value,total:document.querySelector('.hw-attention-total')?.textContent,focus:document.activeElement?.tagName})");
  throw Error('Browser expectation unmet: '+code+' '+JSON.stringify(detail));
 };
 const keyboard=async(key:string,code:string,keyCode:number)=>{
  const params={key,code,windowsVirtualKeyCode:keyCode,nativeVirtualKeyCode:keyCode};
  await page.command('Input.dispatchKeyEvent',{...params,type:'rawKeyDown'});
  await page.command('Input.dispatchKeyEvent',{...params,type:'keyUp'});
 };
 const navigateSelect=async(direction:'ArrowDown'|'ArrowUp')=>{
  await evaluate(select+'.focus()');
  await keyboard(direction,direction,direction==='ArrowDown'?40:38);
  await keyboard('Enter','Enter',13);
 };
 const click=async(text:string,root='#attention')=>evaluate(`[...document.querySelectorAll(${JSON.stringify(root+' button')})].find(button=>button.textContent?.includes(${JSON.stringify(text)})).click()`);
 const select="document.querySelector('.hw-attention-project select')";
 const rows="document.querySelectorAll('.hw-attention-list > li').length";
 const total="document.querySelector('#attention .hw-attention-total')?.textContent";
 await page.command('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor:1,mobile:false});
 await page.command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await page.command('Page.navigate',{url});
 await until(select+'?.options.length === 4 && '+rows+' === 12');
 if(local){
  const alert="document.querySelector('#projects [role=alert]')";
  const refused=(kind:string)=>`${alert}?.textContent.includes('duplicate ${kind} ID') && document.activeElement===${alert} && !document.querySelector('#attention') && document.querySelector('.hw-project-fieldset').disabled && document.querySelector('.hw-project-picker select').options.length===1`;
  for(const kind of ['project','brief']){
   await evaluate(`window.qaFixture.setIdentityScenario('duplicate-${kind}')`);
   await click('Refresh project records','#projects');
   await until(refused(kind));
   await evaluate("window.qaFixture.setIdentityScenario('restore')");
   await click('Refresh project records','#projects');
   await until(select+'?.options.length === 4 && '+rows+' === 12');
  }
  await evaluate(`window.qaFixture.setIdentityScenario('malformed-save');
   const details=document.querySelector('.hw-project-create');
   details.open=true;
   const form=details.querySelector('form');
   form.elements.namedItem('name').value='Synthetic save';
   form.requestSubmit();`);
  await until(refused('brief'));
  assert.equal(await evaluate("window.qaFixture.requests.filter(request=>request.method==='POST').length"),1);
  await evaluate("window.qaFixture.setIdentityScenario('restore')");
  await click('Refresh project records','#projects');
  await until(select+'?.options.length === 4 && '+rows+' === 12');
  await page.command('Page.navigate',{url:url+'?restored'});
  await until(select+'?.options.length === 4 && '+rows+' === 12');
 }
 assert.equal(await evaluate(select+'.value'),'');
 assert.equal(await evaluate(select+".labels.length === 1 && "+select+".labels[0].textContent.toLowerCase().includes('project')"),true);
 assert.equal(await evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches && getComputedStyle("+select+").transitionDuration === '0s'"),true);
 assert.ok(Number(await evaluate("document.querySelector('#attention').getBoundingClientRect().right"))<=360);
 await navigateSelect('ArrowDown');
 await until(select+".value === 'aaaaaaaaaaaaaaaaaaaaaaaa' && "+total+"?.includes('13 total briefs')");
 await click('Show more');
 await until(rows+' === 13');
 await navigateSelect('ArrowDown');
 await until(select+".value === 'bbbbbbbbbbbbbbbbbbbbbbbb' && "+rows+" === 1 && "+total+"?.includes('1 total brief')");
 await click('Separate QA');
 const category="document.querySelector('#attention button[aria-pressed=true]')?.textContent";
 await until(rows+' === 1 && '+category+"?.includes('Separate QA')");
 await evaluate("document.querySelector('.hw-attention-list button').focus()");
 await keyboard(' ','Space',32);
 await until("document.activeElement.id === 'hw-project-task-bbbbbbbbbbbbbbbbbbbbbbbb-dddddddddddddddddddddddd'");
 assert.equal(await evaluate(select+'.value'),'b'.repeat(24));
 await navigateSelect('ArrowDown');
 await until(select+".value === 'eeeeeeeeeeeeeeeeeeeeeeee' && "+total+"?.includes('0 total briefs') && "+rows+" === 0");
 const categoryRetained=String(await evaluate(category)).includes('Separate QA');
 await navigateSelect('ArrowUp');
 await until(select+".value === 'bbbbbbbbbbbbbbbbbbbbbbbb'");
 await evaluate('window.qaFixture.removeBeta()');
 await click('Refresh project records','#projects');
 await until(select+".selectedOptions[0].textContent.includes('Unavailable project') && "+total+"?.includes('0 total briefs') && "+rows+" === 0");
 assert.equal(await evaluate("window.qaFixture.requests.every(request=>request.method==='GET')"),true);
 await page.command('Page.navigate',{url:url+'?preview'});
 await until("document.querySelector('#attention')?.textContent.includes('SYNTHETIC RECORDS') && !!"+select);
 assert.deepEqual(await evaluate('window.qaFixture.requests'),[]);
 const sha=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
 console.log(JSON.stringify({...source.metadata,browserBundleDigest:sha(bundle),stylesheetDigest:sha(css),
  viewport:{width:360,height:800,reducedMotion:true},checks:['labeled keyboard filter','project totals and scoped pagination','combined project and category filtering',
   'duplicate task ID focus','empty and removed projects','synthetic preview and no writes',
   ...(local?['duplicate project and brief IDs rejected on refresh','duplicate brief ID rejected on save','valid records restored after refresh']:[])],
  observations:{categoryRetainedOnProjectChange:categoryRetained}},null,2));
}finally{
 closePage?.();
 server.close();
 if(child&&child.exitCode===null)await Promise.race([once(child,'exit'),delay(2000)]).catch(()=>{});
 if(child&&child.exitCode===null){
  child.kill();
  await Promise.race([once(child,'exit'),delay(3000)]).catch(()=>{});
 }
 if(dirname(profile)!==temporary)throw Error('Unexpected browser profile path.');
 await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:150});
}
