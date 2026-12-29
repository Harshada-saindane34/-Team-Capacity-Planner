const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../config/env');

async function migrate(targetDatabase = config.db.database) {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  // Create database if it does not exist yet (works on an empty MySQL server).
  const adminConn = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    multipleStatements: true,
  });

  try {
    await adminConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${targetDatabase}\` DEFAULT CHARACTER SET utf8mb4`
    );
    await adminConn.changeUser({ database: targetDatabase });
    await adminConn.query(schemaSql);
  } finally {
    await adminConn.end();
  }
}

if (require.main === module) {
  migrate()
    .then(() => {
      console.log(`Migration complete for database "${config.db.database}".`);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err.message);
      process.exit(1);
    });
}

module.exports = { migrate };
