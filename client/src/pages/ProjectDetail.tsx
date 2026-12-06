import FilesSection from '../components/FilesSection';
import CommentsSection from '../components/CommentsSection';
import HistorySection from '../components/HistorySection';
import MilestoneSection from '../components/MilestoneSection';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../auth/AuthContext';

import {
  deleteProject,
  getProject,
  updateProject,
  STATUS_LABELS,
  type Project,
  type ProjectStatus,
} from '../api/projects';

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [project, setProject] = useState<Project | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [version, setVersion] = useState(0);
  const [draft, setDraft] = useState({
    name: '',
    description: '',
    status: 'planning' as ProjectStatus,
  });

  useEffect(() => {
    if (!id) return;
    getProject(id)
      .then((d) => setProject(d.project))
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load project'));
  }, [id]);

  function startEdit() {
    if (!project) return;
    setDraft({ name: project.name, description: project.description, status: project.status });
    setEditing(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!id || !project) return;
    try {
      const d = await updateProject(id, draft);
      setProject({ ...project, ...d.project, client: project.client });
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    }
  }

  async function handleDelete() {
    if (!id || !window.confirm('Delete this project?')) return;
    try {
      await deleteProject(id);
      navigate('/projects');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete');
    }
  }

  if (!project) {
    return (
      <Layout title="Project">
        <Link to="/projects" className="back">Back to projects</Link>
        {error ? <p className="error">{error}</p> : <p className="muted">Loading...</p>}
      </Layout>
    );
  }

  return (
    <Layout title={project.name}>
      <Link to="/projects" className="back">Back to projects</Link>
      {error && <p className="error">{error}</p>}

      <div className="card">
        {editing ? (
          <form onSubmit={handleSave}>
            <input
              className="input"
              required
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
            <textarea
              className="input"
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            />
            <select
              className="input"
              value={draft.status}
              onChange={(e) => setDraft({ ...draft, status: e.target.value as ProjectStatus })}
            >
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <div className="row">
              <button className="btn" type="submit">Save</button>
              <button className="btn btn-outline" type="button" onClick={() => setEditing(false)}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <>
            <StatusBadge status={project.status} />
            <p>{project.description || 'No description yet.'}</p>
            {project.client && (
              <p className="muted">
                Client: {project.client.company} ({project.client.name})
              </p>
            )}
            <p className="muted">Started {new Date(project.startDate).toLocaleDateString()}</p>
            {isAdmin && (
              <div className="row">
                <button className="btn btn-outline" onClick={startEdit}>Edit</button>
                <button className="btn btn-danger" onClick={handleDelete}>Delete</button>
              </div>
            )}
          </>
        )}
      </div>
                <MilestoneSection
        projectId={project._id}
        isAdmin={isAdmin}
        onChanged={() => setVersion((v) => v + 1)}
      />
      <FilesSection projectId={project._id} />
      <CommentsSection projectId={project._id} refreshKey={version} />
      <HistorySection projectId={project._id} refreshKey={version} />
          
    </Layout>
  );
}