import React from 'react';
import { formatGridHeading } from '../utils/dates';

export default function ReportsView({ report, weekStart, loading }) {
  return (
    <div className="card">
      <h2 className="card-title">Utilization Report ({formatGridHeading(weekStart)})</h2>
      <p className="card-subtitle">
        Mon–Fri working hours. Status: over (&gt;100%), healthy (70%–100%), under (&lt;70%), or on_leave (0 available hours).
      </p>

      {loading ? (
        <div className="empty-state">Loading utilization report...</div>
      ) : !report || report.members.length === 0 ? (
        <div className="empty-state">No members to report on yet.</div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
                <th>Available Hours</th>
                <th>Booked Hours</th>
                <th>Utilization %</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {report.members.map((m) => (
                <tr key={m.memberId}>
                  <td>
                    <strong>{m.name}</strong>
                  </td>
                  <td>{m.role}</td>
                  <td>{m.availableHours}h</td>
                  <td>{m.bookedHours}h</td>
                  <td>{m.utilizationPercent === null ? '— (On Leave)' : `${m.utilizationPercent}%`}</td>
                  <td>
                    <span className={`pill ${m.status === 'on_leave' ? 'leave' : m.status}`}>
                      {m.status === 'on_leave' ? 'On Leave' : m.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
