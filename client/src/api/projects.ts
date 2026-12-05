import type { Progress } from './milestones';
import { apiFetch } from './client';

export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed';

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  planning: 'Planning',
  active: 'Active',
  on_hold: 'On hold',
  completed: 'Completed',
};

export type ClientInfo = { _id: string; name: string; company: string };

export type Project = {
  _id: string;
  clientId: string;
  name: string;
  description: string;
  status: ProjectStatus;
  startDate: string;
  client?: ClientInfo;
  progress?: Progress;
};

export type ProjectInput = {
  clientId: string;
  name: string;
  description: string;
  status: ProjectStatus;
  startDate: string;
};

export const listProjects = () => apiFetch<{ projects: Project[] }>('/projects');
export const getProject = (id: string) => apiFetch<{ project: Project }>(`/projects/${id}`);
export const listClients = () => apiFetch<{ clients: ClientInfo[] }>('/clients');

export const createProject = (body: ProjectInput) =>
  apiFetch<{ project: Project }>('/projects', { method: 'POST', body: JSON.stringify(body) });

export const updateProject = (id: string, body: Partial<ProjectInput>) =>
  apiFetch<{ project: Project }>(`/projects/${id}`, { method: 'PUT', body: JSON.stringify(body) });

export const deleteProject = (id: string) => apiFetch<unknown>(`/projects/${id}`, { method: 'DELETE' });