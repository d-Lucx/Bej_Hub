import { execFile } from 'node:child_process';
import { mkdir, realpath, lstat, rm } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { ledgerDigest } from './run-ledger-contracts.ts';

const execFileAsync = promisify(execFile);

export const HOGWARTS_WORKTREE_BRANCH_PREFIX = 'hogwarts-work/';

async function git(cwd: string, args: string[]) {
  const { stdout, stderr } = await execFileAsync('git', args, {
    cwd,
    windowsHide: true,
    maxBuffer: 1024 * 1024,
  });
  return { stdout: stdout.trim(), stderr: stderr.trim() };
}

/** Use a disposable repository so worker-facing projections never inherit project Git metadata. */
export async function withDetachedStagingWorktree<T>(privateParent:string,use:(worktree:string)=>Promise<T>):Promise<T>{
  const parent=await realpath(privateParent);
  if(parent.toLowerCase()!==resolve(privateParent).toLowerCase()||!(await lstat(parent)).isDirectory())throw Error('Private staging path required.');
  const temporary=join(parent,'git-staging');
  await mkdir(temporary,{mode:0o700});
  const repo=join(temporary,'repository'),worktree=join(temporary,'worktree');
  await mkdir(repo);
  await mkdir(join(temporary,'empty-template'));
  const system=process.env.SystemRoot??'C:\\Windows';
  const cleanEnv:NodeJS.ProcessEnv={NODE_ENV:'production',PATH:process.env.PATH,SystemRoot:system,WINDIR:system,GIT_CONFIG_NOSYSTEM:'1',
    GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',GIT_TERMINAL_PROMPT:'0',
    GIT_AUTHOR_NAME:'Bej Hub staging',GIT_AUTHOR_EMAIL:'local@localhost',GIT_COMMITTER_NAME:'Bej Hub staging',GIT_COMMITTER_EMAIL:'local@localhost'};
  async function stageGit(args:string[]){
    const result=await execFileAsync('git',args,{cwd:repo,env:cleanEnv,windowsHide:true,timeout:10000,maxBuffer:65536});
    return result.stdout.trim();
  }
  let attached=false;
  try{
    await stageGit(['init','--quiet','--template='+join(temporary,'empty-template')]);
    const tree=await stageGit(['write-tree']);
    const commit=await stageGit(['commit-tree',tree,'-m','Isolated staging root']);
    await stageGit(['worktree','add','--quiet','--detach',worktree,commit]);
    attached=true;
    return await use(worktree);
  }finally{
    if(attached)await stageGit(['worktree','remove',worktree]);
    const actual=await realpath(temporary);
    if(actual.toLowerCase()!==temporary.toLowerCase()||(await lstat(temporary)).isSymbolicLink())throw Error('Staging cleanup path changed.');
    await rm(temporary,{recursive:true});
  }
}

function validateSafeBranchRunId(runId: string) {
  if (!/^[a-z0-9][a-z0-9-]{4,63}$/i.test(runId)) {
    throw Error('Invalid runId for isolated worktree branch.');
  }
}

export interface IsolatedWorktreeHandle {
  runId: string;
  branchName: string;
  worktreePath: string;
  baseCommitSha: string;
}

export interface ControlledIntegrationPreview {
  version: 1;
  branchName: string;
  baseCommitSha: string;
  currentBaseSha: string;
  changedFiles: string[];
  hasConflicts: boolean;
  readyToMerge: boolean;
  digest: string;
}

/**
 * Provisions a git worktree on an isolated `hogwarts-work/<runId>` branch anchored to the current HEAD.
 */
export async function createIsolatedWorktree(input: {
  repoRoot: string;
  worktreePath: string;
  runId: string;
}): Promise<IsolatedWorktreeHandle> {
  validateSafeBranchRunId(input.runId);
  const repoRoot = resolve(input.repoRoot);
  const worktreePath = resolve(input.worktreePath);
  if (!isAbsolute(repoRoot) || !isAbsolute(worktreePath) || repoRoot.toLowerCase() === worktreePath.toLowerCase()) {
    throw Error('Worktree path must be distinct from the repository root.');
  }
  const branchName = `${HOGWARTS_WORKTREE_BRANCH_PREFIX}${input.runId}`;
  const { stdout: baseCommitSha } = await git(repoRoot, ['rev-parse', 'HEAD']);
  await git(repoRoot, ['worktree', 'add', '-b', branchName, worktreePath, baseCommitSha]);
  return { runId: input.runId, branchName, worktreePath, baseCommitSha };
}

