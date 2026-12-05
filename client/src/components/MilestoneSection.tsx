import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createMilestone,
  deleteMilestone,
  listMilestones,
  reorderMilestones,
  updateMilestone,
  MILESTONE_LABELS,
  type Milestone,
  type MilestoneStatus,
  type Progress,
} from '../api/milestones';
import ProgressBar from './ProgressBar';

export default function MilestoneSection({
  projectId,
  isAdmin,
}: {
  projectId: string;
  isAdmin: boolean;
}) {
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [progress, setProgress] = useState<Progress>({ total: 0, approved: 0, percent: 0 });
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');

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

  function handleStatus(id: string, status: MilestoneStatus) {
    run(() => updateMilestone(projectId, id, { status }));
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
          {milestones.map((m, index) => (
            <li key={m._id} className="milestone">
              <div className="milestone-info">
                <strong>{m.title}</strong>
                <span className="muted">Due {new Date(m.dueDate).toLocaleDateString()}</span>
              </div>
              <div className="milestone-actions">
                {isAdmin ? (
                  <>
                    <select
                      className="input"
                      value={m.status}
                      onChange={(e) => handleStatus(m._id, e.target.value as MilestoneStatus)}
                    >
                      {Object.entries(MILESTONE_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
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
                ) : (
                  <span className={`ms ms-${m.status}`}>{MILESTONE_LABELS[m.status]}</span>
                )}
              </div>
            </li>
          ))}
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