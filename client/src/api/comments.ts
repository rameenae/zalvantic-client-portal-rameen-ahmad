import { apiFetch } from './client';

export type Comment = {
  _id: string;
  projectId: string;
  milestoneId: string | null;
  text: string;
  createdAt: string;
  author?: { email: string; role: 'admin' | 'client' };
};

export const listComments = (projectId: string) =>
  apiFetch<{ comments: Comment[] }>(`/projects/${projectId}/comments`);

export const createComment = (projectId: string, body: { text: string; milestoneId?: string }) =>
  apiFetch<{ comment: Comment }>(`/projects/${projectId}/comments`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

export const deleteComment = (projectId: string, id: string) =>
  apiFetch<unknown>(`/projects/${projectId}/comments/${id}`, { method: 'DELETE' });