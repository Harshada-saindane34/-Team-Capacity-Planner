const express = require('express');
const { getWeeklyUtilizationReport } = require('../services/allocationService');
const { validateWeekStart } = require('../utils/validators');

const router = express.Router();

router.get('/utilization', async (req, res, next) => {
  try {
    const { weekStart } = req.query;
    const check = validateWeekStart(weekStart);
    if (check.error) {
      return res.status(400).json({ error: check.error });
    }

    const report = await getWeeklyUtilizationReport(check.weekStart);
    res.json(report);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
