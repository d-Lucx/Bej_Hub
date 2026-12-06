import { randomBytes } from 'node:crypto';
import { watch } from 'node:fs';
import { lstat } from 'node:fs/promises';
import { buildDailySummaryReport, getManilaDateKey } from '../lib/hogwarts/dailySummaryGenerator.ts';
import { previewVaultEntry } from '../lib/hogwarts/vault-reconcile.ts';
import { configuredLiveVaultRoot } from './live-vault-config.ts';
import { ProjectError } from './project-contracts.ts';
import { HOGWARTS_VAULT_FOLDERS, proposePolicyOrSourceEdit } from './vault-memory-broker.ts';
import { bootVaultRoot, canonicalVaultRoot, ensureVaultDirectory, listVaultDirectory, publishNewVaultFile, readVaultFile, resolveVaultPath, unsafeVaultPath, vaultPrivatePath, vaultRelative } from './vault-filesystem.ts';

export async function configuredMemoryVaultRoots() {
  const live = configuredLiveVaultRoot();
  return live ? [await canonicalVaultRoot(live)] : [];
}

export async function prepareLiveVault(root: string) {
  await bootVaultRoot(root);
  const top = await listVaultDirectory(root);
  if (top.length === 0) {
    for (const folder of HOGWARTS_VAULT_FOLDERS) await ensureVaultDirectory(root,`Hogwarts Office/${folder}`);
  }
}

const observationPaths = [
  ...HOGWARTS_VAULT_FOLDERS.map(folder => `Hogwarts Office/${folder}`),
  ...['Daily','Schedules','Reminders','Inbox'].map(folder => `Secretary/${folder}`),
];

export async function inspectLiveVault(root: string) {
  await canonicalVaultRoot(root);
  const folders = await Promise.all(observationPaths.map(async path => {
    try {
      const {absolutePath} = await resolveVaultPath(root,path,{directory:true});
      const entries = await listVaultDirectory(root,path);
      const markdownFiles = entries.filter(entry => {
        if (!entry.isFile() || !/\.md$/i.test(entry.name)) return false;
        try { return !previewVaultEntry(`${path}/${entry.name}`).restricted && !vaultPrivatePath(`${path}/${entry.name}`); }
        catch { return false; }
      }).length;
      return {path,state:'present' as const,markdownFiles,updatedAt:(await lstat(absolutePath)).mtime.toISOString()};
    } catch (error) {
      return {path,state:(error as NodeJS.ErrnoException).code === 'ENOENT' ? 'missing' as const : 'unavailable' as const,
        markdownFiles:null,updatedAt:null};
    }
  }));
  return {source:'live_windows_filesystem' as const, checkedAt:new Date().toISOString(), folders};
}

type Freshness = Awaited<ReturnType<typeof inspectLiveVault>>;
export async function watchVaultFreshness(root: string) {
  await canonicalVaultRoot(root);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let changedAt: string | null = null;
  let snapshot: Freshness | undefined;
  let epoch = 0;
  let closed = false;
  async function refresh() {
    const requestedEpoch = epoch;
    const next = await inspectLiveVault(root);
    if (!closed && requestedEpoch === epoch) snapshot = next;
    return next;
  }
  const watcher = watch(root,{recursive:true,persistent:false},(_event, filename) => {
    if (filename) {
      try {
        const entry = previewVaultEntry(filename);
        if (entry.restricted || vaultPrivatePath(entry.path) || /(?:^|\/)\.bej-/.test(entry.path) ||
          !/^(?:Hogwarts Office|Secretary)(?:\/|$)/i.test(entry.path)) return;
      } catch { return; }
    }
    changedAt = new Date().toISOString();
    epoch++;
    snapshot = undefined;
    clearTimeout(timer);
    timer = setTimeout(() => { void refresh().catch(() => {}); },150);
    timer.unref();
  });
  watcher.on('error',() => { watcher.close(); snapshot = undefined; });
  return {
    async status() {
      const fresh = snapshot && Date.now()-Date.parse(snapshot.checkedAt)<5000 ? snapshot : await refresh();
      return {...fresh, changedAt};
    },
    close() { closed = true; clearTimeout(timer); watcher.close(); },
  };
}

