import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createComment, deleteComment, listComments, type Comment } from '../api/comments';
import { listMilestones, type Milestone } from '../api/milestones';
import { useAuth } from '../auth/AuthContext';

export default function CommentsSection({
  projectId,
  refreshKey,
}: {
  projectId: string;
  refreshKey?: number;
}) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [comments, setComments] = useState<Comment[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [text, setText] = useState('');
  const [milestoneId, setMilestoneId] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [c, m] = await Promise.all([listComments(projectId), listMilestones(projectId)]);
      setComments(c.comments);
      setMilestones(m.milestones);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load comments');
    }
  }, [projectId]);

    useEffect(() => {
    load();
  }, [load, refreshKey]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await createComment(projectId, { text, milestoneId: milestoneId || undefined });
      setText('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post comment');
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Delete this comment?')) return;
    setError('');
    try {
      await deleteComment(projectId, id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete');
    }
  }

  const milestoneTitle = (id: string | null) => milestones.find((m) => m._id === id)?.title;

  return (
    <section>
      <h2>Comments</h2>
      {error && <p className="error">{error}</p>}

      {comments.length === 0 ? (
        <p className="muted">No comments yet.</p>
      ) : (
        <ul className="comment-list">
          {comments.map((c) => {
            const canDelete = isAdmin || c.author?.email === user?.email;
            const about = milestoneTitle(c.milestoneId);
            return (
              <li key={c._id} className="comment">
                <div className="comment-head">
                  <strong>{c.author?.email}</strong>
                  <span className={`badge badge-${c.author?.role}`}>{c.author?.role}</span>
                  <span className="muted">{new Date(c.createdAt).toLocaleString()}</span>
                  {about && <span className="tag">About: {about}</span>}
                  {canDelete && (
                    <button className="btn btn-outline btn-small" onClick={() => handleDelete(c._id)}>
                      Delete
                    </button>
                  )}
                </div>
                <p>{c.text}</p>
              </li>
            );
          })}
        </ul>
      )}

      <div className="card">
        <h3>Add a comment</h3>
        <form onSubmit={handleSubmit}>
          <select className="input" value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)}>
            <option value="">About the whole project</option>
            {milestones.map((m) => (
              <option key={m._id} value={m._id}>
                About milestone: {m.title}
              </option>
            ))}
          </select>
          <textarea
            className="input"
            required
            maxLength={2000}
            placeholder="Write a comment..."
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button className="btn" type="submit">Post comment</button>
        </form>
      </div>
    </section>
  );
}