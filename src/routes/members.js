const express = require('express');
const pool = require('../db/pool');
const {
  mapMember,
  getMemberAvailability,
} = require('../services/allocationService');
const { authorize } = require('../middleware/auth');
const {
  parsePositiveInt,
  validateHours,
  validateDateRange,
} = require('../utils/validators');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, name, role, daily_capacity_hours FROM members ORDER BY id ASC'
    );
    res.json(rows.map(mapMember));
  } catch (err) {
    next(err);
  }
});

router.post('/', authorize('admin'), async (req, res, next) => {
  try {
    const { name, role, dailyCapacityHours } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'name is required.' });
    }
    if (!role || typeof role !== 'string' || !role.trim()) {
      return res.status(400).json({ error: 'role is required.' });
    }

    const hoursCheck = validateHours(dailyCapacityHours, 'dailyCapacityHours');
    if (hoursCheck.error) {
      return res.status(400).json({ error: hoursCheck.error });
    }

    const [result] = await pool.query(
      'INSERT INTO members (name, role, daily_capacity_hours) VALUES (?, ?, ?)',
      [name.trim(), role.trim(), hoursCheck.value]
    );

    res.status(201).json({
      id: result.insertId,
      name: name.trim(),
      role: role.trim(),
      dailyCapacityHours: hoursCheck.value,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/availability', async (req, res, next) => {
  try {
    const idCheck = parsePositiveInt(req.params.id, 'memberId');
    if (idCheck.error) {
      return res.status(400).json({ error: idCheck.error });
    }

    const { from, to } = req.query;
    const rangeCheck = validateDateRange(from, to);
    if (rangeCheck.error) {
      return res.status(400).json({ error: rangeCheck.error });
    }

    const availability = await getMemberAvailability(idCheck.value, from, to);
    res.json(availability);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
