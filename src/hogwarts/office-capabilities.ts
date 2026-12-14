import { staffSkills } from './office-skills.ts';
import type { OperatorSnapshot } from './operator-handler.ts';
import type { OfficeActivitySnapshot } from './office-activity.ts';

export function capabilities(activity: OfficeActivitySnapshot, operator: OperatorSnapshot, secretary: boolean) {
  const recent = operator.discordOutbox.entries.find(({ event }) =>
    event?.kind === 'release_milestone' || (event?.kind === 'agent_progress' && event.milestone));
  return {
    integrations: [
      ['Obsidian Vault', operator.vaultLayout ? 'Connected' : 'Unavailable'],
      ['Bej-Secretary', secretary ? 'Snapshot available' : 'No snapshot'],
      ['Discord Milestones', recent ? 'Last delivery · ' + recent.status.replaceAll('_',' ') : 'No recent receipt'],
    ],
    agents: activity.agents.map(agent => {
      const manifest = operator.roster.agents.find(item => item.agentId === agent.id);
      const enabled = manifest?.status === 'active';
      return { ...agent, role:agent.id === 'ron-weasley' ? 'Operations & errands' : manifest?.role ?? 'Castle profile', status:manifest?.status ?? 'No worker assigned',
        engine:manifest?.engine === 'codex' ? 'Codex CLI' : manifest?.engine === 'manual' ? 'Manual' : manifest?.engine ?? 'Unassigned',
        skills:staffSkills(agent.id, manifest),
        tests:enabled && manifest.allowedTools.includes('run_tests') ? 'Allowed' : 'Unavailable' };
    }),
  };
}
