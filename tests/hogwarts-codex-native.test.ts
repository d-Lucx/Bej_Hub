import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assessCodexNativeProbe,buildCodexNativeProbeArgs} from '../src/hogwarts/codex-native-probe.ts';

test('native probe requests explicit restricted MXC without fallback or model dispatch',()=>{
 const args=buildCodexNativeProbeArgs({workspace:'C:\\probe\\allowed',runtime:'C:\\tools\\node',node:'C:\\tools\\node\\node.exe',script:'C:\\probe\\allowed\\probe.cjs'});
 assert.ok(args.includes('windows.sandbox="mxc"'));assert.ok(args.some(a=>a.startsWith('permissions.bej-probe.filesystem={')&&a.includes('":root"="deny"')));
 assert.ok(args.includes('permissions.bej-probe.network.enabled=false'));assert.ok(args.includes('bej-probe'));
 assert.ok(args.includes('--preserve-symlinks-main'));
 assert.equal(args.includes('exec'),false);assert.equal(args.some(a=>a.includes('bypass')),false);
 assert.throws(()=>buildCodexNativeProbeArgs({workspace:'C:\\probe\\allowed',runtime:'C:\\tools',node:'C:\\tools\\node.exe',script:'C:\\outside\\probe.cjs'}));
});
test('startup or declared flags alone never verifies native boundaries',()=>{
 assert.equal(assessCodexNativeProbe({exitCode:0,output:'BEJ_MXC_PROBE',treeStopped:true}).passed,false);
 const observation={version:1,allowedRead:true,allowedWrite:true,deniedRead:true,linkedReadDenied:true,deniedWrite:true,networkDenied:true,childPid:1234,grandchildPid:1235};
 assert.equal(assessCodexNativeProbe({exitCode:0,output:JSON.stringify(observation),treeStopped:true}).passed,true);
 for(const key of ['allowedRead','allowedWrite','deniedRead','linkedReadDenied','deniedWrite','networkDenied'])assert.equal(assessCodexNativeProbe({exitCode:0,output:JSON.stringify({...observation,[key]:false}),treeStopped:true}).passed,false);
 assert.equal(assessCodexNativeProbe({exitCode:0,output:JSON.stringify(observation),treeStopped:false}).passed,false);
 assert.equal(assessCodexNativeProbe({exitCode:1,output:JSON.stringify(observation),treeStopped:true}).passed,false);
});
