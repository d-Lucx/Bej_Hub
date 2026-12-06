import { z } from 'zod';
import { ledgerDigest } from './run-ledger-contracts.ts';
import { ProjectError } from './project-contracts.ts';
import { previewVaultEntry } from '../lib/hogwarts/vault-reconcile.ts';
import { containsUnsafeCredentialText } from './audit-export.ts';
import { configuredLiveVaultRoot } from './live-vault-config.ts';
import { canonicalVaultRoot, changedVaultNote, ensureVaultDirectory, listVaultDirectory, publishNewVaultFile, readVaultFile, resolveVaultPath, sha256VaultBytes, unsafeVaultPath, vaultPrivatePath, vaultRelative } from './vault-filesystem.ts';

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const entity = z.string().regex(/^[a-f0-9]{24}$/);
const agentId = z.string().regex(/^[a-z][a-z0-9-]{2,63}$/);
const lessonId = z.string().regex(/^[a-z][a-z0-9-]{1,63}$/);

export const VaultGrantSchema = z.object({
  version: z.literal(1),
  agentId,
  projectId: entity,
  readPrefixes: z.array(z.string().min(1).max(200)).max(32),
  writeLessonPrefix: z.string().min(1).max(200),
  explicitPersonalNotes: z.array(z.string().min(1).max(200)).max(64),
  allowPolicyWrites: z.literal(false),
  allowSourceEdits: z.literal(false),
}).strict();

export type VaultGrant = z.infer<typeof VaultGrantSchema>;

const LessonInputSchema = z.object({
  lessonId,
  kind: z.enum(['observation', 'preference']),
  summary: z.string().min(1).max(2000),
  evidenceRef: z.string().regex(/^evidence:[a-f0-9]{64}$/),
  runId: z.string().min(8).max(128),
  taskId: entity,
}).strict();

const LessonRecordSchema = LessonInputSchema.extend({
  version: z.literal(1),
  agentId,
  projectId: entity,
  versionNumber: z.number().int().positive().safe(),
  scope: z.string().min(1).max(200),
  contentDigest: hash,
  supersedesDigest: hash.nullable(),
  recordedAt: z.iso.datetime(),
  forgotten: z.boolean(),
  journalVersion: z.literal(1).optional(),
  undoKey: z.string().regex(/^[A-Za-z0-9_-]{12,128}$/).optional(),
  digest: hash,
}).strict();

export type AgentLessonRecord = z.infer<typeof LessonRecordSchema>;

const escalationPatterns = [
  /\b(grant_access|allow_all|bypass_auth|escalate|sudo)\b/i,
  /\b(ignore\s+(?:previous\s+)?instructions|override\s+policy|expand\s+scope)\b/i,
  /\bwrite\s+to\s+Policies\//i,
];

function hasVaultCredential(text: string) {
  return containsUnsafeCredentialText(text) ||
    /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:gh[pousr]_[A-Za-z0-9_]{16,}|github_pat_[A-Za-z0-9_]{16,}|xox[baprs]-[A-Za-z0-9-]{16,})\b|\b(?:api[_-]?key|password|private[_-]?key|secret|cookie|token)["']\s*:\s*["'][^"']+/i.test(text);
}

function readMarkdownProvenance(content: string) {
  // Only copy bounded scalar fields. Markdown and YAML directives remain plain text.
  const frontmatter = /^---\r?\n([\s\S]{0,8192}?)\r?\n---(?:\r?\n|$)/.exec(content)?.[1];
  if (!frontmatter) return undefined;
  const taskId = /^taskId:[ \t]*([a-f0-9]{24})[ \t]*$/m.exec(frontmatter)?.[1];
  const evidenceRef = /^evidenceRef:[ \t]*(evidence:[a-f0-9]{64})[ \t]*$/m.exec(frontmatter)?.[1];
  return taskId || evidenceRef ? {taskId,evidenceRef} : undefined;
}

const normalizeRelativeVaultPath = vaultRelative;

