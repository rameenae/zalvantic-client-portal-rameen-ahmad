import { apiFetch } from './client';

export type MilestoneStatus =
  | 'planned'
  | 'in_progress'
  | 'awaiting_approval'
  | 'approved'
  | 'changes_requested';

export type MilestoneAction =
  | 'start'
  | 'request_approval'
  | 'approve'
  | 'request_changes'
  | 'resume';

export const MILESTONE_LABELS: Record<MilestoneStatus, string> = {
  planned: 'Planned',
  in_progress: 'In progress',
  awaiting_approval: 'Awaiting approval',
  approved: 'Approved',
  changes_requested: 'Changes requested',
};

export type Milestone = {
  _id: string;
  projectId: string;
  title: string;
  dueDate: string;
  status: MilestoneStatus;
  order: number;
};

export type Progress = { total: number; approved: number; percent: number };

export const listMilestones = (projectId: string) =>
  apiFetch<{ milestones: Milestone[]; progress: Progress }>(`/projects/${projectId}/milestones`);

export const createMilestone = (projectId: string, body: { title: string; dueDate: string }) =>
  apiFetch<{ milestone: Milestone; progress: Progress }>(`/projects/${projectId}/milestones`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

export const updateMilestone = (
  projectId: string,
  id: string,
  body: { title?: string; dueDate?: string }
) =>
  apiFetch<{ milestone: Milestone; progress: Progress }>(`/projects/${projectId}/milestones/${id}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });

export const deleteMilestone = (projectId: string, id: string) =>
  apiFetch<unknown>(`/projects/${projectId}/milestones/${id}`, { method: 'DELETE' });

export const reorderMilestones = (projectId: string, ids: string[]) =>
  apiFetch<{ milestones: Milestone[] }>(`/projects/${projectId}/milestones/reorder`, {
    method: 'PUT',
    body: JSON.stringify({ ids }),
  });

// The only way to change a milestone's status
export const transitionMilestone = (
  projectId: string,
  id: string,
  action: MilestoneAction,
  comment?: string
) =>
  apiFetch<{ milestone: Milestone; progress: Progress }>(
    `/projects/${projectId}/milestones/${id}/transition`,
    { method: 'POST', body: JSON.stringify({ action, comment }) }
  );