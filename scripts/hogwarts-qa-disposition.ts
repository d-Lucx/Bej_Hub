import { reviewIndependentQaDisposition } from '../src/hogwarts/independent-qa-disposition.ts';

const [runId,changeDigest,qaRunId,...extra]=process.argv.slice(2);
if(!/^development-[a-f0-9]{32}$/.test(runId??'')||!/^[a-f0-9]{64}$/.test(changeDigest??'')||
 !/^qa-[a-f0-9]{32}$/.test(qaRunId??'')||extra.length){
 throw Error('Provide the completed Development run ID, exact change digest and completed independent QA run ID.');
}
const review=await reviewIndependentQaDisposition({runId,changeDigest},qaRunId);
console.log(JSON.stringify(review,null,2));
