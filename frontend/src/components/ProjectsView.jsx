import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../api';

export default function ProjectsView({ projects, isAdmin, userRole, onDataChanged }) {
  const [name, setName] = useState('');
  const [client, setClient] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      await api.createProject({ name: name.trim(), client: client.trim() });
      setName('');
      setClient('');
      setSuccess('Project added to MySQL.');
      onDataChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="two-col-stack">
      <div className="card">
        <h2 className="card-title">Projects ({projects.length})</h2>
        {projects.length === 0 ? (
          <div className="empty-state">No projects yet. Add one using the form on the right.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Project Name</th>
                  <th>Client</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((p) => (
                  <tr key={p.id}>
                    <td>#{p.id}</td>
                    <td><strong>{p.name}</strong></td>
                    <td>{p.client}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h2 className="card-title">Add Project</h2>
        {!isAdmin && (
          <div className="banner info" style={{ marginBottom: 12 }}>
            <span>
              Only <strong>Admin</strong> can add projects (your role: <strong>{userRole}</strong>).
            </span>
          </div>
        )}
        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="p-name">Project Name</label>
            <input
              id="p-name"
              type="text"
              placeholder="e.g. Acme Redesign"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={!isAdmin}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="p-client">Client</label>
            <input
              id="p-client"
              type="text"
              placeholder="e.g. Acme Corp"
              value={client}
              onChange={(e) => setClient(e.target.value)}
              disabled={!isAdmin}
              required
            />
          </div>
          <button type="submit" className="btn-primary" disabled={!isAdmin || busy}>
            <Plus size={16} />
            <span>{busy ? 'Saving...' : 'Add Project'}</span>
          </button>
        </form>
        {error && <div className="banner error" style={{ marginTop: 12 }}>{error}</div>}
        {success && <div className="success-box">{success}</div>}
      </div>
    </div>
  );
}