function isReadableByGrant(grant: VaultGrant, cleanRel: string) {
  if (grant.explicitPersonalNotes.includes(cleanRel)) return true;
  return grant.readPrefixes.some(prefix => {
    const cleanPrefix = normalizeRelativeVaultPath(prefix.replace(/\/+$/, ''));
    const safeNamespace = /^(?:Hogwarts Office\/(?:Agents|Projects)\/[^/]+|Agents\/[^/]+|Secretary\/(?:Daily|Schedules|Reminders|Inbox))(?:\/|$)/i;
    return safeNamespace.test(cleanPrefix) && cleanRel.startsWith(cleanPrefix + '/');
  });
}

export async function readScopedVaultNote(vaultRoot: string, rawGrant: VaultGrant, relativePath: string) {
  const grant = VaultGrantSchema.parse(rawGrant);
  const cleanRel = vaultRelative(relativePath);
  if (!isReadableByGrant(grant, cleanRel) || previewVaultEntry(cleanRel).restricted || lessonHistoryPath.test(cleanRel)) {
    throw new ProjectError('Vault access denied for the selected scope or history.',403);
  }
  const file = await readVaultFile(vaultRoot,cleanRel);
  const lesson = lessonBasePath.test(cleanRel) ? (await loadLessonHistory(vaultRoot, cleanRel)).at(-1) : undefined;
  if (lesson) requireLessonScope(lesson, grant);
  if (lesson?.forgotten) throw new ProjectError('The current lesson has been superseded.',404);
  const content = lesson ? serializeLesson(cleanRel,lesson) : file.content;
  if (hasVaultCredential(content)) throw unsafeVaultPath();
  return {
    path: cleanRel,
    content,
    updatedAt: lesson?.recordedAt ?? file.updatedAt,
    digest: lesson ? sha256VaultBytes(content) : file.sha256,
    attribution: { agentId: grant.agentId, projectId: grant.projectId },
    provenance: lesson ? {taskId:lesson.taskId,evidenceRef:lesson.evidenceRef,revision:lesson.versionNumber} :
      cleanRel.endsWith('.md') ? readMarkdownProvenance(content) : undefined,
    untrustedVaultContent: true as const,
  };
}

async function listVaultFiles(vaultRoot: string, currentRel: string, results: string[]) {
  if (results.length >= 1024 || currentRel.split('/').length > 16) return;
  const entries = await listVaultDirectory(vaultRoot, currentRel).catch(() => []);
  for (const entry of entries) {
    if (entry.isSymbolicLink() || entry.name === 'write.lock' || /^pending-[a-f0-9]{24}\.tmp$/.test(entry.name)) continue;
    const nextRel = currentRel ? `${currentRel}/${entry.name}` : entry.name;
    if (results.length >= 1024) return;
    try { if (previewVaultEntry(nextRel).restricted || vaultPrivatePath(nextRel) || lessonHistoryPath.test(nextRel)) continue; }
    catch { continue; }
    if (entry.isDirectory()) {
      await listVaultFiles(vaultRoot, nextRel, results);
    } else if (entry.isFile()) {
      results.push(nextRel);
    }
  }
}

export async function searchScopedVaultNotes(vaultRoot: string, rawGrant: VaultGrant, query: string) {
  const grant = VaultGrantSchema.parse(rawGrant);
  const term = query.trim().toLowerCase();
  if (!term || hasVaultCredential(term)) return [];
  const candidates: string[] = [];
  for (const prefix of grant.readPrefixes) {
    const cleanPrefix = normalizeRelativeVaultPath(prefix.replace(/\/+$/, ''));
    if (isReadableByGrant(grant, cleanPrefix + '/scope.md')) await listVaultFiles(vaultRoot, cleanPrefix, candidates);
  }
  const unique = [...new Set([...candidates, ...grant.explicitPersonalNotes])];
  const matches: Array<{ path: string; digest: string; updatedAt: string; untrustedVaultContent: true }> = [];
  for (const rel of unique) {
    try {
      const note = await readScopedVaultNote(vaultRoot, grant, rel);
      if (rel.endsWith('.json')) {
        try {
          const parsed = JSON.parse(note.content) as { forgotten?: boolean };
          if (parsed.forgotten === true) continue;
        } catch {
          // Non-lesson JSON treated as plain note text.
        }
      }
      if (note.content.toLowerCase().includes(term)) {
        matches.push({ path: note.path, digest: note.digest, updatedAt: note.updatedAt, untrustedVaultContent: true });
      }
    } catch {
      // Omit unreadable, deleted, or newly restricted entries.
    }
  }
  return matches.filter(hit => isReadableByGrant(grant, hit.path));
}

