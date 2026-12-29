process.env.NODE_ENV = 'test';

const request = require('supertest');
const createApp = require('../src/app');
const pool = require('../src/db/pool');
const { migrate } = require('../src/db/migrate');
const config = require('../src/config/env');

const app = createApp();

let memberId;
let leaveMemberId;
let partTimeMemberId;
let projectId;
let project2Id;
let adminToken;
let managerToken;
let viewerToken;

async function registerAndGetToken(name, email, role) {
  const res = await request(app).post('/auth/register').send({
    name,
    email,
    password: 'password123',
    role,
  });
  expect(res.status).toBe(201);
  return res.body.token;
}

const asAuth = (req, token) => req.set('Authorization', `Bearer ${token}`);

beforeAll(async () => {
  await migrate(config.db.database);
});

beforeEach(async () => {
  await pool.query('DELETE FROM allocations');
  await pool.query('DELETE FROM leaves');
  await pool.query('DELETE FROM projects');
  await pool.query('DELETE FROM members');
  await pool.query('DELETE FROM users');

  adminToken = await registerAndGetToken('Admin User', 'admin@example.com', 'admin');
  managerToken = await registerAndGetToken('Manager User', 'manager@example.com', 'manager');
  viewerToken = await registerAndGetToken('Viewer User', 'viewer@example.com', 'viewer');

  const [m1] = await pool.query(
    'INSERT INTO members (name, role, daily_capacity_hours) VALUES (?, ?, ?)',
    ['Alice', 'Engineer', 8]
  );
  memberId = m1.insertId;

  const [m2] = await pool.query(
    'INSERT INTO members (name, role, daily_capacity_hours) VALUES (?, ?, ?)',
    ['Bob', 'Designer', 8]
  );
  leaveMemberId = m2.insertId;

  const [m3] = await pool.query(
    'INSERT INTO members (name, role, daily_capacity_hours) VALUES (?, ?, ?)',
    ['Carol', 'QA', 4]
  );
  partTimeMemberId = m3.insertId;

  const [p1] = await pool.query(
    'INSERT INTO projects (name, client) VALUES (?, ?)',
    ['Atlas', 'Acme']
  );
  projectId = p1.insertId;

  const [p2] = await pool.query(
    'INSERT INTO projects (name, client) VALUES (?, ?)',
    ['Orion', 'Northstar']
  );
  project2Id = p2.insertId;
});

afterAll(async () => {
  await pool.end();
});

describe('Authentication & RBAC', () => {
  test('rejects unauthenticated access with 401', async () => {
    const res = await request(app).get('/members');
    expect(res.status).toBe(401);
  });

  test('login returns valid JWT and /auth/me returns user profile', async () => {
    const login = await request(app).post('/auth/login').send({
      email: 'admin@example.com',
      password: 'password123',
    });
    expect(login.status).toBe(200);
    expect(login.body.token).toBeTruthy();

    const me = await asAuth(request(app).get('/auth/me'), login.body.token);
    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({
      email: 'admin@example.com',
      role: 'admin',
    });
  });

  test('enforces RBAC permissions for viewer, manager, and admin', async () => {
    // Viewer can read
    const viewerRead = await asAuth(request(app).get('/members'), viewerToken);
    expect(viewerRead.status).toBe(200);

    // Viewer cannot create allocations
    const viewerAlloc = await asAuth(request(app).post('/allocations'), viewerToken).send({
      memberId,
      projectId,
      startDate: '2026-12-07',
      endDate: '2026-12-08',
      hoursPerDay: 4,
    });
    expect(viewerAlloc.status).toBe(403);

    // Manager cannot create members or projects
    const managerMember = await asAuth(request(app).post('/members'), managerToken).send({
      name: 'New Person',
      role: 'Dev',
      dailyCapacityHours: 8,
    });
    expect(managerMember.status).toBe(403);

    const managerProject = await asAuth(request(app).post('/projects'), managerToken).send({
      name: 'Secret',
      client: 'Corp',
    });
    expect(managerProject.status).toBe(403);

    // Manager CAN create allocations and leaves
    const managerAlloc = await asAuth(request(app).post('/allocations'), managerToken).send({
      memberId,
      projectId,
      startDate: '2026-12-07',
      endDate: '2026-12-08',
      hoursPerDay: 4,
    });
    expect(managerAlloc.status).toBe(201);

    // Admin CAN create members and projects
    const adminMember = await asAuth(request(app).post('/members'), adminToken).send({
      name: 'Admin Added',
      role: 'Dev',
      dailyCapacityHours: 8,
    });
    expect(adminMember.status).toBe(201);
  });
});

