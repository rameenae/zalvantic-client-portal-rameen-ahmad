import { API_URL, apiFetch } from './client';

export type FileRecord = {
  _id: string;
  projectId: string;
  name: string;
  size: number;
  mimeType: string;
  createdAt: string;
  uploader?: { email: string; role: 'admin' | 'client' };
};

const authHeader = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

export const listFiles = (projectId: string) =>
  apiFetch<{ files: FileRecord[] }>(`/projects/${projectId}/files`);

export async function uploadFile(projectId: string, file: File): Promise<void> {
  const body = new FormData();
  body.append('file', file);
  const res = await fetch(`${API_URL}/projects/${projectId}/files`, {
    method: 'POST',
    headers: authHeader(),
    body,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Upload failed');
  }
}

// Downloads need the login token, so we fetch the file and save it ourselves
export async function downloadFile(projectId: string, file: FileRecord): Promise<void> {
  const res = await fetch(`${API_URL}/projects/${projectId}/files/${file._id}/download`, {
    headers: authHeader(),
  });
  if (!res.ok) throw new Error('Download failed');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export const deleteFile = (projectId: string, id: string) =>
  apiFetch<unknown>(`/projects/${projectId}/files/${id}`, { method: 'DELETE' });