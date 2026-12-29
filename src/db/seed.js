const { migrate } = require('./migrate');
const pool = require('./pool');
const config = require('../config/env');

async function seed() {
  await migrate(config.db.database);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Clear tables cleanly so seed script is idempotent and works on an empty DB.
    await conn.query('DELETE FROM allocations');
    await conn.query('DELETE FROM leaves');
    await conn.query('DELETE FROM projects');
    await conn.query('DELETE FROM members');

    await conn.query('ALTER TABLE allocations AUTO_INCREMENT = 1');
    await conn.query('ALTER TABLE leaves AUTO_INCREMENT = 1');
    await conn.query('ALTER TABLE projects AUTO_INCREMENT = 1');
    await conn.query('ALTER TABLE members AUTO_INCREMENT = 1');

    // 6 members (mix of full-time 8h and part-time 4h)
    const members = [
      ['Alice Sharma', 'Senior Backend Engineer', 8],
      ['Bob Patel', 'Frontend Engineer', 8],
      ['Carol Nguyen', 'Product Designer (Part-Time)', 4],
      ['David Kim', 'Full-Stack Engineer', 8],
      ['Eva Lopez', 'QA Engineer (Part-Time)', 4],
      ['Frank Miller', 'Tech Lead', 8],
    ];
    for (const m of members) {
      await conn.query(
        'INSERT INTO members (name, role, daily_capacity_hours) VALUES (?, ?, ?)',
        m
      );
    }

    // 4 projects
    const projects = [
      ['Atlas Billing Portal', 'Acme Corp'],
      ['Orion Mobile Redesign', 'Northstar Health'],
      ['Pulse Analytics', 'Veloce Retail'],
      ['Helios Migration', 'Meridian Bank'],
    ];
    for (const p of projects) {
      await conn.query('INSERT INTO projects (name, client) VALUES (?, ?)', p);
    }

    // Leaves (Week of 2026-12-07 Mon .. 2026-12-11 Fri, and next week)
    const leaves = [
      [1, '2026-12-09', '2026-12-09', 'Medical appointment'], // Alice Wed off (capacity 0)
      [4, '2026-12-07', '2026-12-11', 'Annual vacation'],     // David full week off (0 available hours)
      [5, '2026-12-14', '2026-12-15', 'Family event'],        // Eva Mon-Tue off next week
    ];
    for (const l of leaves) {
      await conn.query(
        'INSERT INTO leaves (member_id, start_date, end_date, reason) VALUES (?, ?, ?, ?)',
        l
      );
    }

    // Valid baseline allocations (no conflicts on insert; intentionally leaves tight
    // spots and leave days to demonstrate conflicts when trying to book over them).
    const allocations = [
      // Alice (8h/day, Wed 2026-12-09 on leave):
      // Booked Mon-Tue 6h (2h free), Thu-Fri 8h (full).
      // Attempting 4h on 2026-12-07..2026-12-11 will return 409 on Tue/Wed/Thu/Fri!
      [1, 1, '2026-12-07', '2026-12-08', 6],
      [1, 3, '2026-12-10', '2026-12-11', 8],

      // Bob (8h/day): Mon-Fri 4h on Orion + Wed-Fri 4h on Pulse
      // Mon-Tue = 4/8 (under/partly), Wed-Fri = 8/8 (full)
      [2, 2, '2026-12-07', '2026-12-11', 4],
      [2, 3, '2026-12-09', '2026-12-11', 4],

      // Carol (4h/day part-timer): Mon-Fri 3h (75% healthy)
      [3, 2, '2026-12-07', '2026-12-11', 3],

      // Eva (4h/day part-timer): Mon-Fri 4h (100% healthy)
      [5, 1, '2026-12-07', '2026-12-11', 4],

      // Frank (8h/day): Cross-weekend allocation Fri 2026-12-11 -> Tue 2026-12-15 (6h)
      [6, 4, '2026-12-11', '2026-12-15', 6],
    ];
    for (const a of allocations) {
      await conn.query(
        'INSERT INTO allocations (member_id, project_id, start_date, end_date, hours_per_day) VALUES (?, ?, ?, ?, ?)',
        a
      );
    }

    await conn.commit();
    console.log(
      `Seed complete for "${config.db.database}": 6 members, 4 projects, 3 leaves, 7 allocations.`
    );
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

if (require.main === module) {
  seed().catch((err) => {
    console.error('Seed failed:', err.message);
    process.exit(1);
  });
}

module.exports = { seed };
