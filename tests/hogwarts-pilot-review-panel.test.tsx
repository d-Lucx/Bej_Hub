import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import PilotReviewPanel,{loadPilotReview} from '../app/hogwarts/pilot-review-panel.tsx';
import {syntheticPilotReview} from '../src/hogwarts/pilot-review-contracts.ts';

test('synthetic review shows exact metadata and pending boundaries without launch actions',()=>{
 const html=renderToStaticMarkup(<PilotReviewPanel preview projectId={'1'.repeat(24)}/>);
 for(const text of ['Draft · unapproved','Synthetic preview','src/hogwarts/attention.ts','c'.repeat(64),'1024 bytes','Unset · no budget timeout','Unset · token usage observed','hard stopping off','CLI account and model access','Current candidate native probe','Credential staging and launch grant','No agents started','No credentials copied','No approval granted'])assert.ok(html.includes(text),text);
 assert.match(html,/not a provider spending cap/);assert.match(html,/unverified/i);
 assert.doesNotMatch(html,/<button|<form|Approve these|Start research|Create task/);
});

test('live SSR contains no synthetic metadata or review from another project',()=>{
 const html=renderToStaticMarkup(<PilotReviewPanel preview={false} projectId={'1'.repeat(24)}/>);
 assert.match(html,/Loading pilot source review/);assert.doesNotMatch(html,/sample-model|1024 bytes/);
 assert.match(renderToStaticMarkup(<PilotReviewPanel preview={false}/>),/Select a project/);
});

test('review GET sends only selected project and rejects mismatches, auth errors and canceled replies',async()=>{
 const original=globalThis.fetch;const id='1'.repeat(24);let options:RequestInit|undefined;let url='';
 try{
  globalThis.fetch=async(input,init)=>{url=String(input);options=init;return Response.json({review:syntheticPilotReview(id)});};
  const signal=new AbortController().signal;
  assert.equal((await loadPilotReview(id,signal)).project.id,id);
  assert.equal(url,`/api/hogwarts/pilot-review?projectId=${id}`);assert.equal(options?.method,'GET');assert.equal(options?.cache,'no-store');assert.equal(options?.signal,signal);assert.equal(options?.body,undefined);
  globalThis.fetch=async()=>Response.json({review:syntheticPilotReview('2'.repeat(24))});
  await assert.rejects(loadPilotReview(id,signal),/selected project/);
  globalThis.fetch=async()=>Response.json({error:'Connect owner to review.'},{status:401});
  await assert.rejects(loadPilotReview(id,signal),/Connect owner/);
  const controller=new AbortController();
  globalThis.fetch=async()=>{controller.abort();return Response.json({review:syntheticPilotReview(id)});};
  await assert.rejects(loadPilotReview(id,controller.signal),/abort/i);
 }finally{globalThis.fetch=original;}
});
