const {
  countWorkingDays,
  rangesOverlap,
  bookedHoursOn,
  hasConflict,
} = require('../legacy/dateUtils');

describe('legacy/dateUtils', () => {
  describe('countWorkingDays', () => {
    test('includes the end date (inclusive range Mon-Fri = 5 days)', () => {
      // 2026-12-07 is Monday, 2026-12-11 is Friday
      expect(countWorkingDays('2026-12-07', '2026-12-11')).toBe(5);
    });

    test('single weekday returns 1', () => {
      // 2026-12-07 is Monday
      expect(countWorkingDays('2026-12-07', '2026-12-07')).toBe(1);
    });

    test('excludes Saturdays as well as Sundays', () => {
      // 2026-12-07 (Mon) to 2026-12-13 (Sun) has 5 working days
      expect(countWorkingDays('2026-12-07', '2026-12-13')).toBe(5);
      // 2026-12-12 (Sat) to 2026-12-13 (Sun) has 0 working days
      expect(countWorkingDays('2026-12-12', '2026-12-13')).toBe(0);
    });

    test('counts working days across a weekend accurately', () => {
      // 2026-12-11 (Fri) to 2026-12-14 (Mon) = 2 working days
      expect(countWorkingDays('2026-12-11', '2026-12-14')).toBe(2);
    });
  });

  describe('rangesOverlap', () => {
    test('returns true when ranges touch on a single boundary day', () => {
      expect(rangesOverlap('2026-12-07', '2026-12-09', '2026-12-09', '2026-12-11')).toBe(true);
      expect(rangesOverlap('2026-12-09', '2026-12-11', '2026-12-07', '2026-12-09')).toBe(true);
    });

    test('returns true for identical single-day ranges', () => {
      expect(rangesOverlap('2026-12-07', '2026-12-07', '2026-12-07', '2026-12-07')).toBe(true);
    });

    test('returns false for disjoint ranges', () => {
      expect(rangesOverlap('2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10')).toBe(false);
    });
  });

  describe('bookedHoursOn', () => {
    test('returns 0 when no allocations match the date', () => {
      expect(bookedHoursOn([], '2026-12-07')).toBe(0);
      expect(
        bookedHoursOn(
          [{ startDate: '2026-12-08', endDate: '2026-12-09', hoursPerDay: 4 }],
          '2026-12-07'
        )
      ).toBe(0);
    });

    test('returns numeric hours for a single matching allocation', () => {
      const allocations = [
        { startDate: '2026-12-07', endDate: '2026-12-09', hoursPerDay: 6 },
      ];
      expect(bookedHoursOn(allocations, '2026-12-08')).toBe(6);
    });

    test('sums numeric hours across multiple matching allocations', () => {
      const allocations = [
        { startDate: '2026-12-07', endDate: '2026-12-10', hoursPerDay: 4 },
        { startDate: '2026-12-08', endDate: '2026-12-11', hoursPerDay: 3 },
      ];
      expect(bookedHoursOn(allocations, '2026-12-08')).toBe(7);
      // Boundary day check
      expect(bookedHoursOn(allocations, '2026-12-07')).toBe(4);
      expect(bookedHoursOn(allocations, '2026-12-11')).toBe(3);
    });
  });

  describe('hasConflict', () => {
    test('returns false when existing plus new equals capacity exactly', () => {
      const allocations = [
        { startDate: '2026-12-07', endDate: '2026-12-09', hoursPerDay: 4 },
      ];
      const newAlloc = { startDate: '2026-12-09', endDate: '2026-12-11', hoursPerDay: 4 };
      expect(hasConflict(allocations, newAlloc, 8)).toBe(false);
    });

    test('returns true when touching boundary day exceeds capacity', () => {
      const allocations = [
        { startDate: '2026-12-07', endDate: '2026-12-09', hoursPerDay: 6 },
      ];
      const newAlloc = { startDate: '2026-12-09', endDate: '2026-12-11', hoursPerDay: 4 };
      expect(hasConflict(allocations, newAlloc, 8)).toBe(true);
    });

    test('ignores weekends when checking conflicts', () => {
      const allocations = [
        { startDate: '2026-12-12', endDate: '2026-12-13', hoursPerDay: 8 }, // Sat-Sun
      ];
      const newAlloc = { startDate: '2026-12-11', endDate: '2026-12-14', hoursPerDay: 8 }; // Fri-Mon
      expect(hasConflict(allocations, newAlloc, 8)).toBe(false);
    });
  });
});
