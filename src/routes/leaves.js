const express = require('express');
const pool = require('../db/pool');
const { mapLeave } = require('../services/allocationService');
const { authorize } = require('../middleware/auth');
const { parsePositiveInt, validateDateRange } = require('../utils/validators');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, member_id, start_date, end_date, reason FROM leaves ORDER BY start_date ASC, id ASC'
    );
    res.json(rows.map(mapLeave));
  } catch (err) {
    next(err);
  }
});

router.post('/', authorize('admin', 'manager'), async (req, res, next) => {
  try {
    const { memberId, startDate, endDate, reason = '' } = req.body || {};

    const memberCheck = parsePositiveInt(memberId, 'memberId');
    if (memberCheck.error) {
      return res.status(400).json({ error: memberCheck.error });
    }

    const rangeCheck = validateDateRange(startDate, endDate);
    if (rangeCheck.error) {
      return res.status(400).json({ error: rangeCheck.error });
    }

    if (typeof reason !== 'string') {
      return res.status(400).json({ error: 'reason must be a string.' });
    }

    const [memberRows] = await pool.query('SELECT id FROM members WHERE id = ?', [
      memberCheck.value,
    ]);
    if (memberRows.length === 0) {
      return res.status(400).json({ error: `Unknown memberId: ${memberCheck.value}.` });
    }

    const [result] = await pool.query(
      'INSERT INTO leaves (member_id, start_date, end_date, reason) VALUES (?, ?, ?, ?)',
      [memberCheck.value, startDate, endDate, reason.trim()]
    );

    res.status(201).json({
      id: result.insertId,
      memberId: memberCheck.value,
      startDate,
      endDate,
      reason: reason.trim(),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
