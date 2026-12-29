const mysql = require('mysql2/promise');
const config = require('../config/env');

const pool = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  // Return MySQL DATE columns directly as 'YYYY-MM-DD' strings
  // to prevent JS Date timezone conversion issues.
  dateStrings: true,
  multipleStatements: true,
});

module.exports = pool;
