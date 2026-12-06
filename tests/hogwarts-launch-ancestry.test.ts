import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkWindowsLaunchAncestry} from '../src/hogwarts/windows-launch-privacy.ts';
const user='S-1-5-21-1-2-3-1001';
const paths=['C:\\private\\parent','C:\\private','C:\\'];
const snapshot=()=>({currentSid:user,nodes:paths.map(path=>({path,owner:user,reparse:false,rules:[{sid:user,rights:2032127,allow:true,inheritOnly:false}]}))});
test('ancestor policy permits ordinary drive-root creation but denies replacement and ACL changes at any ancestor',()=>{
 const safe=snapshot();safe.nodes[2].rules.push({sid:'S-1-5-11',rights:6,allow:true,inheritOnly:false});assert.match(checkWindowsLaunchAncestry(safe,paths),/^[a-f0-9]{64}$/);
 for(const rights of [0x40,0x10000,0x40000,0x80000]){const unsafe=snapshot();unsafe.nodes[1].rules.push({sid:'S-1-1-0',rights,allow:true,inheritOnly:false});assert.throws(()=>checkWindowsLaunchAncestry(unsafe,paths),/privacy|ancestry/i);}
 const immediate=snapshot();immediate.nodes[0].rules.push({sid:'S-1-1-0',rights:2,allow:true,inheritOnly:false});assert.throws(()=>checkWindowsLaunchAncestry(immediate,paths),/privacy|ancestry/i);
});
test('ancestor evidence must be complete, ordered, unlinked and owned by a trusted SID',()=>{
 for(const alter of [(s:ReturnType<typeof snapshot>)=>{s.nodes.pop();},(s:ReturnType<typeof snapshot>)=>{s.nodes.reverse();},(s:ReturnType<typeof snapshot>)=>{s.nodes[1].owner='S-1-1-0';},(s:ReturnType<typeof snapshot>)=>{s.nodes[1].reparse=true;}]){const value=snapshot();alter(value);assert.throws(()=>checkWindowsLaunchAncestry(value,paths),/privacy|ancestry/i);}
 const inherited=snapshot();inherited.nodes[1].rules.push({sid:'S-1-1-0',rights:-1610612736,allow:true,inheritOnly:true});assert.doesNotThrow(()=>checkWindowsLaunchAncestry(inherited,paths));
});
