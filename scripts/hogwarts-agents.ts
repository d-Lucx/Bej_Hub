import { readFileSync } from 'node:fs';
import {
  changeAgentRoster,
  exportAgentRosterBundle,
  importAgentRosterBundle,
  readAgentRoster,
  seedAgentRoster,
} from '../src/hogwarts/agent-manifests.ts';

function positiveInt(value: string) {
  const n = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(n)) throw Error('Use a non-negative integer revision.');
  return n;
}

const args = process.argv.slice(2);
if (args.length === 0) {
  console.log(JSON.stringify(await readAgentRoster(), null, 2));
} else if (args.length === 1 && args[0] === '--seed') {
  console.log(JSON.stringify(await seedAgentRoster(), null, 2));
} else if (args.length === 1 && args[0] === '--export') {
  console.log(JSON.stringify(exportAgentRosterBundle(await readAgentRoster()), null, 2));
} else if (args.length === 4 && args[0] === '--import') {
  const raw = JSON.parse(readFileSync(args[1], 'utf8')) as unknown;
  console.log(JSON.stringify(await importAgentRosterBundle(raw, { expectedRevision: positiveInt(args[2]), idempotencyKey: args[3] }), null, 2));
} else if (args.length === 4 && (args[0] === '--pause' || args[0] === '--resume' || args[0] === '--disable')) {
  const action = args[0] === '--pause' ? 'pause_agent' : args[0] === '--resume' ? 'resume_agent' : 'disable_agent';
  console.log(JSON.stringify(await changeAgentRoster({ action, agentId: args[1], expectedRevision: positiveInt(args[2]), idempotencyKey: args[3] }), null, 2));
} else {
  throw Error('Use no arguments, --seed, --export, --import <file> <expected-revision> <key>, or --pause|--resume|--disable <agentId> <expected-revision> <key>.');
}