/**
 * Inspects branch commits against the target repository HEAD and produces a digest-bound merge preview.
 * Requires QA acknowledgment and refuses cleanly when merge conflicts or dirty base state exist.
 */
export async function previewControlledIntegration(input: {
  repoRoot: string;
  branchName: string;
  baseCommitSha: string;
  qaAcknowledged: boolean;
}): Promise<ControlledIntegrationPreview> {
  if (!input.qaAcknowledged) {
    throw Error('QA review acknowledgment is required before previewing controlled integration.');
  }
  if (!input.branchName.startsWith(HOGWARTS_WORKTREE_BRANCH_PREFIX)) {
    throw Error('Controlled integration only accepts isolated Hogwarts work branches.');
  }
  const repoRoot = resolve(input.repoRoot);
  const { stdout: status } = await git(repoRoot, ['status', '--porcelain']);
  if (status) {
    throw Error('Target repository working tree must be clean before integration.');
  }
  const { stdout: currentBaseSha } = await git(repoRoot, ['rev-parse', 'HEAD']);
  const { stdout: diffOut } = await git(repoRoot, ['diff', '--name-only', `${currentBaseSha}..${input.branchName}`]);
  const changedFiles = diffOut
    ? diffOut
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean)
    : [];

  let hasConflicts = false;
  try {
    await git(repoRoot, ['merge-tree', '--write-tree', currentBaseSha, input.branchName]);
  } catch {
    hasConflicts = true;
  }

  const body = {
    version: 1 as const,
    branchName: input.branchName,
    baseCommitSha: input.baseCommitSha,
    currentBaseSha,
    changedFiles,
    hasConflicts,
    readyToMerge: !hasConflicts && changedFiles.length > 0,
  };
  return { ...body, digest: ledgerDigest(body) };
}

/**
 * Executes a non-fast-forward controlled merge after verifying exact preview digest and unchanged base HEAD.
 */
export async function applyControlledIntegration(input: {
  repoRoot: string;
  worktreePath: string;
  preview: ControlledIntegrationPreview;
  approvedDigest: string;
  cleanupWorktree?: boolean;
}): Promise<{ mergedCommitSha: string; branchName: string; cleanedUp: boolean }> {
  if (!/^[a-f0-9]{64}$/.test(input.approvedDigest) || input.approvedDigest !== input.preview.digest) {
    throw Error('Controlled integration requires the exact current preview digest.');
  }
  if (!input.preview.readyToMerge) {
    throw Error('Isolated branch is not ready for controlled merge (empty or conflicted).');
  }

  const repoRoot = resolve(input.repoRoot);
  const { stdout: headNow } = await git(repoRoot, ['rev-parse', 'HEAD']);
  if (headNow !== input.preview.currentBaseSha) {
    throw Error('Base repository HEAD changed since preview. Repeat preview before integrating.');
  }

  await git(repoRoot, [
    'merge',
    '--no-ff',
    input.preview.branchName,
    '-m',
    `Controlled Hogwarts merge (${input.preview.branchName})`,
  ]);
  const { stdout: mergedCommitSha } = await git(repoRoot, ['rev-parse', 'HEAD']);

  let cleanedUp = false;
  if (input.cleanupWorktree !== false) {
    await cleanupIsolatedWorktree({
      repoRoot,
      worktreePath: input.worktreePath,
      branchName: input.preview.branchName,
    });
    cleanedUp = true;
  }
  return { mergedCommitSha, branchName: input.preview.branchName, cleanedUp };
}

/** Removes an isolated git worktree and deletes its temporary branch. */
export async function cleanupIsolatedWorktree(input: {
  repoRoot: string;
  worktreePath: string;
  branchName: string;
  force?: boolean;
}) {
  const repoRoot = resolve(input.repoRoot);
  const worktreePath = resolve(input.worktreePath);
  const rmArgs = ['worktree', 'remove', ...(input.force ? ['--force'] : []), worktreePath];
  await git(repoRoot, rmArgs);
  const brArgs = ['branch', input.force ? '-D' : '-d', input.branchName];
  await git(repoRoot, brArgs);
}
