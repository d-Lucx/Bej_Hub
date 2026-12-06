import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ExecutionControls from '../app/hogwarts/execution-controls.tsx';
test('live scope form requires an input preview and never suggests an agent will start',()=>{
 const html=renderToStaticMarkup(React.createElement(ExecutionControls,{task:{id:'2'.repeat(24),title:'Task',brief:'Scoped',acceptance:'Checks',development:[],reviews:[],status:'planned'},projectId:'1'.repeat(24),boardRevision:2,preview:false,save:async()=>true}));
 assert.match(html,/Preview current files/);assert.doesNotMatch(html,/Approve this task scope &amp; allocation/);assert.match(html,/no agent starts/i);
});

test('new approvals disclose observational thresholds and default hard stopping off',()=>{
 const html=renderToStaticMarkup(React.createElement(ExecutionControls,{task:{id:'2'.repeat(24),title:'Task',brief:'Scoped',acceptance:'Checks',development:[],reviews:[],status:'planned'},projectId:'1'.repeat(24),boardRevision:2,preview:false,save:async()=>true}));
 assert.match(html,/Observational budget/);assert.match(html,/Token warning threshold/);assert.match(html,/Cost warning threshold/);
 const input=html.match(/<input[^>]*name="hardStop"[^>]*>/)?.[0];assert.ok(input);assert.doesNotMatch(input,/checked/);
 assert.match(html,/reported usage/i);assert.match(html,/not a provider spending cap/i);assert.match(html,/Optional time limit/);
 for(const name of ['enableTime','enableTokens','enableCost'])assert.doesNotMatch(html.match(new RegExp(`<input[^>]*name="${name}"[^>]*>`))?.[0]??'missing',/checked|missing/);
});

test('recorded strict and observational grants retain distinct budget disclosures',()=>{
 const render=(budgetControl?:{mode:'observational';hardStop:boolean})=>renderToStaticMarkup(React.createElement(ExecutionControls,{task:{id:'2'.repeat(24),title:'Task',brief:'Scoped',acceptance:'Checks',development:[],reviews:[],status:'planned',executionApproval:{version:1,projectId:'1'.repeat(24),taskId:'2'.repeat(24),approvalId:'recorded-approval-001',state:'approved',approvedAt:'2026-11-17T00:00:00Z',expiresAt:'2026-11-18T00:00:00Z',developmentRevision:0,network:false,vault:false,externalChanges:false,policy:{model:'codex',allowedPaths:['a.ts'],tools:['read_files'],maxMinutes:1,tokenBudget:100,maxCostUsd:1,...(budgetControl?{budgetControl}:{})}}},projectId:'1'.repeat(24),boardRevision:2,preview:false,save:async()=>true}));
 assert.match(render(),/recorded strict policy/);assert.match(render({mode:'observational',hardStop:false}),/hard stopping off \(reported usage\)/);
 const enabled=render({mode:'observational',hardStop:true});assert.match(enabled,/hard stopping on \(reported usage\)/);assert.match(enabled,/<input[^>]*name="hardStop"[^>]*checked/);
});
