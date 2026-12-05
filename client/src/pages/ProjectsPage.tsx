import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import StatusBadge from '../components/StatusBadge';
import ProgressBar from '../components/ProgressBar';
import { useAuth } from '../auth/AuthContext';
import {
  createProject,
  listClients,
  listProjects,
  STATUS_LABELS,
  type ClientInfo,
  type Project,
  type ProjectStatus,
} from '../api/projects';

export default function ProjectsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<ClientInfo[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    clientId: '',
    name: '',
    description: '',
    status: 'planning' as ProjectStatus,
    startDate: '',
  });

  async function load() {
    try {
      const data = await listProjects();
      setProjects(data.projects);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load projects');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    if (isAdmin) {
      listClients()
        .then((d) => setClients(d.clients))
        .catch(() => setError('Could not load clients'));
    }
  }, [isAdmin]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await createProject(form);
      setForm({ ...form, name: '', description: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create project');
    }
  }

  return (
    <Layout title="Projects">
      {error && <p className="error">{error}</p>}

      {isAdmin && (
        <div className="card">
          <h3>New project</h3>
          <form onSubmit={handleCreate}>
            <div className="row">
              <select
                className="input"
                required
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
              >
                <option value="">Choose a client</option>
                {clients.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.company} ({c.name})
                  </option>
                ))}
              </select>
              <input
                className="input"
                required
                placeholder="Project name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <textarea
              className="input"
              placeholder="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
            <div className="row">
              <select
                className="input"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatus })}
              >
                {Object.entries(STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <input
                className="input"
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              />
            </div>
            <button className="btn" type="submit">Create project</button>
          </form>
        </div>
      )}

      {loading ? (
        <p className="muted">Loading...</p>
      ) : projects.length === 0 ? (
        <p className="muted">No projects yet.</p>
      ) : (
        <div className="grid">
          {projects.map((p) => (
            <Link key={p._id} to={`/projects/${p._id}`} className="card project-card">
              <StatusBadge status={p.status} />
              <h3>{p.name}</h3>
              {isAdmin && p.client && <p className="muted">{p.client.company}</p>}
              <p className="muted">Started {new Date(p.startDate).toLocaleDateString()}</p>
              {p.progress && <ProgressBar {...p.progress} />}
            </Link>
          ))}
        </div>
      )}
    </Layout>
  );
}