import { listVaultDirectory, readVaultFile, vaultPrivatePath } from './vault-filesystem.ts';
import { readScopedVaultNote } from './vault-memory-broker.ts';
import { containsUnsafeCredentialText } from './audit-export.ts';
import { previewVaultEntry } from '../lib/hogwarts/vault-reconcile.ts';
import type { AgentManifest } from './agent-manifests.ts';

export type MemoryCard = { agent: string; date: string; title: string; summary: string };
const office = 'Hogwarts Office';
const unsafe = (text: string) => containsUnsafeCredentialText(text) ||
  /(?:\b(?:password|secret|token|cookie|api[_ -]?key)["']?\s*[:=]|-----BEGIN .*PRIVATE KEY|(?:github_pat_|gh[pousr]_|xox[baprs]-)\S+|(?:^|[\\/\s[(])Personal[\\/])/im.test(text);

export async function browseOfficeMemory(root: string, agents: Pick<AgentManifest,'agentId'|'displayName'|'memoryScope'|'status'>[],
  projects: string[]) {
  const cards: MemoryCard[] = [];
  let remaining = 512;
  let truncated = false;
  async function walk(folder: string, depth: number, agent?: typeof agents[number]) {
    let entries;
    try { entries = await listVaultDirectory(root,folder); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
      throw error;
    }
    for (const entry of entries.sort((a,b) => a.name.localeCompare(b.name))) {
      if (--remaining < 0) { truncated = true; return; }
      const path = folder + '/' + entry.name;
      try {
        if (entry.isSymbolicLink() || /^(?:\.|personal(?:\.|$))/i.test(entry.name.normalize('NFKC')) ||
            vaultPrivatePath(path) || previewVaultEntry(path).restricted) continue;
        if (entry.isDirectory()) {
          if (depth > 0) await walk(path,depth-1);
          else truncated = true;
          continue;
        }
        if (!entry.isFile() || (!/\.md$/i.test(entry.name) && !(agent && /^[a-z][a-z0-9-]{1,63}\.json$/.test(entry.name))) || /\.v\d+\.md$/i.test(entry.name)) continue;
        const file = await readVaultFile(root,path);
        let date = file.updatedAt;
        let title = entry.name.slice(0,-3).replace(/[-_]+/g,' ');
        let summary = '';
        if (agent && (/\.json$/i.test(entry.name) || /^learning-/i.test(entry.name) || /^(?:---\r?\n)?bejLesson:/i.test(file.content))) {
          // Resolve supersession, forgetting and project ownership through the broker.
          for (const projectId of projects) {
            try {
              const note = await readScopedVaultNote(root, { version:1, agentId:agent.agentId, projectId,
                readPrefixes:[folder], writeLessonPrefix:folder+'/', explicitPersonalNotes:[],
                allowPolicyWrites:false, allowSourceEdits:false },path);
              const record = JSON.parse(path.endsWith('.json') ? note.content : /^---\r?\nbejLesson: ([^\r\n]+)/.exec(note.content)![1]);
              summary = record.summary;
              title = record.kind === 'preference' ? 'Preference' : 'Observation';
              date = note.updatedAt;
              break;
            } catch (error) { if ((error as {status?:number}).status !== 404) throw error; }
          }
        } else {
          const body = file.content.replace(/^\uFEFF/,'').replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/,'').trim();
          if (/^---|^bejLesson:/m.test(body) || unsafe(file.content)) continue;
          title = /^#\s+(.+)$/m.exec(body)?.[1] ?? title;
          summary = body.replace(/^#\s+.+$/gm,'').split(/\r?\n\s*\r?\n/).map(p=>p.trim()).find(Boolean) ?? title;
        }
        if (summary && !unsafe(title+' '+summary)) cards.push({agent:agent?.displayName ?? 'Project',
          date:date.slice(0,10), title:title.slice(0,100), summary:summary.replace(/\s+/g,' ').slice(0,320)});
      } catch { /* Omit changed, private or malformed notes without returning their paths. */ }
    }
  }
  for (const agent of agents) {
    const folder = office+'/Agents/'+agent.agentId;
    if (agent.status !== 'disabled' && /^[a-z][a-z0-9-]{2,63}$/.test(agent.agentId) &&
        agent.memoryScope.replace(/\/$/,'') === folder) await walk(folder+'/lessons',0,agent);
  }
  await walk(office+'/Projects',4);
  return { cards:cards.sort((a,b)=>b.date.localeCompare(a.date)), truncated };
}