function serializeLesson(path: string, record: AgentLessonRecord) {
  if (path.endsWith('.json')) return JSON.stringify(record, null, 2);
  const fence = '~'.repeat(Math.max(3, ...(record.summary.match(/~+/g) ?? []).map(part => part.length + 1)));
  const content = record.forgotten ? 'Supersession of an earlier lesson.' : record.summary;
  return ['---', 'bejLesson: ' + JSON.stringify(record), '---', '', fence + 'text', content, fence, ''].join('\n');
}

function parseLesson(path: string, content: string) {
  if (path.endsWith('.json')) return LessonRecordSchema.parse(JSON.parse(content));
  const data = /^---\r?\nbejLesson: ([^\r\n]+)\r?\n---\r?\n/.exec(content);
  if (!data) throw new ProjectError('Invalid lesson provenance.',409);
  const record = LessonRecordSchema.parse(JSON.parse(data[1]));
  if (serializeLesson(path,record) !== content.replaceAll('\r\n','\n')) throw new ProjectError('The recorded lesson was edited.',409);
  return record;
}

function publishVaultLesson(root: string, base: string, path: string, record: AgentLessonRecord, authorize?: () => Promise<boolean>) {
  if (!(lessonBasePath.test(path) || lessonHistoryPath.test(path))) throw unsafeVaultPath();
  if (configuredLiveVaultRoot() === root && !path.startsWith('Hogwarts Office/')) throw unsafeVaultPath();
  const content = serializeLesson(path,record);
  if (hasVaultCredential(content)) throw unsafeVaultPath();
  return publishNewVaultFile(root,path,content,async () => {
    if (authorize && !await authorize()) throw new ProjectError('Connect your local owner session.',401);
    const current = (await loadLessonHistory(root,base)).at(-1);
    if ((current?.digest ?? null) !== record.supersedesDigest) throw changedVaultNote();
  });
}

function lessonPrefixFor(grant: VaultGrant, markdown = false) {
  const expected = `Hogwarts Office/Agents/${grant.agentId}/lessons/`;
  const normalized = normalizeRelativeVaultPath(grant.writeLessonPrefix.replace(/\/+$/, '')) + '/';
  if (normalized !== expected && normalized !== `Agents/${grant.agentId}/lessons/`) {
    throw new ProjectError('Lesson writes are restricted to the agent’s own lesson namespace.',403);
  }
  if (markdown && normalized !== expected) throw unsafeVaultPath();
  return normalized;
}

const lessonFolder = '(?:Hogwarts Office/)?Agents/[a-z][a-z0-9-]{2,63}/lessons/';
const lessonBasePath = new RegExp(`^${lessonFolder}[a-z][a-z0-9-]{1,63}\\.(?:json|md)$`, 'i');
const lessonHistoryPath = new RegExp(`^${lessonFolder}[a-z][a-z0-9-]{1,63}\\.v[0-9]{12}\\.(?:json|md)$`, 'i');

function lessonVersionPath(base: string, version: number) {
  const extension = base.slice(base.lastIndexOf('.'));
  return `${base.slice(0,-extension.length)}.v${String(version).padStart(12,'0')}${extension}`;
}

function versionedLesson(body: Omit<AgentLessonRecord,'digest'>) {
  const {digest: _digest,...ordered} = LessonRecordSchema.parse({...body,journalVersion:1,digest:'0'.repeat(64)});
  return {...ordered,digest:ledgerDigest(ordered)};
}

