const config = require('./config/env');
const createApp = require('./app');

const app = createApp();

app.listen(config.port, () => {
  console.log(`Team Capacity Planner API listening on http://localhost:${config.port}`);
});
