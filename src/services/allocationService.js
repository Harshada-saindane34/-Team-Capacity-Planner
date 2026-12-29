const pool = require('../db/pool');
const { rangesOverlap, bookedHoursOn } = require('../../legacy/dateUtils');
const { addDays, listWorkingDays, roundHours } = require('../utils/dates');

class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.body = { error: message, ...extra };
  }
}

function mapMember(row) {
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    dailyCapacityHours: roundHours(row.daily_capacity_hours),
  };
}

function mapProject(row) {
  return {
    id: row.id,
    name: row.name,
    client: row.client,
  };
}

function mapLeave(row) {
  return {
    id: row.id,
    memberId: row.member_id,
    startDate: row.start_date,
    endDate: row.end_date,
    reason: row.reason,
  };
}

function mapAllocation(row) {
  return {
    id: row.id,
    memberId: row.member_id,
    projectId: row.project_id,
    startDate: row.start_date,
    endDate: row.end_date,
    hoursPerDay: roundHours(row.hours_per_day),
  };
}

function isOnLeave(leaves, dateStr) {
  return leaves.some((l) => rangesOverlap(l.startDate, l.endDate, dateStr, dateStr));
}

/**
 * Computes every working day conflict for a candidate allocation.
 * Reuses the fixed Part B helpers (`rangesOverlap`, `bookedHoursOn`) and adds
 * leave-day capacity override (0) plus full per-day conflict reporting.
 */
function findConflicts({ workingDays, existingAllocations, leaves, dailyCapacity, requestedHours }) {
  const conflicts = [];

  for (const date of workingDays) {
    const capacity = isOnLeave(leaves, date) ? 0 : roundHours(dailyCapacity);
    const alreadyBooked = roundHours(bookedHoursOn(existingAllocations, date));
    const projected = roundHours(alreadyBooked + requestedHours);

    if (projected > capacity) {
      conflicts.push({
        date,
        capacity,
        alreadyBooked,
        requested: roundHours(requestedHours),
      });
    }
  }

  return conflicts;
}

/**
 * Locks member row(s) with SELECT ... FOR UPDATE in ascending ID order
 * so concurrent writes for the same member are serialized without deadlocks.
 */
async function lockMembers(conn, memberIds) {
  const uniqueSorted = [...new Set(memberIds)].sort((a, b) => a - b);
  const locked = new Map();

  for (const id of uniqueSorted) {
    const [rows] = await conn.query(
      'SELECT id, name, role, daily_capacity_hours FROM members WHERE id = ? FOR UPDATE',
      [id]
    );
    if (rows.length > 0) {
      locked.set(id, rows[0]);
    }
  }

  return locked;
}

async function fetchMemberOverlaps(conn, memberId, startDate, endDate, excludeAllocationId = null) {
  let allocSql = `
    SELECT id, member_id, project_id, start_date, end_date, hours_per_day
    FROM allocations
    WHERE member_id = ? AND start_date <= ? AND end_date >= ?
  `;
  const allocParams = [memberId, endDate, startDate];

  if (excludeAllocationId !== null) {
    allocSql += ' AND id <> ?';
    allocParams.push(excludeAllocationId);
  }

  const [allocRows] = await conn.query(allocSql, allocParams);
  const [leaveRows] = await conn.query(
    `SELECT id, member_id, start_date, end_date, reason
     FROM leaves
     WHERE member_id = ? AND start_date <= ? AND end_date >= ?`,
    [memberId, endDate, startDate]
  );

  return {
    existingAllocations: allocRows.map(mapAllocation),
    leaves: leaveRows.map(mapLeave),
  };
}