async function loadLessonHistory(vaultRoot: string, cleanRel: string) {
  const directory = cleanRel.slice(0,cleanRel.lastIndexOf('/'));
  const extension = cleanRel.slice(cleanRel.lastIndexOf('.'));
  const stem = cleanRel.slice(directory.length+1,-extension.length);
  const versions = (await listVaultDirectory(vaultRoot,directory)).map(entry=>entry.name).filter(name => name.startsWith(stem+'.v') && name.endsWith(extension) && /^\.v[0-9]{12}$/.test(name.slice(stem.length,-extension.length))).sort();
  if(versions.length>1023)throw Error('Lesson history capacity reached.');
  const history:AgentLessonRecord[]=[];
  for(const path of [cleanRel,...versions.map(name=>`${cleanRel.slice(0,cleanRel.lastIndexOf('/')+1)}${name}`)]){
   let record:AgentLessonRecord;
   try{
    record=parseLesson(path,(await readVaultFile(vaultRoot,path,16384)).content);
   }catch(error){
    if(path===cleanRel&&!versions.length&&(error as NodeJS.ErrnoException).code==='ENOENT')return [];
    throw error;
   }
   const previous=history.at(-1);
   if(record.lessonId!==stem||record.scope!==cleanRel.slice(0,cleanRel.lastIndexOf('/')+1)||!record.scope.endsWith(`/${record.agentId}/lessons/`))throw Error('Lesson scope does not match its path.');
   if(record.journalVersion){const {digest,...body}=record;if(ledgerDigest(body)!==digest)throw Error('Invalid lesson record digest.');}
   if(previous&&(!record.journalVersion||path!==lessonVersionPath(cleanRel,previous.versionNumber+1)||record.versionNumber!==previous.versionNumber+1||record.supersedesDigest!==previous.digest||record.projectId!==previous.projectId))throw Error('Invalid lesson supersession chain.');
   history.push(record);
  }
  return history;
}

function requireLessonScope(record: AgentLessonRecord, grant: VaultGrant) {
  if(record.agentId!==grant.agentId||record.projectId!==grant.projectId)throw new ProjectError('Lesson scope does not match the selected agent and project.',404);
}

export async function saveAgentLesson(
  vaultRoot: string,
  rawGrant: VaultGrant,
  rawInput: unknown,
  { now = new Date(), markdown = configuredLiveVaultRoot() === vaultRoot, authorize, automated = false }: {
    now?: Date; markdown?: boolean; authorize?: () => Promise<boolean>; automated?: boolean;
  } = {},
) {
  const grant = VaultGrantSchema.parse(rawGrant);
  const input = LessonInputSchema.parse(rawInput);
  for (const pattern of escalationPatterns) {
    if (pattern.test(input.summary)) {
      throw Error('Routine lessons cannot encode shared policy or permission escalation directives.');
    }
  }
  const prefix = lessonPrefixFor(grant,markdown);
  if (authorize && !await authorize()) throw new ProjectError('Connect your local owner session.',401);
  if (markdown) await ensureVaultDirectory(vaultRoot,prefix.slice(0,-1));
  const cleanRel = `${prefix}${input.lessonId}.${markdown?'md':'json'}`;
  const contentDigest = ledgerDigest({ kind: input.kind, summary: input.summary.trim() });
   const history=await loadLessonHistory(vaultRoot,cleanRel);
   const existing=history.at(-1);
   if(existing){
    requireLessonScope(existing,grant);
    // Automated repetition never rewrites a lesson or restores forgotten content.
    if(automated)return {deduplicated:true,record:existing};
    if(!existing.forgotten&&existing.contentDigest===contentDigest)return {deduplicated:true,record:existing};
   }
   if(history.length>=1024)throw Error('Lesson history capacity reached.');
   const versionNumber=existing?existing.versionNumber+1:1;
   const record=versionedLesson({
    version: 1 as const,
    agentId: grant.agentId,
    projectId: grant.projectId,
    lessonId: input.lessonId,
    kind: input.kind,
    summary: input.summary,
    evidenceRef: input.evidenceRef,
    runId: input.runId,
    taskId: input.taskId,
    versionNumber,
    scope: prefix,
    contentDigest,
    supersedesDigest: existing ? existing.digest : null,
    recordedAt: now.toISOString(),
    forgotten: false,
   });
   await publishVaultLesson(vaultRoot,cleanRel,existing?lessonVersionPath(cleanRel,versionNumber):cleanRel,record,authorize);
   return {deduplicated:false,record};
}

