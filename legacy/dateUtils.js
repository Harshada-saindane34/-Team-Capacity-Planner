// legacy/dateUtils.js
// Dates are 'YYYY-MM-DD' strings. Ranges are inclusive on both ends.

function parseUTC(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

// Number of working days (Mon–Fri) from start to end, inclusive.
function countWorkingDays(start, end) {
  let count = 0;
  const d = parseUTC(start);
  const last = parseUTC(end);
  while (d.getTime() <= last.getTime()) {
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) count++;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return count;
}

// True if the two inclusive date ranges share at least one day.
function rangesOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart <= bEnd && bStart <= aEnd;
}

// Total hours booked on one date across a member's allocations.
function bookedHoursOn(allocations, date) {
  return allocations
    .filter(a => rangesOverlap(a.startDate, a.endDate, date, date))
    .reduce((sum, a) => sum + a.hoursPerDay, 0);
}

// True if adding newAlloc would push any day over capacity.
function hasConflict(allocations, newAlloc, capacity) {
  const d = parseUTC(newAlloc.startDate);
  const last = parseUTC(newAlloc.endDate);
  while (d.getTime() <= last.getTime()) {
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) {
      const iso = d.toISOString().slice(0, 10);
      if (bookedHoursOn(allocations, iso) + newAlloc.hoursPerDay > capacity) {
        return true;
      }
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return false;
}

module.exports = { countWorkingDays, rangesOverlap, bookedHoursOn, hasConflict };
