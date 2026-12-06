import {referenceBudgetControl,type ExecutionPolicy} from './execution-policy.ts';
export type PilotReview={
 version:1;mode:'draft';reviewedAt:string;digest:string;
 project:{id:string;name:string;repositoryLabel:string};
 task:{id:string;title:string;brief:string;acceptance:string;saved:boolean};
 policy:ExecutionPolicy;modelSource:'environment'|'cli-config'|'unconfigured';
 files:{path:string;digest:string;bytes:number}[];inputManifestDigest:string;
 gates:{id:string;label:string;status:'pending'|'verified'}[];nextAction:string;
 effects:{agentsStarted:false;credentialsCopied:false;approvalGranted:false};
};
export function syntheticPilotReview(projectId='000000000000000000000001'):PilotReview{
 return {version:1,mode:'draft',reviewedAt:'2026-11-17T01:00:00Z',digest:'a'.repeat(64),project:{id:projectId,name:'Bej Hub · sample',repositoryLabel:'Bej Hub'},task:{id:'b'.repeat(24),title:'Project filter · research',brief:'Inspect attention counts and navigation using only the selected project files.',acceptance:'A cited proposed research brief; no file changes.',saved:false},policy:{model:'sample-model',allowedPaths:['src/hogwarts/attention.ts'],tools:['read_files'],maxMinutes:30,tokenBudget:100000,maxCostUsd:0,budgetControl:referenceBudgetControl()},modelSource:'unconfigured',files:[{path:'src/hogwarts/attention.ts',digest:'c'.repeat(64),bytes:1024}],inputManifestDigest:'d'.repeat(64),gates:[{id:'files',label:'Source metadata captured · synthetic',status:'verified'},{id:'scope',label:'Exact file scope approval',status:'pending'},{id:'model',label:'CLI account and model access',status:'pending'},{id:'probe',label:'Current candidate native probe',status:'pending'},{id:'grant',label:'Credential staging and launch grant',status:'pending'}],nextAction:'Review the proposed research scope; no task, approval or run has been created.',effects:{agentsStarted:false,credentialsCopied:false,approvalGranted:false}};
}
