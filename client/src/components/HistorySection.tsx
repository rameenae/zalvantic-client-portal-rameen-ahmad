import { useCallback, useEffect, useState } from 'react';
import { listAudit, type AuditEntry } from '../api/audit';
import { MILESTONE_LABELS, type MilestoneStatus } from '../api/milestones';

const VERBS: Record<string, string> = {
  start: 'started work on',
  request_approval: 'requested approval for',
  approve: 'approved',
  request_changes: 'requested changes to',
  resume: 'resumed work on',
};

const statusLabel = (s: string | null) => (s ? MILESTONE_LABELS[s as MilestoneStatus] ?? s : '');

function describe(e: AuditEntry) {
  if (e.action === 'comment_deleted' || e.action === 'file_deleted') return e.note;
  return `${VERBS[e.action] ?? e.action} "${e.milestoneTitle}"`;
}

export default function HistorySection({
  projectId,
  refreshKey,
}: {
  projectId: string;
  refreshKey?: number;
}) {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await listAudit(projectId);
      setEntries(data.entries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load history');
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  return (
    <section>
      <h2>History</h2>
      {error && <p className="error">{error}</p>}
      {entries.length === 0 ? (
        <p className="muted">Nothing has happened yet.</p>
      ) : (
        <ul className="comment-list">
          {entries.map((e) => (
            <li key={e._id} className="comment">
              <div className="comment-head">
                <strong>{e.actor?.email}</strong>
                <span className={`badge badge-${e.actor?.role}`}>{e.actor?.role}</span>
                <span className="muted">{new Date(e.createdAt).toLocaleString()}</span>
              </div>
              <p>
                {describe(e)}
                {e.fromStatus && e.toStatus && (
                  <span className="muted">
                    {' '}
                    ({statusLabel(e.fromStatus)} → {statusLabel(e.toStatus)})
                  </span>
                )}
              </p>
              {e.comment && <p className="muted">Comment: {e.comment}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}