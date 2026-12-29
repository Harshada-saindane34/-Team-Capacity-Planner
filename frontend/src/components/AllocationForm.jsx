import React, { useEffect, useState } from 'react';
import { Plus, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { api } from '../api';

export default function AllocationForm({
  members,
  projects,
  weekStart,
  weekEnd,
  canEdit,
  userRole,
  onCreated,
}) {
  const [memberId, setMemberId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [startDate, setStartDate] = useState(weekStart);
  const [endDate, setEndDate] = useState(weekEnd);
  const [hoursPerDay, setHoursPerDay] = useState('4');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [conflicts, setConflicts] = useState([]);
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    setStartDate(weekStart);
    setEndDate(weekEnd);
  }, [weekStart, weekEnd]);

  useEffect(() => {
    if (!memberId && members.length > 0) setMemberId(String(members[0].id));
  }, [members, memberId]);

  useEffect(() => {
    if (!projectId && projects.length > 0) setProjectId(String(projects[0].id));
  }, [projects, projectId]);

  const selectedMember = members.find((m) => String(m.id) === String(memberId));

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');
    setConflicts([]);
    setSuccessMsg('');
    setSubmitting(true);

    try {
      await api.createAllocation({
        memberId: Number(memberId),
        projectId: Number(projectId),
        startDate,
        endDate,
        hoursPerDay: Number(hoursPerDay),
      });
      setSuccessMsg('Allocation added and weekly grid updated.');
      onCreated();
    } catch (err) {
      setErrorMsg(err.message);
      if (err.status === 409 && err.data && Array.isArray(err.data.conflicts)) {
        setConflicts(err.data.conflicts);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const missingData = members.length === 0 || projects.length === 0;

  return (
    <div className="card">
      <h2 className="card-title">Create Allocation</h2>

      {!canEdit && (
        <div className="banner info" style={{ marginBottom: 12 }}>
          <span>
            Signed in as <strong>{userRole}</strong> (read-only). Only Admin or Manager can create allocations.
          </span>
        </div>
      )}

      {missingData && canEdit && (
        <div className="banner info" style={{ marginBottom: 12 }}>
          <span>Add at least one member and one project first to create allocations.</span>
        </div>
      )}

      <form className="form-stack" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="alloc-member">Member</label>
          <select
            id="alloc-member"
            value={memberId}
            onChange={(e) => setMemberId(e.target.value)}
            disabled={!canEdit || members.length === 0}
            required
          >
            {members.length === 0 && <option value="">No members yet</option>}
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.role})
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="alloc-project">Project</label>
          <select
            id="alloc-project"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            disabled={!canEdit || projects.length === 0}
            required
          >
            {projects.length === 0 && <option value="">No projects yet</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.client})
              </option>
            ))}
          </select>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="alloc-start">Start Date</label>
            <input
              id="alloc-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              disabled={!canEdit}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="alloc-end">End Date</label>
            <input
              id="alloc-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              disabled={!canEdit}
              required
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="alloc-hours">Hours per Day</label>
          <input
            id="alloc-hours"
            type="number"
            min="0.5"
            max="24"
            step="0.5"
            value={hoursPerDay}
            onChange={(e) => setHoursPerDay(e.target.value)}
            disabled={!canEdit}
            required
          />
        </div>

        <button
          type="submit"
          className="btn-primary"
          disabled={!canEdit || missingData || submitting}
        >
          <Plus size={16} />
          <span>{submitting ? 'Adding...' : 'Add Allocation'}</span>
        </button>
      </form>

      {successMsg && (
        <div className="success-box" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <CheckCircle2 size={15} />
          <span>{successMsg}</span>
        </div>
      )}

      {conflicts.length > 0 && (
        <div className="conflict-box">
          <h3 className="conflict-title">
            <AlertTriangle size={15} />
            <span>Capacity Over-booking Conflict (HTTP 409)</span>
          </h3>
          <p className="conflict-desc">
            Cannot allocate: <strong>{selectedMember ? selectedMember.name : 'Member'}</strong> would
            exceed capacity on these dates:
          </p>
          <table className="conflict-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Capacity</th>
                <th>Booked</th>
                <th>Requested</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {conflicts.map((c) => {
                const total = Math.round((c.alreadyBooked + c.requested) * 100) / 100;
                const overBy = Math.round((total - c.capacity) * 100) / 100;
                return (
                  <tr key={c.date}>
                    <td>{c.date}</td>
                    <td>{c.capacity}h</td>
                    <td>{c.alreadyBooked}h</td>
                    <td>{c.requested}h</td>
                    <td>
                      <strong>{total}h</strong> (+{overBy}h over)
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="conflict-foot">Requested hours must be reduced or shifted.</p>
        </div>
      )}

      {errorMsg && conflicts.length === 0 && (
        <div className="conflict-box">
          <h3 className="conflict-title">
            <AlertTriangle size={15} />
            <span>Could not create allocation</span>
          </h3>
          <p className="conflict-desc" style={{ marginBottom: 0 }}>
            {errorMsg}
          </p>
        </div>
      )}
    </div>
  );
}