let live: {root:string; watcher:Awaited<ReturnType<typeof watchVaultFreshness>>} | undefined;
export async function startLiveVault() {
  const root = configuredLiveVaultRoot();
  if (!root || live) return;
  await prepareLiveVault(root);
  live = {root,watcher:await watchVaultFreshness(root)};
  process.once('exit',() => live?.watcher.close());
}

export async function liveVaultStatus(root: string) {
  return live?.root === root ? live.watcher.status() : {...await inspectLiveVault(root),changedAt:null};
}

export async function commitDailyVaultReport(root: string, report: Parameters<typeof buildDailySummaryReport>[0], authorize: () => Promise<boolean>) {
  const path = `Hogwarts Office/Daily/${getManilaDateKey(report.at)}-daily-summary.md`;
  await publishNewVaultFile(root,path,buildDailySummaryReport(report)+'\n',async () => {
    if (!await authorize()) throw new ProjectError('Connect your local owner session.',401);
  });
  return {path};
}

export function createVaultPolicyApprovals(now = Date.now) {
  type Preview = Awaited<ReturnType<typeof proposePolicyOrSourceEdit>>;
  const approvals = new Map<string, {root:string; owner:string; preview:Preview; expires:number; busy:boolean}>();
  return {
    async preview(root: string, owner: string, target: string, content: string) {
      const path = vaultRelative(target);
      if (!/^Hogwarts Office\/Policies\/(?!.*\.bej-approved-).+\.md$/i.test(path)) throw unsafeVaultPath();
      for (const [key,record] of approvals) if (record.expires <= now() && !record.busy) approvals.delete(key);
      if (approvals.size >= 64) throw new ProjectError('Too many pending vault previews.',409);
      const preview = await proposePolicyOrSourceEdit(root,path,content);
      if (preview.beforeDigest === preview.afterDigest) throw new ProjectError('The proposed note has no changes.',409);
      const approvalId = randomBytes(16).toString('hex');
      const expires = now()+5*60_000;
      approvals.set(approvalId,{root,owner,preview,expires,busy:false});
      return {approvalId,path,beforeDigest:preview.beforeDigest,afterDigest:preview.afterDigest,diffDigest:preview.diffDigest,
        expiresAt:new Date(expires).toISOString()};
    },
    async apply(root: string, owner: string, input: {approvalId:string; path:string; diffDigest:string}, authorize: () => Promise<boolean>) {
      const path = vaultRelative(input.path);
      if (!/^Hogwarts Office\/Policies\/(?!.*\.bej-approved-).+\.md$/i.test(path)) throw unsafeVaultPath();
      const record = approvals.get(input.approvalId);
      if (!record) throw new ProjectError('Review a current, unused vault approval.',409);
      if (record.owner !== owner || record.root !== root || record.preview.targetPath !== path ||
        record.preview.diffDigest !== input.diffDigest) throw new ProjectError('Vault approval does not match this owner and exact diff.',403);
      if (record.busy || record.expires <= now()) throw new ProjectError('Review a current, unused vault approval.',409);
      record.busy = true;
      const revisionPath = path.replace(/\.md$/i,`.bej-approved-${input.approvalId}.md`);
      try {
        await publishNewVaultFile(root,revisionPath,record.preview.proposedContent,async () => {
          if (!await authorize()) throw new ProjectError('Connect your local owner session.',401);
          if (record.expires <= now()) throw new ProjectError('Review a current, unused vault approval.',409);
          const current = await readVaultFile(root,path).catch((error:NodeJS.ErrnoException) => {
            if (error.code==='ENOENT') throw new ProjectError('The vault note changed. Review a fresh preview.',409);
            throw error;
          });
          if (current.sha256 !== record.preview.beforeDigest || current.stamp !== record.preview.beforeStamp) {
            throw new ProjectError('The vault note changed. Review a fresh preview.',409);
          }
        });
        return {path,revisionPath,diffDigest:input.diffDigest};
      } finally { approvals.delete(input.approvalId); }
    },
  };
}
