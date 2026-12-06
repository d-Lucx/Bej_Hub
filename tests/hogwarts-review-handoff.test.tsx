import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import SecretaryReviewHandoff from '../app/hogwarts/secretary-review-handoff.tsx';
test('native review handoff keeps preview and remote read-only and exports no approval form',()=>{
 for(const mode of [{preview:true,remote:false},{preview:false,remote:false},{preview:false,remote:true}]){
  const html=renderToStaticMarkup(React.createElement(SecretaryReviewHandoff,mode));
  assert.match(html,/authenticated Secretary workspace/i);assert.match(html,/exact preview/i);
  assert.equal(html.includes('href="http://127.0.0.1:8766/'),!mode.preview&&!mode.remote);
  assert.doesNotMatch(html,/token=|sourceIdentity=|taskId=|<button|<form/);
 }
});
