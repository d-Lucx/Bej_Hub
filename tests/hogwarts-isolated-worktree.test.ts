import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import {
  applyControlledIntegration,
  cleanupIsolatedWorktree,
  createIsolatedWorktree,
  previewControlledIntegration,
  withDetachedStagingWorktree,
} from '../src/hogwarts/isolated-worktree.ts';

const execFileAsync = promisify(execFile);

async function git(cwd: string, args: string[]) {
  return execFileAsync('git', args, { cwd, windowsHide: true });
}

test('detached staging exposes only its approved projection and removes its private Git metadata',async()=>{
 const root=await mkdtemp(join(tmpdir(),'hw-detached-staging-'));
 try{
  const legacy=join(root,'legacy.md');
  await writeFile(legacy,'pre-existing fixture bytes');
  await withDetachedStagingWorktree(root,async worktree=>{
   assert.deepEqual(await readdir(worktree),['.git']);
   const staged=join(worktree,'selected.md');
   await writeFile(staged,'approved bytes',{flag:'wx'});
   assert.equal(await readFile(staged,'utf8'),'approved bytes');
   await unlink(staged);
  });
  assert.deepEqual(await readdir(root),['legacy.md']);
  assert.equal(await readFile(legacy,'utf8'),'pre-existing fixture bytes');
 }finally{await rm(root,{recursive:true,force:true});}
});

test('isolated git worktree enforces QA acknowledgment, conflict detection, stale-base refusal, and clean controlled merge', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hw-worktree-test-'));
  const repoRoot = join(root, 'repo');
  const wtClean = join(root, 'wt-clean');
  const wtConflict = join(root, 'wt-conflict');

  try {
    await git(root, ['init', repoRoot]);
    await git(repoRoot, ['config', 'user.email', 'test@local.invalid']);
    await git(repoRoot, ['config', 'user.name', 'Test User']);
    await writeFile(join(repoRoot, 'notes.md'), 'line1\nline2\n', 'utf8');
    await git(repoRoot, ['add', 'notes.md']);
    await git(repoRoot, ['commit', '-m', 'Initial commit']);

    const handle = await createIsolatedWorktree({
      repoRoot,
      worktreePath: wtClean,
      runId: 'devrun-123456',
    });
    assert.equal(handle.branchName, 'hogwarts-work/devrun-123456');

    await writeFile(join(wtClean, 'feature.txt'), 'isolated change\n', 'utf8');
    await git(wtClean, ['add', 'feature.txt']);
    await git(wtClean, ['commit', '-m', 'Feature commit']);

    await assert.rejects(
      previewControlledIntegration({
        repoRoot,
        branchName: handle.branchName,
        baseCommitSha: handle.baseCommitSha,
        qaAcknowledged: false,
      }),
      /QA review acknowledgment/,
    );

    const preview = await previewControlledIntegration({
      repoRoot,
      branchName: handle.branchName,
      baseCommitSha: handle.baseCommitSha,
      qaAcknowledged: true,
    });
    assert.equal(preview.readyToMerge, true);
    assert.deepEqual(preview.changedFiles, ['feature.txt']);

    // Mismatched digest is rejected before merging.
    await assert.rejects(
      applyControlledIntegration({
        repoRoot,
        worktreePath: wtClean,
        preview,
        approvedDigest: '0'.repeat(64),
      }),
      /preview digest/,
    );

    const merged = await applyControlledIntegration({
      repoRoot,
      worktreePath: wtClean,
      preview,
      approvedDigest: preview.digest,
    });
    assert.equal(merged.cleanedUp, true);
    assert.match(merged.mergedCommitSha, /^[a-f0-9]{40}$/);

    // Now test conflict detection when base modifies the same line.
    const conflictHandle = await createIsolatedWorktree({
      repoRoot,
      worktreePath: wtConflict,
      runId: 'devrun-conflict-1',
    });
    await writeFile(join(wtConflict, 'notes.md'), 'branch-edit\nline2\n', 'utf8');
    await git(wtConflict, ['add', 'notes.md']);
    await git(wtConflict, ['commit', '-m', 'Branch edit']);

    await writeFile(join(repoRoot, 'notes.md'), 'main-edit\nline2\n', 'utf8');
    await git(repoRoot, ['add', 'notes.md']);
    await git(repoRoot, ['commit', '-m', 'Main competing edit']);

    const conflictPreview = await previewControlledIntegration({
      repoRoot,
      branchName: conflictHandle.branchName,
      baseCommitSha: conflictHandle.baseCommitSha,
      qaAcknowledged: true,
    });
    assert.equal(conflictPreview.hasConflicts, true);
    assert.equal(conflictPreview.readyToMerge, false);

    await assert.rejects(
      applyControlledIntegration({
        repoRoot,
        worktreePath: wtConflict,
        preview: conflictPreview,
        approvedDigest: conflictPreview.digest,
      }),
      /not ready/,
    );
    await cleanupIsolatedWorktree({
      repoRoot,
      worktreePath: wtConflict,
      branchName: conflictHandle.branchName,
      force: true,
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
