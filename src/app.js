const express = require('express');
const cors = require('cors');
const config = require('./config/env');
const { authenticate } = require('./middleware/auth');
const authRouter = require('./routes/auth');
const membersRouter = require('./routes/members');
const projectsRouter = require('./routes/projects');
const leavesRouter = require('./routes/leaves');
const allocationsRouter = require('./routes/allocations');
const reportsRouter = require('./routes/reports');

function createApp() {
  const app = express();

  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json());

  app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/auth', authRouter);

  // All capacity planner resources require a valid JWT.
  app.use('/members', authenticate, membersRouter);
  app.use('/projects', authenticate, projectsRouter);
  app.use('/leaves', authenticate, leavesRouter);
  app.use('/allocations', authenticate, allocationsRouter);
  app.use('/reports', authenticate, reportsRouter);

  // 404 handler for unknown routes
  app.use((req, res) => {
    res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` });
  });

  // Centralized error handler
  app.use((err, req, res, next) => {
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    if (err && err.status && err.body) {
      return res.status(err.status).json(err.body);
    }
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}

module.exports = createApp;
