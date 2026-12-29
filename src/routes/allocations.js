const express = require('express');
const pool = require('../db/pool');
const {
  mapAllocation,
  createAllocation,
  updateAllocation,
  deleteAllocation,
} = require('../services/allocationService');
const {
  parsePositiveInt,
  validateHours,
  validateDateRange,
} = require('../utils/validators');
const { isValidDateString } = require('../utils/dates');
const { authorize } = require('../middleware/auth');

const router = express.Router();

// Helpful listing endpoint for the future React frontend and debugging.
router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, member_id, project_id, start_date, end_date, hours_per_day
       FROM allocations
       ORDER BY start_date ASC, id ASC`
    );
    res.json(rows.map(mapAllocation));
  } catch (err) {
    next(err);
  }
});

router.post('/', authorize('admin', 'manager'), async (req, res, next) => {
  try {
    const { memberId, projectId, startDate, endDate, hoursPerDay } = req.body || {};

    const memberCheck = parsePositiveInt(memberId, 'memberId');
    if (memberCheck.error) return res.status(400).json({ error: memberCheck.error });

    const projectCheck = parsePositiveInt(projectId, 'projectId');
    if (projectCheck.error) return res.status(400).json({ error: projectCheck.error });

    const rangeCheck = validateDateRange(startDate, endDate);
    if (rangeCheck.error) return res.status(400).json({ error: rangeCheck.error });

    const hoursCheck = validateHours(hoursPerDay, 'hoursPerDay');
    if (hoursCheck.error) return res.status(400).json({ error: hoursCheck.error });

    const created = await createAllocation({
      memberId: memberCheck.value,
      projectId: projectCheck.value,
      startDate,
      endDate,
      hoursPerDay: hoursCheck.value,
    });

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', authorize('admin', 'manager'), async (req, res, next) => {
  try {
    const idCheck = parsePositiveInt(req.params.id, 'allocationId');
    if (idCheck.error) return res.status(400).json({ error: idCheck.error });

    const { memberId, projectId, startDate, endDate, hoursPerDay } = req.body || {};
    const payload = {};

    if (memberId !== undefined) {
      const check = parsePositiveInt(memberId, 'memberId');
      if (check.error) return res.status(400).json({ error: check.error });
      payload.memberId = check.value;
    }

    if (projectId !== undefined) {
      const check = parsePositiveInt(projectId, 'projectId');
      if (check.error) return res.status(400).json({ error: check.error });
      payload.projectId = check.value;
    }

    if (startDate !== undefined) {
      if (!isValidDateString(startDate)) {
        return res.status(400).json({ error: 'startDate must be a valid date in YYYY-MM-DD format.' });
      }
      payload.startDate = startDate;
    }

    if (endDate !== undefined) {
      if (!isValidDateString(endDate)) {
        return res.status(400).json({ error: 'endDate must be a valid date in YYYY-MM-DD format.' });
      }
      payload.endDate = endDate;
    }

    if (hoursPerDay !== undefined) {
      const check = validateHours(hoursPerDay, 'hoursPerDay');
      if (check.error) return res.status(400).json({ error: check.error });
      payload.hoursPerDay = check.value;
    }

    const updated = await updateAllocation(idCheck.value, payload);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', authorize('admin', 'manager'), async (req, res, next) => {
  try {
    const idCheck = parsePositiveInt(req.params.id, 'allocationId');
    if (idCheck.error) return res.status(400).json({ error: idCheck.error });

    await deleteAllocation(idCheck.value);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
