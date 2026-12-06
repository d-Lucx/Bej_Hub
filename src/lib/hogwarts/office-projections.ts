import type { AgentManifest } from '../../hogwarts/agent-manifests.ts';
import type { ProjectState, ProjectTask } from '../../hogwarts/project-contracts.ts';
import { taskWorkState } from '../../hogwarts/task-work.ts';
import type { OfficeTask, TaskStatus } from './office-types.ts';

type ActiveTask = { projectId: string; taskId: string };
const key = (projectId: string, taskId: string) => `${projectId}:${taskId}`;

function triageStatus(task: ProjectTask, active: boolean): TaskStatus {
  const work = taskWorkState(task);
  if (work === 'completed') return 'COMPLETED';
  if (work === 'cancelled') return 'CANCELLED';
  if (work === 'blocked' || task.dependencyBlockers?.length) return 'BLOCKED';
  if (active) return 'IN_PROGRESS';
  if (task.status === 'awaiting_qa' || task.status === 'verified') return 'IN_REVIEW';
  if (task.coordination?.assignee) return 'ASSIGNED';
  return task.status === 'planned' && !task.coordination ? 'DRAFT' : 'READY';
}

export function projectOfficeTasks(state: ProjectState, activeTask?: ActiveTask | null): OfficeTask[] {
  return state.projects.flatMap(project => {
    const rank = new Map(project.taskOrder?.map((id, index) => [id, index]));
    const order = [...project.tasks].sort((left, right) =>
      (rank.get(left.id) ?? rank.size) - (rank.get(right.id) ?? rank.size));
    return order.map(task => ({
      id: key(project.id, task.id),
      taskId: task.id,
      projectId: project.id,
      project: project.name,
      title: task.title,
      status: triageStatus(task, activeTask?.projectId === project.id && activeTask.taskId === task.id),
      qaStatus: task.status,
      assigneeId: task.coordination?.assignee ?? null,
      priority: task.triage?.priority ?? task.coordination?.priority ?? null,
      dueDate: task.coordination?.dueDate ?? null,
      plannedDate: task.coordination?.plannedDate ?? null,
      estimateMinutes: task.source?.minutes ?? null,
      dependsOn: (task.coordination?.dependencies ?? []).map(id => key(project.id, id)),
      dependencyBlockers: (task.dependencyBlockers ?? []).map(id => key(project.id, id)),
      tags: [...(task.triage?.tags ?? [])],
      comments: task.triage?.comments?.map(comment => ({ ...comment })) ?? [],
    }));
  });
}

export function projectOfficeAgents(agents: readonly AgentManifest[]) {
  return agents.map(agent => ({
    id: agent.agentId,
    name: agent.displayName,
    officeRole: agent.role,
    house: agent.teamHouse,
    avatar: agent.avatar,
    status: agent.status,
    profileVersion: agent.manifestVersion,
    currentTaskId: agent.currentTask ? key(agent.currentTask.projectId, agent.currentTask.taskId) : null,
  }));
}
