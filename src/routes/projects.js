const express = require('express');
const pool = require('../db/pool');
const { mapProject } = require('../services/allocationService');
const { authorize } = require('../middleware/auth');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT id, name, client FROM projects ORDER BY id ASC');
    res.json(rows.map(mapProject));
  } catch (err) {
    next(err);
  }
});

router.post('/', authorize('admin'), async (req, res, next) => {
  try {
    const { name, client } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'name is required.' });
    }
    if (!client || typeof client !== 'string' || !client.trim()) {
      return res.status(400).json({ error: 'client is required.' });
    }

    const [result] = await pool.query(
      'INSERT INTO projects (name, client) VALUES (?, ?)',
      [name.trim(), client.trim()]
    );

    res.status(201).json({
      id: result.insertId,
      name: name.trim(),
      client: client.trim(),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