async function createAllocation({ memberId, projectId, startDate, endDate, hoursPerDay }) {
  const workingDays = listWorkingDays(startDate, endDate);
  if (workingDays.length === 0) {
    throw new HttpError(400, 'Allocation range must include at least one working day (Mon–Fri).');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const lockedMembers = await lockMembers(conn, [memberId]);
    const member = lockedMembers.get(memberId);
    if (!member) {
      throw new HttpError(400, `Unknown memberId: ${memberId}.`);
    }

    const [projectRows] = await conn.query('SELECT id FROM projects WHERE id = ?', [projectId]);
    if (projectRows.length === 0) {
      throw new HttpError(400, `Unknown projectId: ${projectId}.`);
    }

    const { existingAllocations, leaves } = await fetchMemberOverlaps(
      conn,
      memberId,
      startDate,
      endDate
    );

    const conflicts = findConflicts({
      workingDays,
      existingAllocations,
      leaves,
      dailyCapacity: member.daily_capacity_hours,
      requestedHours: hoursPerDay,
    });

    if (conflicts.length > 0) {
      throw new HttpError(
        409,
        `Allocation conflicts with existing bookings or leave on ${conflicts.length} working day(s).`,
        { conflicts }
      );
    }

    const [result] = await conn.query(
      `INSERT INTO allocations (member_id, project_id, start_date, end_date, hours_per_day)
       VALUES (?, ?, ?, ?, ?)`,
      [memberId, projectId, startDate, endDate, hoursPerDay]
    );

    await conn.commit();

    return {
      id: result.insertId,
      memberId,
      projectId,
      startDate,
      endDate,
      hoursPerDay: roundHours(hoursPerDay),
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function updateAllocation(allocationId, payload) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query(
      `SELECT id, member_id, project_id, start_date, end_date, hours_per_day
       FROM allocations WHERE id = ?`,
      [allocationId]
    );
    if (existingRows.length === 0) {
      throw new HttpError(404, `Allocation ${allocationId} not found.`);
    }

    const current = mapAllocation(existingRows[0]);
    const nextMemberId = payload.memberId ?? current.memberId;
    const nextProjectId = payload.projectId ?? current.projectId;
    const nextStartDate = payload.startDate ?? current.startDate;
    const nextEndDate = payload.endDate ?? current.endDate;
    const nextHoursPerDay = payload.hoursPerDay ?? current.hoursPerDay;

    if (nextEndDate < nextStartDate) {
      throw new HttpError(400, 'endDate cannot be before startDate.');
    }

    const workingDays = listWorkingDays(nextStartDate, nextEndDate);
    if (workingDays.length === 0) {
      throw new HttpError(400, 'Allocation range must include at least one working day (Mon–Fri).');
    }

    // Lock both old and new member rows (in sorted order) if member changed.
    const lockedMembers = await lockMembers(conn, [current.memberId, nextMemberId]);
    const targetMember = lockedMembers.get(nextMemberId);
    if (!targetMember) {
      throw new HttpError(400, `Unknown memberId: ${nextMemberId}.`);
    }

    const [projectRows] = await conn.query('SELECT id FROM projects WHERE id = ?', [nextProjectId]);
    if (projectRows.length === 0) {
      throw new HttpError(400, `Unknown projectId: ${nextProjectId}.`);
    }

    // Exclude the allocation being updated so it does not double-count itself.
    const { existingAllocations, leaves } = await fetchMemberOverlaps(
      conn,
      nextMemberId,
      nextStartDate,
      nextEndDate,
      allocationId
    );

    const conflicts = findConflicts({
      workingDays,
      existingAllocations,
      leaves,
      dailyCapacity: targetMember.daily_capacity_hours,
      requestedHours: nextHoursPerDay,
    });

    if (conflicts.length > 0) {
      throw new HttpError(
        409,
        `Allocation update conflicts with existing bookings or leave on ${conflicts.length} working day(s).`,
        { conflicts }
      );
    }

    await conn.query(
      `UPDATE allocations
       SET member_id = ?, project_id = ?, start_date = ?, end_date = ?, hours_per_day = ?
       WHERE id = ?`,
      [nextMemberId, nextProjectId, nextStartDate, nextEndDate, nextHoursPerDay, allocationId]
    );

    await conn.commit();

    return {
      id: allocationId,
      memberId: nextMemberId,
      projectId: nextProjectId,
      startDate: nextStartDate,
      endDate: nextEndDate,
      hoursPerDay: roundHours(nextHoursPerDay),
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function deleteAllocation(allocationId) {
  const [result] = await pool.query('DELETE FROM allocations WHERE id = ?', [allocationId]);
  if (result.affectedRows === 0) {
    throw new HttpError(404, `Allocation ${allocationId} not found.`);
  }
}

async function getMemberAvailability(memberId, fromDate, toDate) {
  const [memberRows] = await pool.query(
    'SELECT id, name, role, daily_capacity_hours FROM members WHERE id = ?',
    [memberId]
  );
  if (memberRows.length === 0) {
    throw new HttpError(404, `Member ${memberId} not found.`);
  }

  const member = mapMember(memberRows[0]);
  const workingDays = listWorkingDays(fromDate, toDate);
  const { existingAllocations, leaves } = await fetchMemberOverlaps(pool, memberId, fromDate, toDate);

  const days = workingDays.map((date) => {
    const onLeave = isOnLeave(leaves, date);
    const capacity = onLeave ? 0 : member.dailyCapacityHours;
    const bookedHours = roundHours(bookedHoursOn(existingAllocations, date));
    const freeHours = roundHours(Math.max(0, capacity - bookedHours));
    return {
      date,
      capacity,
      bookedHours,
      freeHours,
      onLeave,
    };
  });

  return {
    memberId: member.id,
    memberName: member.name,
    from: fromDate,
    to: toDate,
    days,
  };
}

function getUtilizationStatus(availableHours, bookedHours) {
  if (availableHours === 0) {
    return bookedHours > 0 ? 'over' : 'on_leave';
  }
  const pct = (bookedHours / availableHours) * 100;
  if (pct > 100) return 'over';
  if (pct >= 70) return 'healthy';
  return 'under';
}

async function getWeeklyUtilizationReport(weekStart) {
  const weekEnd = addDays(weekStart, 4); // Mon + 4 days = Fri
  const workingDays = listWorkingDays(weekStart, weekEnd);

  const [memberRows] = await pool.query(
    'SELECT id, name, role, daily_capacity_hours FROM members ORDER BY id ASC'
  );
  const [allocRows] = await pool.query(
    `SELECT id, member_id, project_id, start_date, end_date, hours_per_day
     FROM allocations
     WHERE start_date <= ? AND end_date >= ?`,
    [weekEnd, weekStart]
  );
  const [leaveRows] = await pool.query(
    `SELECT id, member_id, start_date, end_date, reason
     FROM leaves
     WHERE start_date <= ? AND end_date >= ?`,
    [weekEnd, weekStart]
  );

  const allocsByMember = new Map();
  for (const row of allocRows) {
    const a = mapAllocation(row);
    if (!allocsByMember.has(a.memberId)) allocsByMember.set(a.memberId, []);
    allocsByMember.get(a.memberId).push(a);
  }

  const leavesByMember = new Map();
  for (const row of leaveRows) {
    const l = mapLeave(row);
    if (!leavesByMember.has(l.memberId)) leavesByMember.set(l.memberId, []);
    leavesByMember.get(l.memberId).push(l);
  }

  const members = memberRows.map((row) => {
    const member = mapMember(row);
    const memberAllocs = allocsByMember.get(member.id) || [];
    const memberLeaves = leavesByMember.get(member.id) || [];

    let availableHours = 0;
    let bookedHours = 0;

    for (const day of workingDays) {
      if (!isOnLeave(memberLeaves, day)) {
        availableHours += member.dailyCapacityHours;
      }
      bookedHours += bookedHoursOn(memberAllocs, day);
    }

    availableHours = roundHours(availableHours);
    bookedHours = roundHours(bookedHours);

    const utilizationPercent =
      availableHours === 0 ? null : roundHours((bookedHours / availableHours) * 100);
    const status = getUtilizationStatus(availableHours, bookedHours);

    return {
      memberId: member.id,
      name: member.name,
      role: member.role,
      availableHours,
      bookedHours,
      utilizationPercent,
      status,
    };
  });

  return {
    weekStart,
    weekEnd,
    members,
  };
}

module.exports = {
  HttpError,
  mapMember,
  mapProject,
  mapLeave,
  mapAllocation,
  createAllocation,
  updateAllocation,
  deleteAllocation,
  getMemberAvailability,
  getWeeklyUtilizationReport,
};
