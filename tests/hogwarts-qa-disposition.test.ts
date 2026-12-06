import assert from 'node:assert/strict';
import {test} from 'node:test';
import {compareQaCheckout} from '../src/hogwarts/independent-qa-disposition.ts';

test('disposition compares the checkout to the sealed baseline and candidate by path and digest',()=>{
 const baseline='a'.repeat(64),candidate='b'.repeat(64),other='c'.repeat(64);
 const files=[
  {path:'app/match.tsx',beforeDigest:baseline,digest:candidate,patchRef:'patch:fixture'},
  {path:'app/original.tsx',beforeDigest:baseline,digest:candidate,patchRef:'patch:fixture'},
  {path:'app/diverged.tsx',beforeDigest:baseline,digest:candidate,patchRef:'patch:fixture'},
  {path:'app/read-only.tsx',beforeDigest:baseline,digest:baseline,patchRef:null},
 ];
 const checkout=[
  {path:files[3].path,digest:other},
  {path:files[2].path,digest:other},
  {path:files[0].path,digest:candidate},
  {path:files[1].path,digest:baseline},
 ];
 const result=compareQaCheckout(files,checkout);
 assert.deepEqual(result.map(({path,checkoutState,changedByCandidate})=>[path,checkoutState,changedByCandidate]),[
  [files[0].path,'matches_candidate',true],
  [files[1].path,'matches_baseline',true],
  [files[2].path,'differs_from_both',true],
  [files[3].path,'differs_from_both',false],
 ]);
 assert.throws(()=>compareQaCheckout(files,checkout.slice(1)),/exact candidate files/i);
 assert.throws(()=>compareQaCheckout(files,[...checkout.slice(1),checkout[1]]),/exact candidate files/i);
});
