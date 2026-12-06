import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createMilestone,
  deleteMilestone,
  listMilestones,
  reorderMilestones,
  transitionMilestone,
  MILESTONE_LABELS,
  type Milestone,
  type MilestoneAction,
  type MilestoneStatus,
  type Progress,
} from '../api/milestones';
import ProgressBar from './ProgressBar';

// The next step an admin can take, by current status
const ADMIN_NEXT: Partial<Record<MilestoneStatus, { action: MilestoneAction; label: string }>> = {
  planned: { action: 'start', label: 'Start work' },
  in_progress: { action: 'request_approval', label: 'Request approval' },
  changes_requested: { action: 'resume', label: 'Resume work' },
};

export default function MilestoneSection({
  projectId,
  isAdmin,
  onChanged,
}: {
  projectId: string;
  isAdmin: boolean;
  onChanged?: () => void;
}) {
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [progress, setProgress] = useState<Progress>({ total: 0, approved: 0, percent: 0 });
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const data = await listMilestones(projectId);
      setMilestones(data.milestones);
      setProgress(data.progress);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load milestones');
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  async function run(action: () => Promise<unknown>) {
    setError('');
    try {
      await action();
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    }
  }

  function handleAdd(e: FormEvent) {
    e.preventDefault();
    run(async () => {
      await createMilestone(projectId, { title, dueDate });
      setTitle('');
      setDueDate('');
    });
  }

  function handleTransition(id: string, action: MilestoneAction) {
    const note = (notes[id] || '').trim();
    if (action === 'request_changes' && !note) {
      setError('Please write a comment explaining the changes you need.');
      return;
    }
    run(async () => {
      await transitionMilestone(projectId, id, action, note || undefined);
      setNotes((n) => ({ ...n, [id]: '' }));
    });
  }

  function handleDelete(id: string) {
    if (!window.confirm('Delete this milestone?')) return;
    run(() => deleteMilestone(projectId, id));
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= milestones.length) return;
    const ids = milestones.map((m) => m._id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    run(() => reorderMilestones(projectId, ids));
  }

  return (
    <section>
      <h2>Progress</h2>
      <div className="card">
        <ProgressBar {...progress} />
      </div>

      <h2>Milestones</h2>
      {error && <p className="error">{error}</p>}

      {milestones.length === 0 ? (
        <p className="muted">No milestones yet.</p>
      ) : (
        <ul className="milestone-list">
          {milestones.map((m, index) => {
            const next = ADMIN_NEXT[m.status];
            return (
              <li key={m._id} className="milestone">
                <div className="milestone-info">
                  <strong>{m.title}</strong>
                  <span className="muted">Due {new Date(m.dueDate).toLocaleDateString()}</span>
                </div>
                <div className="milestone-actions">
                  <span className={`ms ms-${m.status}`}>{MILESTONE_LABELS[m.status]}</span>
                  {isAdmin && next && (
                    <button className="btn btn-small" onClick={() => handleTransition(m._id, next.action)}>
                      {next.label}
                    </button>
                  )}
                  {isAdmin && m.status === 'awaiting_approval' && (
                    <span className="muted">Waiting for the client</span>
                  )}
                  {isAdmin && (
                    <>
                      <button className="btn btn-outline btn-small" onClick={() => move(index, -1)}>
                        Up
                      </button>
                      <button className="btn btn-outline btn-small" onClick={() => move(index, 1)}>
                        Down
                      </button>
                      <button className="btn btn-danger btn-small" onClick={() => handleDelete(m._id)}>
                        Delete
                      </button>
                    </>
                  )}
                </div>

                {!isAdmin && m.status === 'awaiting_approval' && (
                  <div className="approval">
                    <input
                      className="input"
                      placeholder="Add a comment (required if you request changes)"
                      value={notes[m._id] || ''}
                      onChange={(e) => setNotes((n) => ({ ...n, [m._id]: e.target.value }))}
                    />
                    <button className="btn btn-small" onClick={() => handleTransition(m._id, 'approve')}>
                      Approve
                    </button>
                    <button
                      className="btn btn-outline btn-small"
                      onClick={() => handleTransition(m._id, 'request_changes')}
                    >
                      Request changes
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {isAdmin && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3>Add a milestone</h3>
          <form onSubmit={handleAdd}>
            <div className="row">
              <input
                className="input"
                required
                placeholder="Milestone title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <input
                className="input"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
            <button className="btn" type="submit">Add milestone</button>
          </form>
        </div>
      )}
    </section>
  );
}