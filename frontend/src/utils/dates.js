function parseUTC(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatISO(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(dateStr, days) {
  const dt = parseUTC(dateStr);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatISO(dt);
}

export function getMondayOfWeek(dateInput = new Date()) {
  const iso =
    typeof dateInput === 'string'
      ? dateInput
      : new Date(Date.UTC(dateInput.getFullYear(), dateInput.getMonth(), dateInput.getDate()))
          .toISOString()
          .slice(0, 10);
  const dt = parseUTC(iso);
  const dow = dt.getUTCDay(); // 0=Sun .. 6=Sat
  const diff = dow === 0 ? -6 : 1 - dow;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return formatISO(dt);
}

export function getWeekDays(weekStart) {
  return [0, 1, 2, 3, 4].map((offset) => addDays(weekStart, offset));
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatShortDay(dateStr) {
  const dt = parseUTC(dateStr);
  return `${SHORT_DAYS[dt.getUTCDay()]} ${SHORT_MONTHS[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
}

export function formatWeekRange(weekStart) {
  const start = parseUTC(weekStart);
  const end = parseUTC(addDays(weekStart, 4));
  const sameMonth = start.getUTCMonth() === end.getUTCMonth();
  const sText = `${SHORT_MONTHS[start.getUTCMonth()]} ${start.getUTCDate()}`;
  const eText = sameMonth
    ? `${end.getUTCDate()}, ${end.getUTCFullYear()}`
    : `${SHORT_MONTHS[end.getUTCMonth()]} ${end.getUTCDate()}, ${end.getUTCFullYear()}`;
  return `${sText} – ${eText}`;
}

export function formatGridHeading(weekStart) {
  const weekEnd = addDays(weekStart, 4);
  const end = parseUTC(weekEnd);
  return `${formatShortDay(weekStart)} – ${formatShortDay(weekEnd)}, ${end.getUTCFullYear()}`;
}
