import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { formatGridHeading, formatShortDay } from '../utils/dates';

function getSlotInfo(day) {
  if (day.onLeave) {
    return { cls: 'leave', top: 'On Leave', bottom: '0 / 0h' };
  }
  if (day.bookedHours > day.capacity) {
    return {
      cls: 'over',
      top: `${day.bookedHours} / ${day.capacity}h`,
      bottom: 'Overbooked',
      warn: true,
    };
  }
  if (day.bookedHours === 0) {
    return { cls: 'free', top: `0 / ${day.capacity}h`, bottom: 'Free' };
  }
  if (day.bookedHours === day.capacity) {
    return { cls: 'full', top: `${day.bookedHours} / ${day.capacity}h`, bottom: 'Full' };
  }
  return { cls: 'partial', top: `${day.bookedHours} / ${day.capacity}h`, bottom: 'Partial' };
}

export default function WeeklyGrid({
  weekStart,
  weekDays,
  members,
  availabilityByMember,
  loading,
  onGoToMembers,
}) {
  return (
    <div className="card">
      <h2 className="card-title">Weekly Grid ({formatGridHeading(weekStart)})</h2>

      {loading ? (
        <div className="empty-state">Loading schedule from MySQL...</div>
      ) : members.length === 0 ? (
        <div className="empty-state">
          <p>No team members in the database yet.</p>
          <button type="button" className="btn-outline" onClick={onGoToMembers}>
            Go to Members to add your first member
          </button>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="grid-table">
            <thead>
              <tr>
                <th className="left">Member &amp; Role</th>
                <th>Capacity</th>
                {weekDays.map((day) => (
                  <th key={day}>{formatShortDay(day)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {members.map((member) => {
                const days = availabilityByMember[member.id] || [];
                const dayMap = new Map(days.map((d) => [d.date, d]));

                return (
                  <tr key={member.id}>
                    <td className="left">
                      <div className="member-name">{member.name}</div>
                      <div className="member-role">{member.role}</div>
                    </td>
                    <td className="capacity-cell">{member.dailyCapacityHours}h/day</td>
                    {weekDays.map((dateStr) => {
                      const day = dayMap.get(dateStr) || {
                        date: dateStr,
                        capacity: member.dailyCapacityHours,
                        bookedHours: 0,
                        freeHours: member.dailyCapacityHours,
                        onLeave: false,
                      };
                      const slot = getSlotInfo(day);
                      return (
                        <td key={dateStr}>
                          <div className={`slot ${slot.cls}`}>
                            <div className="slot-hours">{slot.top}</div>
                            <div className="slot-state">
                              <span>{slot.bottom}</span>
                              {slot.warn && <AlertTriangle size={11} />}
                            </div>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="legend">
        <span className="legend-label">Legend:</span>
        <span className="pill free">Free (0h)</span>
        <span className="pill partial">Partially Booked</span>
        <span className="pill full">Fully Booked (100%)</span>
        <span className="pill over">Overbooked (&gt;100%)</span>
        <span className="pill leave">On Leave (0h)</span>
      </div>
    </div>
  );
}