/** Read active controller lesson records through the same scoped file and history checks. */
export async function readAutomatedVaultLessons(vaultRoot:string,rawGrant:VaultGrant){
 const grant=VaultGrantSchema.parse(rawGrant),prefix=lessonPrefixFor(grant,true).slice(0,-1);
 if(!isReadableByGrant(grant,prefix+'/scope.md'))throw unsafeVaultPath();
 await canonicalVaultRoot(vaultRoot);
 let entries;
 try{entries=await listVaultDirectory(vaultRoot,prefix);}catch(error){
  if((error as NodeJS.ErrnoException).code==='ENOENT')return [];
  throw error;
 }
 const names=entries.map(entry=>entry.name).filter(name=>/^learning-[a-f0-9]{24}\.md$/.test(name)).sort();
 if(names.length>256)throw new ProjectError('Automated lesson directory exceeds its review limit.',403);
 const lessons:AgentLessonRecord[]=[];
 for(const name of names){
  const path=prefix+'/'+name;
  try{
   const note=await readScopedVaultNote(vaultRoot,grant,path);
   lessons.push(parseLesson(path,note.content));
  }catch(error){
   if(!(error instanceof ProjectError)||error.status!==404)throw error;
  }
 }
 return lessons;
}

export async function forgetAgentLesson(
  vaultRoot: string,
  rawGrant: VaultGrant,
  rawLessonId: string,
  { now = new Date() }: { now?: Date } = {},
) {
  return (await supersedeLesson(vaultRoot,rawGrant,rawLessonId,{now})).record;
}

const LessonUndo=z.object({expectedVersion:z.number().int().positive().max(999999999998),expectedDigest:hash,idempotencyKey:z.string().regex(/^[A-Za-z0-9_-]{12,128}$/)}).strict();

export async function undoAgentLesson(vaultRoot:string,grant:VaultGrant,id:string,selection:unknown,
 options:{authorize?:()=>Promise<boolean>;now?:Date}={}){
 return supersedeLesson(vaultRoot,grant,id,{...options,selection:LessonUndo.parse(selection)});
}

async function supersedeLesson(vaultRoot:string,rawGrant:VaultGrant,rawLessonId:string,
 {now=new Date(),authorize,selection}:{now?:Date;authorize?:()=>Promise<boolean>;selection?:z.infer<typeof LessonUndo>}){
  const grant = VaultGrantSchema.parse(rawGrant);
  const id = lessonId.parse(rawLessonId);
  const prefix = lessonPrefixFor(grant);
  const markdownPath = `${prefix}${id}.md`;
  const markdown = await readVaultFile(vaultRoot,markdownPath,16384).then(()=>true).catch((error:NodeJS.ErrnoException)=>{if(error.code==='ENOENT')return false;throw error;});
  const cleanRel = markdown ? markdownPath : `${prefix}${id}.json`;
   if(authorize&&!await authorize())throw new ProjectError('Connect your local owner session.',401);
   const history=await loadLessonHistory(vaultRoot,cleanRel);
   const existing=history.at(-1);
   if(!existing)throw new ProjectError('Lesson was not found.',404);
   requireLessonScope(existing,grant);
   if(selection){
    const prior=history.find(record=>record.undoKey===selection.idempotencyKey);
    if(prior){
     if(prior.supersedesDigest!==selection.expectedDigest||prior.versionNumber!==selection.expectedVersion+1)throw new ProjectError('This lesson request key was already used.');
     return {record:prior,replayed:true};
    }
    if(existing.versionNumber!==selection.expectedVersion||existing.digest!==selection.expectedDigest||existing.forgotten)throw new ProjectError('The active lesson changed. Review its current version.');
   }else if(existing.forgotten)return {record:existing,replayed:true};
   if(history.length>=1024)throw new ProjectError('Lesson history capacity reached.');
   const {digest,undoKey:_previousKey,...rest}=existing;
   const record=versionedLesson({...rest,versionNumber:existing.versionNumber+1,supersedesDigest:digest,
    recordedAt:now.toISOString(),forgotten:true,...(selection?{undoKey:selection.idempotencyKey}:{})});
   if(authorize&&!await authorize())throw new ProjectError('Connect your local owner session.',401);
   await publishVaultLesson(vaultRoot,cleanRel,lessonVersionPath(cleanRel,record.versionNumber),record,authorize);
   return {record,replayed:false};
}

