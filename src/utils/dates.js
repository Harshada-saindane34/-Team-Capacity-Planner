const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Validates that a string is a real calendar date in YYYY-MM-DD format.
 * Rejects impossible dates like '2026-02-30'.
 */
function isValidDateString(value) {
  if (typeof value !== 'string') return false;
  const match = DATE_REGEX.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Parses a valid YYYY-MM-DD string into a UTC midnight Date.
 */
function parseUTCDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/**
 * Formats a UTC Date back to YYYY-MM-DD.
 */
function formatUTCDate(date) {
  return date.toISOString().slice(0, 10);
}

/**
 * Returns 0 (Sun) .. 6 (Sat) in UTC.
 */
function getUTCDayOfWeek(dateStr) {
  return parseUTCDate(dateStr).getUTCDay();
}

function isMonday(dateStr) {
  return getUTCDayOfWeek(dateStr) === 1;
}

function isWeekend(dateStr) {
  const day = getUTCDayOfWeek(dateStr);
  return day === 0 || day === 6;
}

/**
 * Adds a number of calendar days to a YYYY-MM-DD string in UTC.
 */
function addDays(dateStr, days) {
  const dt = parseUTCDate(dateStr);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatUTCDate(dt);
}

/**
 * Returns all working days (Mon–Fri) from startDate to endDate, inclusive.
 */
function listWorkingDays(startDate, endDate) {
  const days = [];
  const current = parseUTCDate(startDate);
  const last = parseUTCDate(endDate);

  while (current.getTime() <= last.getTime()) {
    const dow = current.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      days.push(formatUTCDate(current));
    }
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return days;
}

/**
 * Rounds hours cleanly to 2 decimal places to avoid floating-point drift (e.g. 0.1 + 0.2).
 */
function roundHours(value) {
  return Math.round(Number(value) * 100) / 100;
}

module.exports = {
  isValidDateString,
  parseUTCDate,
  formatUTCDate,
  getUTCDayOfWeek,
  isMonday,
  isWeekend,
  addDays,
  listWorkingDays,
  roundHours,
};
