import {z} from 'zod';
import {hostedOffice} from './connection.ts';
import {ExecutionPolicyInput} from './execution-policy.ts';
import {ledgerDigest} from './run-ledger-contracts.ts';

// Native launcher used by the focused check's no-model MXC profile.
export const focusedCheckLauncherDigest='1b282960b16ec4295ca060ea1dd3f7db6825f6d4c5f030c8e63fb78ab717c418';

const required=['package.json','pnpm-lock.yaml'] as const;
export const vaultMemoryCheckSupportPaths=[
 ...required,'src/hogwarts/agent-manifests.ts','src/hogwarts/audit-export.ts',
 'src/hogwarts/connection.ts','src/hogwarts/contracts.ts','src/hogwarts/credentials.ts',
 'src/hogwarts/execution-binding.ts','src/hogwarts/execution-input-contracts.ts','src/hogwarts/execution-inputs.ts',
 'src/hogwarts/execution-migration-state.ts','src/hogwarts/execution-policy.ts','src/hogwarts/execution-workspaces.ts',
 'src/hogwarts/live-vault-config.ts','src/hogwarts/office-skills.ts','src/hogwarts/project-contracts.ts',
 'src/hogwarts/project-coordination.ts','src/hogwarts/projects.ts','src/hogwarts/run-ledger-contracts.ts',
 'src/hogwarts/runtime-protocol.ts','src/hogwarts/secret-broker.ts','src/hogwarts/secretary-client.ts','src/hogwarts/task-work.ts',
 'src/hogwarts/vault-filesystem.ts','src/hogwarts/vault-run-contracts.ts',
 'src/lib/hogwarts/office-types.ts','src/lib/hogwarts/runner-failure.ts',
 'src/lib/hogwarts/task-triage.ts','src/lib/hogwarts/vault-reconcile.ts',
] as const;
export const focusedDevelopmentCheckIds=['attention-focused-tests','hogwarts-vault-memory'] as const;
export type FocusedDevelopmentCheckId=typeof focusedDevelopmentCheckIds[number];
const vaultMemoryScratchBytes=16*1024*1024;
export const vaultMemoryScratchPreload='bej:private-check-scratch';
const catalog={
 'hogwarts-vault-memory':{
  label:'Hogwarts vault-memory tests',
  args:['--preserve-symlinks','--preserve-symlinks-main','--experimental-transform-types','--experimental-sqlite','--import',vaultMemoryScratchPreload,'--test','--test-reporter=tap','--test-timeout=120000','tests/hogwarts-vault-memory.test.ts'],
  support:[...required],timeoutMs:150000,outputRoots:[]
 },
 'attention-focused-tests':{
  label:'Attention desk regression tests',
  args:['--preserve-symlinks','--preserve-symlinks-main','--experimental-transform-types','--experimental-sqlite','--test','--test-reporter=tap','--test-timeout=120000','tests/hogwarts-attention.test.ts'],
  support:[...required],timeoutMs:150000,outputRoots:[]
 },
 'core-typecheck':{
  label:'Core TypeScript check',
  args:['node_modules/typescript/bin/tsc','--project','tsconfig.json','--noEmit'],
  support:[...required,'tsconfig.json'],timeoutMs:120000,outputRoots:[]
 },
 'web-typecheck':{
  label:'Web TypeScript check',
  args:['node_modules/typescript/bin/tsc','--project','tsconfig.web.json','--noEmit','--incremental','false'],
  support:[...required,'tsconfig.web.json','next-env.d.ts'],timeoutMs:120000,outputRoots:[]
 },
 'production-build':{
  label:'Production build',
  args:['node_modules/next/dist/bin/next','build','--webpack'],
  support:[...required,'next.config.mjs','tsconfig.web.json','next-env.d.ts'],timeoutMs:300000,outputRoots:['.next']
 }
} as const;
const ids=['attention-focused-tests','core-typecheck','web-typecheck','production-build'] as const satisfies readonly (keyof typeof catalog)[];
const hash=z.string().regex(/^[a-f0-9]{64}$/);
const Selector=z.object({
 checkId:z.enum([...ids,'hogwarts-vault-memory']),candidateRef:z.string().regex(/^change-workspace:[a-f0-9]{64}$/),reviewDigest:hash
}).strict();
const Inventory=z.object({
 nodeDigest:hash,dependencyRef:z.string().regex(/^check-dependencies:[a-f0-9]{64}$/),
 supportRef:z.string().regex(/^check-support:[a-f0-9]{64}$/),
 files:z.array(z.object({path:z.string().min(1).max(512),digest:hash}).strict()).min(1).max(64)
}).strict();
type Selector=z.infer<typeof Selector>;
type Dependencies={
 /** The private controller verifies the candidate files and resolves the pinned binary, toolchain
  * dependency tree and supporting source/config bundle. This is not a user or worker assertion. */
 verifyInputs:(selection:Selector)=>Promise<unknown>;
};
const refused=()=>Error('Development check refused. Verify the fixed check, exact candidate and pinned supporting inputs.');

