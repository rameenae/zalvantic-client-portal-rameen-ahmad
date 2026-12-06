import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { deleteFile, downloadFile, listFiles, uploadFile, type FileRecord } from '../api/files';
import { useAuth } from '../auth/AuthContext';

const MAX_MB = 5;
const ALLOWED_EXT = ['.pdf', '.png', '.jpg', '.jpeg', '.txt', '.docx', '.xlsx'];

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default function FilesSection({ projectId }: { projectId: string }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await listFiles(projectId);
      setFiles(data.files);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load files');
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');

    // A quick check for convenience. The server does the real check.
    const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (!ALLOWED_EXT.includes(ext)) {
      setError('This file type is not allowed. Allowed: PDF, PNG, JPG, TXT, DOCX, XLSX.');
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setError(`This file is too large. The limit is ${MAX_MB} MB.`);
      return;
    }

    setBusy(true);
    try {
      await uploadFile(projectId, file);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleDownload(file: FileRecord) {
    setError('');
    try {
      await downloadFile(projectId, file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed');
    }
  }

  async function handleDelete(file: FileRecord) {
    if (!window.confirm(`Delete ${file.name}?`)) return;
    setError('');
    try {
      await deleteFile(projectId, file._id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete');
    }
  }

  return (
    <section>
      <h2>Files</h2>
      {error && <p className="error">{error}</p>}

      {files.length === 0 ? (
        <p className="muted">No files yet.</p>
      ) : (
        <ul className="milestone-list">
          {files.map((f) => {
            const canDelete = isAdmin || f.uploader?.email === user?.email;
            return (
              <li key={f._id} className="milestone">
                <div className="milestone-info">
                  <strong>{f.name}</strong>
                  <span className="muted">
                    {formatSize(f.size)} · {f.uploader?.email} · {new Date(f.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <div className="milestone-actions">
                  <button className="btn btn-outline btn-small" onClick={() => handleDownload(f)}>
                    Download
                  </button>
                  {canDelete && (
                    <button className="btn btn-danger btn-small" onClick={() => handleDelete(f)}>
                      Delete
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="card" style={{ marginTop: 16 }}>
        <h3>Upload a file</h3>
        <p className="muted">PDF, PNG, JPG, TXT, DOCX or XLSX, up to {MAX_MB} MB.</p>
        <input
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.txt,.docx,.xlsx"
          onChange={handleUpload}
          disabled={busy}
        />
        {busy && <p className="muted">Uploading...</p>}
      </div>
    </section>
  );
}