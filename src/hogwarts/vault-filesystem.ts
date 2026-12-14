import { createHash, randomBytes } from 'node:crypto';
import { constants, type BigIntStats } from 'node:fs';
import { copyFile, link, lstat, mkdir, open, readdir, realpath, rename, unlink } from 'node:fs/promises';
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { isRestrictedVaultSegment, normalizeVaultPath, previewVaultEntry } from '../lib/hogwarts/vault-reconcile.ts';
import { ProjectError } from './project-contracts.ts';

export const unsafeVaultPath = () => new ProjectError('Invalid vault path, symlink or directory escape.', 403);
export const changedVaultNote = () => new ProjectError('The vault note changed. Review a fresh preview.', 409);
const folded = (value: string) => process.platform === 'win32' ? value.toLowerCase() : value;
const same = (left: string, right: string) => folded(left) === folded(right);
const missing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';
const stamp = (info: BigIntStats) => [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(':');
export const sha256VaultBytes = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');

export function vaultRelative(value: string) {
  try { return normalizeVaultPath(value); } catch { throw unsafeVaultPath(); }
}

export function vaultPrivatePath(value: string) {
  return value.split('/').some(part =>
    /^(?:\.(?:env|obsidian|git|ssh|aws|codex)(?:\.|$)|auth\.json$|(?:secret|credential|password|token|private[ _-]?key)s?(?:\.|$))|\.(?:pem|key|pfx|p12)$/i.test(part));
}

function validRoot(value: string) {
  if (!isAbsolute(value) || !same(value, resolve(value)) ||
    (process.platform === 'win32' && (!/^[a-z]:[\\/]/i.test(value) || value.slice(2).includes(':')))) {
    throw unsafeVaultPath();
  }
  const root = resolve(value);
  if (root.slice(parse(root).root.length).split(sep).some(part => /^secretary$/i.test(part) || isRestrictedVaultSegment(part))) throw unsafeVaultPath();
  return root;
}

async function checkedObject(path: string, directory: boolean) {
  const result = await lstat(path, { bigint: true });
  if (result.isSymbolicLink() || (directory ? !result.isDirectory() : !result.isFile() || result.nlink !== 1n) ||
    !same(await realpath(path), path)) throw unsafeVaultPath();
  return result;
}

export async function canonicalVaultRoot(value: string) {
  const root = validRoot(value);
  const drive = parse(root).root;
  let current = drive;
  await checkedObject(current, true);
  for (const part of relative(drive, root).split(sep).filter(Boolean)) {
    current = join(current, part);
    await checkedObject(current, true);
  }
  return root;
}

export async function resolveVaultPath(rootInput: string, value: string, options: {
  directory?: boolean; missingLeaf?: boolean; write?: boolean;
} = {}) {
  const rel = vaultRelative(value);
  const scope = previewVaultEntry(rel);
  if (vaultPrivatePath(rel) || scope.restricted || (options.write && scope.secretary)) throw unsafeVaultPath();
  const root = await canonicalVaultRoot(rootInput);
  const parts = rel.split('/');
  let cursor = root;
  for (const [index, part] of parts.entries()) {
    cursor = join(cursor, part);
    const leaf = index === parts.length - 1;
    try { await checkedObject(cursor, !leaf || !!options.directory); }
    catch (error) { if (!(leaf && options.missingLeaf && missing(error))) throw error; }
  }
  return { cleanRel: rel, absolutePath: cursor };
}

export async function ensureVaultDirectory(root: string, value: string) {
  const parts = vaultRelative(value).split('/');
  for (const index of parts.keys()) {
    const path = parts.slice(0, index + 1).join('/');
    const checked = await resolveVaultPath(root, path, {directory:true, missingLeaf:true, write:true});
    await mkdir(checked.absolutePath, {mode:0o700}).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'EEXIST') throw error;
    });
    await resolveVaultPath(root, path, {directory:true, write:true});
  }
}

export async function bootVaultRoot(value: string) {
  const root = validRoot(value);
  await canonicalVaultRoot(dirname(root));
  await mkdir(root, {mode:0o700}).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'EEXIST') throw error;
  });
  return canonicalVaultRoot(root);
}