export function developmentCheckProposals(checkId?:'hogwarts-vault-memory'){
 return (checkId?[checkId]:ids).map(id=>({id,label:catalog[id].label,status:'unregistered' as const}));
}

/** Build one fixed registration draft. There is no execution or tool authorization in this port. */
export async function prepareDevelopmentCheck(input:unknown,deps:Dependencies){
 try{
  if(hostedOffice())throw refused();
  const selected=Selector.parse(input),definition=catalog[selected.checkId];
  const verified=Inventory.parse(await deps.verifyInputs(structuredClone(selected)));
  const files=verified.files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  ExecutionPolicyInput.parse({model:'check-input-validation',allowedPaths:files.map(file=>file.path),tools:['read_files'],maxMinutes:1,tokenBudget:1,maxCostUsd:0});
  const paths=new Set(files.map(file=>file.path));
  if(paths.size!==files.length||!definition.support.every(path=>paths.has(path)))throw refused();
  const review={
   version:1 as const,...selected,label:definition.label,
   command:{executable:'node' as const,args:[...definition.args],cwd:'candidate-check-root' as const,shell:false as const},
   ...((focusedDevelopmentCheckIds as readonly string[]).includes(selected.checkId)?{launcher:{kind:'windows-mxc' as const,digest:focusedCheckLauncherDigest}}:{}),
   inputs:{...verified,files},
   environment:{
    fixed:{NEXT_TELEMETRY_DISABLED:'1'},
    system:['SystemRoot'] as const,
    scratch:['TEMP','TMP','USERPROFILE','APPDATA','LOCALAPPDATA'] as const
   },
   boundary:{network:'deny' as const,source:'read-only' as const,ambientEnvironment:false as const,
    outputRoots:[...definition.outputRoots],temp:'private-disposable' as const,
    timeoutMs:definition.timeoutMs,maxOutputBytes:262144,maxScratchBytes:selected.checkId==='attention-focused-tests'?0:selected.checkId==='hogwarts-vault-memory'?vaultMemoryScratchBytes:268435456},
   runnable:false as const
  };
  return {...review,digest:ledgerDigest(review)};
 }catch{throw refused();}
}

export type DevelopmentCheckReview=Awaited<ReturnType<typeof prepareDevelopmentCheck>>;

/** Bind an owner's decision to the reviewed registration. A later runner must enforce the boundary. */
export async function registerDevelopmentCheck(input:unknown,reviewedDigest:string,deps:Dependencies&{
 authorize:(review:DevelopmentCheckReview)=>Promise<boolean>;
}){
 const review=await prepareDevelopmentCheck(input,deps);
 if(review.digest!==reviewedDigest||await deps.authorize(structuredClone(review))!==true)throw refused();
 const current=await prepareDevelopmentCheck(input,deps);
 if(current.digest!==reviewedDigest||await deps.authorize(structuredClone(current))!==true)throw refused();
 return {review:current,reference:'check-registration:'+current.digest,runnable:false as const};
}
