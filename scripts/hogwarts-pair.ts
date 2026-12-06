import { createOwnerBootstrap, revokeOwnerSessions, resetOwnerAccess } from '../src/hogwarts/local-owner.js';
import { createConnection } from 'node:net';
import { createRequire } from 'node:module';
import { resetAssignmentLock } from '../src/hogwarts/assignments.ts';

// Resolve Next's environment loader from its package, including in pnpm installs.
const requireFromNext=createRequire(new URL(import.meta.resolve('next/package.json')));
const {loadEnvConfig}=requireFromNext('@next/env') as {loadEnvConfig:(directory:string,development:boolean)=>void};
loadEnvConfig(process.cwd(),process.env.NODE_ENV==='development');

if(process.argv.includes('--reset') || process.argv.includes('--reset-assignments')) {
  const running=await new Promise<boolean>(resolve=>{const socket=createConnection({host:'127.0.0.1',port:3000});socket.setTimeout(1000);socket.once('connect',()=>{socket.destroy();resolve(true);});socket.once('error',()=>{socket.destroy();resolve(false);});socket.once('timeout',()=>{socket.destroy();resolve(true);});});
  if(running)throw new Error('Stop the local Hub service before resetting owner access.');
  if(process.argv.includes('--reset-assignments')){await resetAssignmentLock();process.stdout.write('Abandoned assignment lock cleared; assignment history retained.\n');}
  else{await resetOwnerAccess();process.stdout.write('Abandoned owner lock cleared; sessions and bootstrap revoked. Generate a fresh owner code.\n');}
}
else if(process.argv.includes('--revoke')) { await revokeOwnerSessions();process.stdout.write('Hogwarts local owner sessions revoked.\n'); }
else { const code=await createOwnerBootstrap();process.stdout.write(`Open http://127.0.0.1:3000/hogwarts/connect and enter this one-use code (expires in 10 minutes):\n${code}\nKeep this code private. No service or vault settings were changed.\n`); }
