import { attachHistoricalEvidence } from '../src/hogwarts/historical-evidence.ts';

const [projectId, taskId, runId, changeDigest, qaRunId, approvedDigest, ...extra] = process.argv.slice(2);
if (!approvedDigest || extra.length) {
  throw new Error('Provide the project ID, task ID, Development run ID, change digest, QA run ID and approved disposition digest.');
}
console.log(JSON.stringify(await attachHistoricalEvidence({ projectId, taskId, runId, changeDigest, qaRunId, approvedDigest }), null, 2));
