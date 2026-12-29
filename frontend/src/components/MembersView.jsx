import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../api';

export default function MembersView({
  members,
  leaves,
  allocations,
  projects,
  isAdmin,
  canManageAllocations,
  userRole,
  onDataChanged,
}) {
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [capacity, setCapacity] = useState('8');
  const [memberError, setMemberError] = useState('');
  const [memberSuccess, setMemberSuccess] = useState('');
  const [memberBusy, setMemberBusy] = useState(false);

  const [leaveMemberId, setLeaveMemberId] = useState('');
  const [leaveStart, setLeaveStart] = useState('');
  const [leaveEnd, setLeaveEnd] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveError, setLeaveError] = useState('');
  const [leaveSuccess, setLeaveSuccess] = useState('');
  const [leaveBusy, setLeaveBusy] = useState(false);

  const memberMap = new Map(members.map((m) => [m.id, m.name]));
  const projectMap = new Map(projects.map((p) => [p.id, p.name]));

  async function handleAddMember(e) {
    e.preventDefault();
    setMemberError('');
    setMemberSuccess('');
    setMemberBusy(true);
    try {
      await api.createMember({
        name: name.trim(),
        role: role.trim(),
        dailyCapacityHours: Number(capacity),
      });
      setName('');
      setRole('');
      setCapacity('8');
      setMemberSuccess('Member added to MySQL.');
      onDataChanged();
    } catch (err) {
      setMemberError(err.message);
    } finally {
      setMemberBusy(false);
    }
  }

  async function handleAddLeave(e) {
    e.preventDefault();
    setLeaveError('');
    setLeaveSuccess('');
    setLeaveBusy(true);
    try {
      const targetId = leaveMemberId || (members[0] && String(members[0].id));
      await api.createLeave({
        memberId: Number(targetId),
        startDate: leaveStart,
        endDate: leaveEnd,
        reason: leaveReason.trim(),
      });
      setLeaveStart('');
      setLeaveEnd('');
      setLeaveReason('');
      setLeaveSuccess('Leave recorded.');
      onDataChanged();
    } catch (err) {
      setLeaveError(err.message);
    } finally {
      setLeaveBusy(false);
    }
  }

  async function handleDeleteAllocation(id) {
    try {
      await api.deleteAllocation(id);
      onDataChanged();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div>
      <div className="two-col-stack">
        <div className="card">
          <h2 className="card-title">Team Members ({members.length})</h2>
          {members.length === 0 ? (
            <div className="empty-state">No members yet. Use the form on the right to add your team.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Name</th>
                    <th>Role</th>
                    <th>Daily Capacity</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.id}>
                      <td>#{m.id}</td>
                      <td><strong>{m.name}</strong></td>
                      <td>{m.role}</td>
                      <td>{m.dailyCapacityHours}h/day</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <h2 className="card-title">Add Member</h2>
          {!isAdmin && (
            <div className="banner info" style={{ marginBottom: 12 }}>
              <span>
                Only <strong>Admin</strong> can add members (your role: <strong>{userRole}</strong>).
              </span>
            </div>
          )}
          <form className="form-stack" onSubmit={handleAddMember}>
            <div className="field">
              <label htmlFor="m-name">Name</label>
              <input
                id="m-name"
                type="text"
                placeholder="e.g. Alice Vance"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={!isAdmin}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="m-role">Role</label>
              <input
                id="m-role"
                type="text"
                placeholder="e.g. Backend Engineer"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                disabled={!isAdmin}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="m-cap">Daily Capacity (hours)</label>
              <input
                id="m-cap"
                type="number"
                min="0.5"
                max="24"
                step="0.5"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                disabled={!isAdmin}
                required
              />
            </div>
            <button type="submit" className="btn-primary" disabled={!isAdmin || memberBusy}>
              <Plus size={16} />
              <span>{memberBusy ? 'Saving...' : 'Add Member'}</span>
            </button>
          </form>
          {memberError && <div className="banner error" style={{ marginTop: 12 }}>{memberError}</div>}
          {memberSuccess && <div className="success-box">{memberSuccess}</div>}
        </div>
      </div>

      <div className="two-col-stack section-gap">
        <div className="card">
          <h2 className="card-title">Leave Records ({leaves.length})</h2>
          {leaves.length === 0 ? (
            <div className="empty-state">No leave entries yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Start</th>
                    <th>End</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {leaves.map((l) => (
                    <tr key={l.id}>
                      <td><strong>{memberMap.get(l.memberId) || `#${l.memberId}`}</strong></td>
                      <td>{l.startDate}</td>
                      <td>{l.endDate}</td>
                      <td>{l.reason || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <h2 className="card-title">Add Leave</h2>
          {!canManageAllocations && (
            <div className="banner info" style={{ marginBottom: 12 }}>
              <span>Only <strong>Admin</strong> or <strong>Manager</strong> can add leave.</span>
            </div>
          )}
          <form className="form-stack" onSubmit={handleAddLeave}>
            <div className="field">
              <label htmlFor="l-member">Member</label>
              <select
                id="l-member"
                value={leaveMemberId || (members[0] && String(members[0].id)) || ''}
                onChange={(e) => setLeaveMemberId(e.target.value)}
                disabled={!canManageAllocations || members.length === 0}
                required
              >
                {members.length === 0 && <option value="">No members yet</option>}
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="l-start">Start Date</label>
                <input
                  id="l-start"
                  type="date"
                  value={leaveStart}
                  onChange={(e) => setLeaveStart(e.target.value)}
                  disabled={!canManageAllocations}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="l-end">End Date</label>
                <input
                  id="l-end"
                  type="date"
                  value={leaveEnd}
                  onChange={(e) => setLeaveEnd(e.target.value)}
                  disabled={!canManageAllocations}
                  required
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="l-reason">Reason</label>
              <input
                id="l-reason"
                type="text"
                placeholder="e.g. Annual leave"
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                disabled={!canManageAllocations}
              />
            </div>
            <button
              type="submit"
              className="btn-primary"
              disabled={!canManageAllocations || members.length === 0 || leaveBusy}
            >
              <Plus size={16} />
              <span>{leaveBusy ? 'Saving...' : 'Add Leave'}</span>
            </button>
          </form>
          {leaveError && <div className="banner error" style={{ marginTop: 12 }}>{leaveError}</div>}
          {leaveSuccess && <div className="success-box">{leaveSuccess}</div>}
        </div>
      </div>

      <div className="card section-gap">
        <h2 className="card-title">Active Allocations ({allocations.length})</h2>
        {allocations.length === 0 ? (
          <div className="empty-state">No allocations yet. Create one from the Weekly Grid tab.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Project</th>
                  <th>Dates</th>
                  <th>Hours / Day</th>
                  {canManageAllocations && <th style={{ width: 60 }}>Remove</th>}
                </tr>
              </thead>
              <tbody>
                {allocations.map((a) => (
                  <tr key={a.id}>
                    <td><strong>{memberMap.get(a.memberId) || `#${a.memberId}`}</strong></td>
                    <td>{projectMap.get(a.projectId) || `#${a.projectId}`}</td>
                    <td>{a.startDate} → {a.endDate}</td>
                    <td>{a.hoursPerDay}h</td>
                    {canManageAllocations && (
                      <td>
                        <button
                          type="button"
                          className="btn-danger-ghost"
                          title="Delete allocation"
                          onClick={() => handleDeleteAllocation(a.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