describe('Allocations API & Rules', () => {
  test('allows allocation that exactly fills capacity and rejects 1 hour over with 409', async () => {
    const first = await asAuth(request(app).post('/allocations'), adminToken).send({
      memberId,
      projectId,
      startDate: '2026-12-07',
      endDate: '2026-12-11',
      hoursPerDay: 5,
    });
    expect(first.status).toBe(201);

    // Exactly fills remaining 3h -> allowed
    const exact = await asAuth(request(app).post('/allocations'), adminToken).send({
      memberId,
      projectId: project2Id,
      startDate: '2026-12-07',
      endDate: '2026-12-08',
      hoursPerDay: 3,
    });
    expect(exact.status).toBe(201);

    // Exceeds capacity on Tue and Wed
    const over = await asAuth(request(app).post('/allocations'), adminToken).send({
      memberId,
      projectId: project2Id,
      startDate: '2026-12-08',
      endDate: '2026-12-09',
      hoursPerDay: 4,
    });
    expect(over.status).toBe(409);
    expect(over.body.conflicts).toEqual([
      { date: '2026-12-08', capacity: 8, alreadyBooked: 8, requested: 4 },
      { date: '2026-12-09', capacity: 8, alreadyBooked: 5, requested: 4 },
    ]);
  });

  test('detects overlap touching only the first or last day of an existing allocation', async () => {
    await asAuth(request(app).post('/allocations'), adminToken).send({
      memberId,
      projectId,
      startDate: '2026-12-08', // Tue
      endDate: '2026-12-10',   // Thu
      hoursPerDay: 6,
    });

    const touchStart = await asAuth(request(app).post('/allocations'), adminToken).send({
      memberId,
      projectId: project2Id,
      startDate: '2026-12-07',
      endDate: '2026-12-08',
      hoursPerDay: 3,
    });
    expect(touchStart.status).toBe(409);
    expect(touchStart.body.conflicts).toEqual([
      { date: '2026-12-08', capacity: 8, alreadyBooked: 6, requested: 3 },
    ]);

    const touchEnd = await asAuth(request(app).post('/allocations'), adminToken).send({
      memberId,
      projectId: project2Id,
      startDate: '2026-12-10',
      endDate: '2026-12-11',
      hoursPerDay: 3,
    });
    expect(touchEnd.status).toBe(409);
    expect(touchEnd.body.conflicts).toEqual([
      { date: '2026-12-10', capacity: 8, alreadyBooked: 6, requested: 3 },
    ]);
  });

  test('skips weekends in cross-weekend range and rejects weekend-only range with 400', async () => {
    const weekendOnly = await asAuth(request(app).post('/allocations'), adminToken).send({
      memberId,
      projectId,
      startDate: '2026-12-12',
      endDate: '2026-12-13',
      hoursPerDay: 4,
    });
    expect(weekendOnly.status).toBe(400);

    const crossWeekend = await asAuth(request(app).post('/allocations'), adminToken).send({
      memberId,
      projectId,
      startDate: '2026-12-11', // Fri
      endDate: '2026-12-14',   // Mon
      hoursPerDay: 8,
    });
    expect(crossWeekend.status).toBe(201);

    const availability = await asAuth(
      request(app).get(`/members/${memberId}/availability`),
      viewerToken
    ).query({ from: '2026-12-11', to: '2026-12-14' });
    expect(availability.status).toBe(200);
    expect(availability.body.days).toEqual([
      { date: '2026-12-11', capacity: 8, bookedHours: 8, freeHours: 0, onLeave: false },
      { date: '2026-12-14', capacity: 8, bookedHours: 8, freeHours: 0, onLeave: false },
    ]);
  });

  test('rejects allocation overlapping a leave day with capacity 0 in 409 response', async () => {
    await asAuth(request(app).post('/leaves'), managerToken).send({
      memberId: leaveMemberId,
      startDate: '2026-12-09', // Wed
      endDate: '2026-12-09',
      reason: 'Vacation',
    });

    const res = await asAuth(request(app).post('/allocations'), managerToken).send({
      memberId: leaveMemberId,
      projectId,
      startDate: '2026-12-08',
      endDate: '2026-12-10',
      hoursPerDay: 2,
    });
    expect(res.status).toBe(409);
    expect(res.body.conflicts).toEqual([
      { date: '2026-12-09', capacity: 0, alreadyBooked: 0, requested: 2 },
    ]);
  });

  test('PUT update does not double-count itself', async () => {
    const created = await asAuth(request(app).post('/allocations'), managerToken).send({
      memberId,
      projectId,
      startDate: '2026-12-07',
      endDate: '2026-12-11',
      hoursPerDay: 6,
    });
    expect(created.status).toBe(201);

    const updated = await asAuth(
      request(app).put(`/allocations/${created.body.id}`),
      managerToken
    ).send({ hoursPerDay: 8 });
    expect(updated.status).toBe(200);
    expect(updated.body.hoursPerDay).toBe(8);
  });

  test('validates malformed dates, endDate before startDate, hours out of range, and unknown IDs', async () => {
    const cases = [
      { memberId, projectId, startDate: '2026-12-10', endDate: '2026-12-09', hoursPerDay: 4 },
      { memberId, projectId, startDate: '2026-02-30', endDate: '2026-03-01', hoursPerDay: 4 },
      { memberId, projectId, startDate: '2026-12-07', endDate: '2026-12-08', hoursPerDay: 0 },
      { memberId, projectId, startDate: '2026-12-07', endDate: '2026-12-08', hoursPerDay: 25 },
      { memberId: 99999, projectId, startDate: '2026-12-07', endDate: '2026-12-08', hoursPerDay: 4 },
      { memberId, projectId: 99999, startDate: '2026-12-07', endDate: '2026-12-08', hoursPerDay: 4 },
    ];

    for (const payload of cases) {
      const res = await asAuth(request(app).post('/allocations'), adminToken).send(payload);
      expect(res.status).toBe(400);
      expect(res.body.error).toBeTruthy();
    }
  });

  test('prevents double-booking when two valid requests arrive concurrently', async () => {
    const payloadA = {
      memberId,
      projectId,
      startDate: '2026-12-07',
      endDate: '2026-12-09',
      hoursPerDay: 5,
    };
    const payloadB = {
      memberId,
      projectId: project2Id,
      startDate: '2026-12-07',
      endDate: '2026-12-09',
      hoursPerDay: 5,
    };

    const [resA, resB] = await Promise.all([
      asAuth(request(app).post('/allocations'), adminToken).send(payloadA),
      asAuth(request(app).post('/allocations'), adminToken).send(payloadB),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([201, 409]);
  });

  test('GET /reports/utilization requires Monday and handles full-week leave without division by zero', async () => {
    const badDay = await asAuth(request(app).get('/reports/utilization'), viewerToken).query({
      weekStart: '2026-12-08',
    });
    expect(badDay.status).toBe(400);

    await asAuth(request(app).post('/leaves'), managerToken).send({
      memberId: leaveMemberId,
      startDate: '2026-12-07',
      endDate: '2026-12-11',
      reason: 'Holiday',
    });

    await asAuth(request(app).post('/allocations'), managerToken).send({
      memberId,
      projectId,
      startDate: '2026-12-07',
      endDate: '2026-12-11',
      hoursPerDay: 4,
    });

    await asAuth(request(app).post('/allocations'), managerToken).send({
      memberId: partTimeMemberId,
      projectId,
      startDate: '2026-12-07',
      endDate: '2026-12-11',
      hoursPerDay: 3,
    });

    const report = await asAuth(request(app).get('/reports/utilization'), viewerToken).query({
      weekStart: '2026-12-07',
    });
    expect(report.status).toBe(200);

    const byId = new Map(report.body.members.map((m) => [m.memberId, m]));
    expect(byId.get(memberId)).toMatchObject({
      availableHours: 40,
      bookedHours: 20,
      utilizationPercent: 50,
      status: 'under',
    });
    expect(byId.get(leaveMemberId)).toMatchObject({
      availableHours: 0,
      bookedHours: 0,
      utilizationPercent: null,
      status: 'on_leave',
    });
    expect(byId.get(partTimeMemberId)).toMatchObject({
      availableHours: 20,
      bookedHours: 15,
      utilizationPercent: 75,
      status: 'healthy',
    });
  });

  test('DELETE /allocations/:id removes allocation and frees capacity', async () => {
    const created = await asAuth(request(app).post('/allocations'), managerToken).send({
      memberId,
      projectId,
      startDate: '2026-12-07',
      endDate: '2026-12-07',
      hoursPerDay: 8,
    });
    const del = await asAuth(request(app).delete(`/allocations/${created.body.id}`), managerToken);
    expect(del.status).toBe(204);

    const retry = await asAuth(request(app).post('/allocations'), managerToken).send({
      memberId,
      projectId,
      startDate: '2026-12-07',
      endDate: '2026-12-07',
      hoursPerDay: 8,
    });
    expect(retry.status).toBe(201);
  });
});