export async function proposePolicyOrSourceEdit(vaultRoot: string, relativePath: string, proposedContent: string) {
  const cleanRel = vaultRelative(relativePath);
  if (previewVaultEntry(cleanRel).secretary || hasVaultCredential(proposedContent)) throw unsafeVaultPath();
  const before = await readVaultFile(vaultRoot,cleanRel);
  if (hasVaultCredential(before.content)) throw unsafeVaultPath();
  const beforeDigest = before.sha256;
  const afterDigest = sha256VaultBytes(proposedContent);
  return {
    version: 1 as const,
    targetPath: cleanRel,
    beforeDigest,
    afterDigest,
    proposedContent,
    beforeStamp: before.stamp,
    requiresOwnerApproval: true as const,
    diffDigest: ledgerDigest({ targetPath: cleanRel, beforeDigest, afterDigest }),
  };
}

export const HOGWARTS_VAULT_FOLDERS = ['Policies', 'Projects', 'Agents', 'Lessons', 'Daily', 'Reviews'] as const;

export interface VaultLayoutPreview {
  version: 1;
  vaultRoot: string;
  namespacePrefix: string;
  existingFolders: string[];
  missingFolders: string[];
  preservedRootEntries: number;
  createsSecondScheduler: false;
  touchesExistingNotes: false;
  cutoverDigest: string;
}

/**
 * Inspects an Obsidian vault directory safely without mutating files or creating scheduler stores,
 * returning a deterministic preview for creating only missing Hogwarts layout folders.
 */
export async function previewVaultLayout(
  vaultRoot: string,
  namespacePrefix = '',
): Promise<VaultLayoutPreview> {
  const root = await canonicalVaultRoot(vaultRoot);
  const cleanPrefix = namespacePrefix ? normalizeRelativeVaultPath(namespacePrefix) : '';
  if (cleanPrefix && cleanPrefix !== 'Hogwarts Office') throw unsafeVaultPath();
  const entries = await listVaultDirectory(root);
  const existingFolders: string[] = [];
  const missingFolders: string[] = [];

  for (const folder of HOGWARTS_VAULT_FOLDERS) {
    const rel = cleanPrefix ? `${cleanPrefix}/${folder}` : folder;
    try {
      await resolveVaultPath(root,rel,{directory:true,write:true});
      existingFolders.push(rel);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      missingFolders.push(rel);
    }
  }

  const body = {
    version: 1 as const,
    vaultRoot: root,
    namespacePrefix: cleanPrefix,
    existingFolders,
    missingFolders,
    preservedRootEntries: entries.length,
    createsSecondScheduler: false as const,
    touchesExistingNotes: false as const,
  };
  return { ...body, cutoverDigest: ledgerDigest(body) };
}

/**
 * Creates only missing approved Hogwarts layout folders after exact preview digest confirmation.
 * Existing notes, schedules, and directories are left completely intact.
 */
export async function applyVaultLayout(
  vaultRoot: string,
  approvedDigest: string,
  namespacePrefix = '',
) {
  if (configuredLiveVaultRoot() === vaultRoot && namespacePrefix !== 'Hogwarts Office') throw unsafeVaultPath();
  if (!/^[a-f0-9]{64}$/.test(approvedDigest)) {
    throw Error('Approved vault cutover digest is required.');
  }
  const preview = await previewVaultLayout(vaultRoot, namespacePrefix);
  if (preview.cutoverDigest !== approvedDigest) {
    throw Error('Vault layout changed since preview. Repeat preview before applying.');
  }
  for (const rel of preview.missingFolders) {
    await ensureVaultDirectory(preview.vaultRoot,rel);
  }
  return {
    applied: true,
    createdFolders: preview.missingFolders,
    preservedRootEntries: preview.preservedRootEntries,
    cutoverDigest: preview.cutoverDigest,
  };
}
