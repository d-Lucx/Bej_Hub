// Display defaults also cover pre-v1.5 rosters without rewriting signed manifests.
export const officeSkills = {
  'albus-dumbledore': ['daily-briefing', 'task-routing', 'approval-triage', 'milestone-reporting'],
  'minerva-mcgonagall': ['schedule-planning', 'capacity-review', 'priority-balancing'],
  'hermione-granger': ['codebase-research', 'vault-memory-curation', 'daily-plan-synthesis', 'lesson-extraction'],
  'harry-potter': ['feature-implementation', 'bug-fixing', 'targeted-testing', 'patch-proposal'],
  'cedric-diggory': ['regression-verification', 'diff-audit', 'ui-smoke-check', 'release-readiness'],
  'ron-weasley': ['task-triage', 'status-tracking', 'discord-relay'],
};

export function staffSkills(id: string, manifest?: {status:string; skills:string[]}) {
  if (manifest && manifest.status !== 'active') return [];
  const skills = manifest?.skills ?? [];
  const legacy = ['using-superpowers', 'caveman', 'test-driven-development', 'systematic-debugging', 'verification-before-completion'];
  if (skills.some(skill => !legacy.includes(skill))) return skills;
  return Object.hasOwn(officeSkills, id) ? officeSkills[id as keyof typeof officeSkills] : skills;
}