export async function readVaultFile(root: string, value: string, limit = 256 * 1024) {
  const {absolutePath} = await resolveVaultPath(root, value);
  const before = await checkedObject(absolutePath, false);
  if (before.size > BigInt(limit)) throw new ProjectError('Vault note is too large.', 413);
  const file = await open(absolutePath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    if (stamp(await file.stat({bigint:true})) !== stamp(before)) throw changedVaultNote();
    await resolveVaultPath(root, value);
    const buffer = Buffer.alloc(Number(before.size) + 1);
    let bytesRead = 0;
    while (bytesRead < buffer.length) {
      const next = await file.read(buffer,bytesRead,buffer.length-bytesRead,bytesRead);
      if (next.bytesRead === 0) break;
      bytesRead += next.bytesRead;
    }
    await resolveVaultPath(root, value);
    if (BigInt(bytesRead) !== before.size || stamp(await file.stat({bigint:true})) !== stamp(before) ||
      stamp(await checkedObject(absolutePath, false)) !== stamp(before)) throw changedVaultNote();
    const bytes = buffer.subarray(0, bytesRead);
    return {content:new TextDecoder('utf-8',{fatal:true}).decode(bytes), sha256:sha256VaultBytes(bytes), stamp:stamp(before),
      updatedAt:new Date(Number(before.mtimeMs)).toISOString()};
  } finally { await file.close(); }
}

export async function listVaultDirectory(root: string, value?: string) {
  const path = value ? (await resolveVaultPath(root, value, {directory:true})).absolutePath : await canonicalVaultRoot(root);
  return readdir(path, {withFileTypes:true});
}

/** Prefer atomic publication. Windows lesson folders also support an exclusive copy when hard links are denied. */
export async function publishNewVaultFile(root: string, value: string, content: string, beforeCommit?: () => Promise<void>,
  { platform = process.platform, linkFile = link } = {}) {
  const target = await resolveVaultPath(root, value, {write:true, missingLeaf:true});
  if (/^Hogwarts Office\/Policies\//i.test(target.cleanRel) && (!beforeCommit || !/\.bej-approved-[a-f0-9]{32}\.md$/i.test(target.cleanRel))) {
    throw unsafeVaultPath();
  }
  const parent = target.cleanRel.slice(0, target.cleanRel.lastIndexOf('/'));
  if (!parent) throw unsafeVaultPath();
  const nonce = randomBytes(12).toString('hex');
  const pendingRel = `${parent}/.bej-${nonce}.tmp`;
  const stagedRel = `${parent}/.bej-${nonce}.staged`;
  const pending = (await resolveVaultPath(root, pendingRel, {write:true, missingLeaf:true})).absolutePath;
  const staged = (await resolveVaultPath(root, stagedRel, {write:true, missingLeaf:true})).absolutePath;
  const file = await open(pending, 'wx', 0o600);
  let stagedOwned = false;
  try {
    try {
      await resolveVaultPath(root, pendingRel, {write:true});
      if (stamp(await file.stat({bigint:true})) !== stamp(await checkedObject(pending,false))) throw changedVaultNote();
      await file.writeFile(content, 'utf8');
      await file.sync();
    } finally { await file.close(); }
    await resolveVaultPath(root, pendingRel, {write:true});
    await resolveVaultPath(root, stagedRel, {write:true, missingLeaf:true});
    await rename(pending, staged);
    stagedOwned = true;
    await beforeCommit?.();
    await resolveVaultPath(root, stagedRel, {write:true});
    await resolveVaultPath(root, target.cleanRel, {write:true, missingLeaf:true});
    try {
      await linkFile(staged, target.absolutePath).catch(async (error: NodeJS.ErrnoException) => {
        if (platform !== 'win32' || error.code !== 'EPERM' ||
            !beforeCommit || !/^(?:Hogwarts Office\/)?Agents\/[^/]+\/lessons\//i.test(target.cleanRel)) throw error;
        await resolveVaultPath(root, stagedRel, {write:true});
        await resolveVaultPath(root, target.cleanRel, {write:true, missingLeaf:true});
        await copyFile(staged, target.absolutePath, constants.COPYFILE_EXCL);
      });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new ProjectError('A vault file already exists at the target.',409);
      throw error;
    }
  } finally {
    // Once published, the staged name has two links until cleanup. Check its parent before unlinking it.
    await resolveVaultPath(root, parent, {directory:true, write:true}).catch(() => null).then(async checked => {
      if (checked) await unlink(stagedOwned ? staged : pending).catch(() => {});
    });
  }
}
