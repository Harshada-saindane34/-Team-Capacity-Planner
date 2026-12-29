const dotenv = require('dotenv');

dotenv.config();

const isTest = process.env.NODE_ENV === 'test';

const config = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  jwtSecret:
    process.env.JWT_SECRET ||
    (isTest ? 'test-jwt-secret-key-do-not-use-in-prod' : 'dev-jwt-secret-change-in-env'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: isTest
      ? process.env.TEST_DB_NAME || 'team_capacity_planner_test'
      : process.env.DB_NAME || 'team_capacity_planner',
  },
};

module.exports = config;
