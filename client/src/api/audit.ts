import { apiFetch } from './client';

export type AuditEntry = {
  _id: string;
  action: string;
  milestoneTitle: string;
  fromStatus: string | null;
  toStatus: string | null;
  comment: string;
  note: string;
  createdAt: string;
  actor?: { email: string; role: 'admin' | 'client' };
};

export const listAudit = (projectId: string) =>
  apiFetch<{ entries: AuditEntry[] }>(`/projects/${projectId}/audit`);