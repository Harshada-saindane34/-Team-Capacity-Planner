const { isValidDateString, isMonday } = require('./dates');

function parsePositiveInt(value, fieldName) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    return { error: `${fieldName} must be a positive integer.` };
  }
  return { value: num };
}

function validateHours(value, fieldName) {
  if (value === undefined || value === null || value === '') {
    return { error: `${fieldName} is required.` };
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0 || num > 24) {
    return { error: `${fieldName} must be greater than 0 and at most 24.` };
  }
  return { value: Math.round(num * 100) / 100 };
}

function validateDateRange(startDate, endDate) {
  if (!isValidDateString(startDate)) {
    return { error: 'startDate must be a valid date in YYYY-MM-DD format.' };
  }
  if (!isValidDateString(endDate)) {
    return { error: 'endDate must be a valid date in YYYY-MM-DD format.' };
  }
  if (endDate < startDate) {
    return { error: 'endDate cannot be before startDate.' };
  }
  return { startDate, endDate };
}

function validateWeekStart(weekStart) {
  if (!isValidDateString(weekStart)) {
    return { error: 'weekStart must be a valid date in YYYY-MM-DD format.' };
  }
  if (!isMonday(weekStart)) {
    return { error: 'weekStart must be a Monday (YYYY-MM-DD).' };
  }
  return { weekStart };
}

module.exports = {
  parsePositiveInt,
  validateHours,
  validateDateRange,
  validateWeekStart,
};
