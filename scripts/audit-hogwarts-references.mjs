import ts from 'typescript';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,join,extname} from 'node:path';
import {createHash} from 'node:crypto';

const root=process.cwd();
const refs=[{name:'Dev-Labs',sha:'84de86cec913fb82c2c98c5a53f99b5841e9de56'},{name:'munder-difflin',sha:'6f1ed605b85dc1021d48be29a87bc02b6d5b378b'}];
const families=[
 ['product-analytics',/\/analytics\.ts$|\/office\/radio\.|\/office\/spotify\./,'omit-default','No product tracking/music/external service activation in the private office; explicit future use case required'],
 ['usage-observability',/\/telemetry\.ts$|usageAnalytics/i,'adapt-contract','Local allowlisted accounting with measured/estimated/unknown provenance; not external product analytics'],
 ['composition-root',/\/main\/index\.ts$|\.d\.ts$/,'reference-only','Electron bootstrap/type glue is not a Next.js port; no runtime function body in declarations'],
 ['worker',/workerLaunch|agentProvider|codexCommands|claudeCommands|grokCommands|providerAutomation|engineAvailability|cliInstall|codexRemote|ossModels|modelCatalog|commandLine|terminalPaths/,'adapt-contract','Local adapter verification and policy-specific launch; never copy bypass flags'],
 ['process',/\/pty\.|workerWake|hooks\.|hookEvents|terminal|xterm|scrollback|procKill|ptyEnv|shellEnv|hiddenClaude/i,'adapt-contract','Local process owner, bounded events, stop confirmation; Electron terminal UI deferred'],
 ['control',/\/control\.|\/breaker\.|tokenCaps|costLifetime|realtimePricing|resource|pricing|\/usage\.|godIdentity|auth|permission/i,'adapt-contract','Deterministic permission/budget admission; no model-granted authority'],
 ['tasks',/taskLedger|\/hive\.|hiveNudge|hireQueue|freeflow|\/tasks|deliver|kanban|board|mailbox|message/i,'adapt-contract','Stable identities, targeted mutations and durable handoffs; no replacing Secretary scheduler'],
 ['agents',/hire\.|agentRole|agentProfile|manifest|employee|team|persona|roster|agencyAgents/i,'defer-phase3','Versioned role/persona/engine manifests after first bounded worker'],
 ['schedule',/weeklySchedule|closingTime|schedule|heartbeat|trigger/i,'adapt-contract','Secretary retains schedule authority; authenticated heartbeat and triggers later'],
 ['integrations',/integration|discord|slack|webhook|pancake|webcake|browserAutomation|mcpCatalog|mcpPackages|toolCatalog|fetchText/i,'defer-scoped','Fixed connectors/capabilities only after owner-scoped policy; Discord continuity preserved'],
 ['memory',/memory|knowledge|vault|embedding|vector|search|soul|skill|kg-core|reflect/i,'defer-phase3','Scoped shared Obsidian broker and lessons; namespace alone is not enforcement'],
 ['git-ide',/\/git\.|github|worktree|editor|monaco|diff|ide\/|codeMirror/i,'defer-phase4','Read-only diff/artifact review first; controlled integration and explicit external-write authority'],
 ['capture-voice',/voice|audio|microphone|whisper|transcri|speech|capture|groq|realtime/i,'defer-manual','Only user-initiated capture; preserve separate Secretary lifecycle'],
 ['storage',/\/db\.|\/config\.|\/fs\.|store|persist|backup|archive|legacyUserData|palaceReap/i,'adapt-contract','Durable operational journal and private artifacts; no competing vault plan authority'],
 ['ui-platform',/projectFloor|\/hero\.|companyBuilder|attitude|standup|cliModels/i,'reference-only','Project/theme/coordination presentation ideas; no Electron/auto-model port'],
 ['release-setup',/updat|release|install|setup|onboard|welcome|localization|i18n|locale/i,'defer-phase4','Prerequisites and local recovery useful; public packaging/telemetry not in private-use scope'],
 ['ui-platform',/\/preload\/|\/renderer\/|\/shared\//,'reference-only','Retain Next.js/React/Phaser; defer Electron IPC and wholesale UI/asset ports'],
];
const classify=path=>families.find(([,pattern])=>pattern.test(path))??['other-main',null,'defer-review','Unmapped privileged helper: review behavior before any future port'];
const escape=value=>'"'+String(value).replaceAll('"','""')+'"';
const csv=(header,rows)=>[header,...rows].map(row=>row.map(escape).join(',')).join('\n')+'\n';
const files=[],functions=[],summary={schema:1,scope:'Tracked src files; runtime function-like nodes with bodies; declarations/types excluded; no upstream execution',repositories:[]};
for(const ref of refs){
 const dir=resolve(root,'..','references',ref.name);
 const sha=execFileSync('git',['rev-parse','HEAD'],{cwd:dir,encoding:'utf8'}).trim();if(sha!==ref.sha)throw new Error(`Unexpected pinned revision: ${ref.name}`);
 if(execFileSync('git',['status','--porcelain'],{cwd:dir,encoding:'utf8'}).trim())throw new Error(`Reference checkout is dirty: ${ref.name}`);
 const paths=execFileSync('git',['ls-tree','-r','--name-only','HEAD','--','src'],{cwd:dir,encoding:'utf8'}).trim().split(/\r?\n/).filter(Boolean).sort();
 // Index canonical pinned blobs, not autocrlf/smudge-dependent working-tree bytes. Never fetch missing blobs implicitly.
 const batch=execFileSync('git',['cat-file','--batch'],{cwd:dir,input:paths.map(path=>`HEAD:${path}\n`).join(''),maxBuffer:256*1024*1024,env:{...process.env,GIT_NO_LAZY_FETCH:'1'}});
 let offset=0;const blobs=new Map();
 for(const path of paths){const end=batch.indexOf(10,offset);if(end<0)throw new Error('Incomplete blob batch');const header=batch.subarray(offset,end).toString('utf8');const match=/^[a-f0-9]+ blob (\d+)$/.exec(header);if(!match)throw new Error(`Unavailable pinned blob: ${ref.name}/${path}`);const size=Number(match[1]);offset=end+1;if(offset+size>=batch.length||batch[offset+size]!==10)throw new Error('Invalid blob length');blobs.set(path,batch.subarray(offset,offset+size));offset+=size+1;}
 if(offset!==batch.length)throw new Error('Unexpected trailing blob data');
 let parsed=0,count=0;const counts={};
 for(const path of paths){
  const full=join(dir,path);if(!existsSync(full))throw new Error(`Sparse source missing: ${ref.name}/${path}`);
  const [family,,disposition,reason]=classify('/'+path);counts[family]=(counts[family]??0)+1;
  const bytes=blobs.get(path);const hash=createHash('sha256').update(bytes).digest('hex');let nodes=0;
  if(/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(path)&&!path.endsWith('.d.ts')){
   const source=ts.createSourceFile(path,bytes.toString('utf8'),ts.ScriptTarget.Latest,true,extname(path)==='.tsx'?ts.ScriptKind.TSX:extname(path)==='.jsx'?ts.ScriptKind.JSX:undefined);
   if(source.parseDiagnostics.length)throw new Error(`Parse errors: ${ref.name}/${path}`);parsed++;
   const visit=node=>{
    if(ts.isFunctionLike(node)&&node.body){
     const line=source.getLineAndCharacterOfPosition(node.getStart(source)).line+1;
     let name=node.name?.getText(source);
     if(!name){const parent=node.parent;name=(ts.isVariableDeclaration(parent)||ts.isPropertyAssignment(parent)||ts.isPropertyDeclaration(parent))?parent.name.getText(source):ts.isCallExpression(parent)?`<callback:${ts.isPropertyAccessExpression(parent.expression)?parent.expression.name.getText(source):ts.isIdentifier(parent.expression)?parent.expression.text:'call'}>`:'<anonymous>';}
     functions.push([`${ref.name}:${path}:${node.getStart(source)}:${node.end}`,ref.name,sha,path,line,ts.SyntaxKind[node.kind],name.slice(0,180),family,disposition,reason,`https://github.com/${ref.name==='Dev-Labs'?'jeffreycayao/Dev-Labs':'HarnessMD/munder-difflin'}/blob/${sha}/${path}#L${line}`]);nodes++;count++;
    }
    ts.forEachChild(node,visit);
   };visit(source);
  }
  files.push([ref.name,sha,path,hash,bytes.length,nodes,family,disposition,reason]);
 }
 summary.repositories.push({name:ref.name,sha,sourceFiles:paths.length,parsedRuntimeFiles:parsed,runtimeFunctions:count,families:counts});
}
const out=join(root,'docs','reference-audit');mkdirSync(out,{recursive:true});
if(new Set(functions.map(row=>row[0])).size!==functions.length)throw new Error('Function IDs are not unique');
const outputs={'functions.csv':csv(['function_id','repository','revision','file','line','kind','symbol','family','disposition','reason','source_url'],functions),'files.csv':csv(['repository','revision','file','sha256','bytes','runtime_functions','family','disposition','reason'],files),'summary.json':JSON.stringify(summary,null,2)+'\n'};
for(const [name,content] of Object.entries(outputs)){const path=join(out,name);if(process.argv.includes('--check')){if(!existsSync(path)||readFileSync(path,'utf8').replaceAll('\r\n','\n')!==content.replaceAll('\r\n','\n'))throw new Error(`Catalog differs: ${name}`);}else writeFileSync(path,content);}
console.log(JSON.stringify(summary));
