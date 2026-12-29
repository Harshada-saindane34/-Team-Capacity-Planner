# Team Capacity Planner

Full-stack Team Capacity Planner built with **Node.js + Express + MySQL** (backend with JWT authentication & RBAC), **React + Vite** (frontend), and the debugged **Part B** `legacy/dateUtils.js` module.

## 1. Install, Seed, Run, and Test

```bash
# Backend setup
npm install
cp .env.example .env
# Edit .env with your local MySQL credentials and a strong JWT_SECRET

# Create tables (optional seed script works on an empty database)
npm run db:migrate
# Optional sample data:
# npm run db:seed

# Run backend API (http://localhost:3000)
npm run dev

# Frontend setup & run (http://localhost:5173)
npm --prefix frontend install
npm --prefix frontend run dev

# Run all automated tests (Part A + Part B) in one command
npm test
```

> **Note:** `npm test` runs against `TEST_DB_NAME` (default: `team_capacity_planner_test`) so it never modifies your main database.

## 2. Design Decisions & Trade-offs

- **Calendar Dates (no timezone drift):** All dates are stored as MySQL `DATE` columns (never `DATETIME`/`TIMESTAMP`) and returned as `'YYYY-MM-DD'` strings via `dateStrings: true` in `mysql2/promise`. Date math in `src/utils/dates.js` and the fixed `legacy/dateUtils.js` uses `Date.UTC` and `getUTCDay()`.
- **Data Model:** Five normalized tables (`users`, `members`, `projects`, `allocations`, `leaves`) with foreign keys, `CHECK` constraints (`hours > 0 AND <= 24`, `end_date >= start_date`), and composite indexes on `(member_id, start_date, end_date)`. Hours use `DECIMAL(4,2)` to support part-time and fractional bookings accurately.
- **Where Conflict Checks Live:** Conflict checking lives in `src/services/allocationService.js` inside a single DB transaction for both `POST /allocations` and `PUT /allocations/:id`. It checks every working day (Mon–Fri) in the range, overrides capacity to `0` on leave days, excludes the allocation being updated on `PUT`, and returns HTTP `409` with the full list of conflicting dates and numbers.
- **Concurrency:** Before reading overlapping allocations inside a transaction, the service executes `SELECT ... FROM members WHERE id = ? FOR UPDATE` on the target member row (and locks both old and new member rows in ascending ID order when a `PUT` changes `memberId`). MySQL serializes concurrent writes for the same member so two requests that each fit alone cannot both commit.
  - *Trade-off / gap:* Row locking serializes all allocation writes for a single member, which is fine for typical team planning traffic. It does not lock `leaves` insertions concurrently against in-flight allocations — locking the member row during `POST /leaves` as well would close that edge case.
- **Authentication & RBAC:** JWT tokens are issued on `POST /auth/register` and `POST /auth/login` with `bcryptjs` password hashes.
  - `admin`: full access (create members, projects, leaves, allocations; delete allocations; read everything).
  - `manager`: read everything + create/update/delete allocations and create leaves (`403` on members/projects creation).
  - `viewer`: read-only access (`403` on any write action).
- **Reusing Part B Helpers:** `src/services/allocationService.js` directly reuses the fixed `rangesOverlap` and `bookedHoursOn` helpers from `legacy/dateUtils.js` so date overlap and summation logic stay in one place and match the tested behavior. Working-day iteration and leave-day overrides stay in `allocationService.js` because `hasConflict` only accepts a scalar `capacity` and returns a boolean instead of per-day conflict details.

## 3. Assumptions

- `GET /reports/utilization?weekStart=YYYY-MM-DD` **requires** `weekStart` to be a Monday and returns `400` otherwise.
- When a member is fully on leave for a week (`availableHours === 0`), the utilization report avoids division by zero by returning `utilizationPercent: null` and `status: "on_leave"` (or `"over"` if any legacy booking existed on a leave day).
- Open role selection on `POST /auth/register` is enabled for local demo/testing convenience so all RBAC roles can be exercised directly from the UI; in production, elevated roles should only be assigned by an existing admin.
- No hardcoded/mock data is shipped in the UI; the app starts cleanly on an empty database and persists everything entered through the React frontend.
- `GET /allocations` is included alongside the required endpoints to support the frontend.
- `PUT /allocations/:id` accepts partial updates (e.g., updating only `hoursPerDay`) and validates the merged result.

## 4. Part B Bug Table (`legacy/dateUtils.js`)

| Bug | How Found | Root Cause | Fix |
|---|---|---|---|
| `countWorkingDays` misses inclusive `end` date | Test `countWorkingDays('2026-12-07', '2026-12-11')` returned `4` instead of `5` (and single weekday returned `0`) | Loop condition used `d < last` instead of inclusive comparison | Changed loop condition to `d.getTime() <= last.getTime()` |
| `countWorkingDays` counts Saturdays as working days | Test `2026-12-07`–`2026-12-13` returned `6` (and Sat–Sun returned `1`) | Checked `day !== 0 && day !== 7`, but JS `getDay()` returns `0` (Sun)–`6` (Sat), never `7` | Changed check to `day !== 0 && day !== 6` |
| Timezone/DST drift in `countWorkingDays` and `hasConflict` | Code inspection of `new Date('YYYY-MM-DD')` + local `getDay()`/`setDate()` + `toISOString()` | `new Date('YYYY-MM-DD')` parses as UTC midnight, while `getDay()`/`setDate()` operate in local timezone | Switched to pure UTC parsing/iteration (`Date.UTC`, `getUTCDay`, `setUTCDate`) |
| `rangesOverlap` misses ranges touching on a single boundary day | Test `rangesOverlap('2026-12-07', '2026-12-09', '2026-12-09', '2026-12-11')` and same-day checks returned `false` | Used strict `<` (`aStart < bEnd && bStart < aEnd`) instead of inclusive `<=` | Changed to `aStart <= bEnd && bStart <= aEnd` |
| `bookedHoursOn` throws or returns wrong type | Empty array threw `TypeError`; 1 item returned object; 2+ items concatenated `[object Object]3` | `.reduce((sum, a) => sum + a.hoursPerDay)` omitted initial value `0` | Added initial value `0`: `.reduce((sum, a) => sum + a.hoursPerDay, 0)` |
| `hasConflict` flags conflicts on weekend days | Test with existing Sat–Sun allocation falsely returned `true` for a Fri–Mon booking | Loop checked every calendar day without skipping Saturday/Sunday | Skip days where `dow === 0 || dow === 6` |

## 5. What I Would Do Next / Known Gaps

- Add `FOR UPDATE` member locking to `POST /leaves` to eliminate the race between simultaneous leave creation and allocation creation.
- Restrict `POST /auth/register` so only existing admins can create `admin`/`manager` accounts in production.
- Add inline edit (`PUT /allocations/:id`) modal in the React UI and edit/delete controls for members, projects, and leaves.
- Add a migration/versioning tool instead of `CREATE TABLE IF NOT EXISTS`.

## 6. AI Usage Note

Used AI assistance to scaffold the Express + MySQL API, React frontend matching the provided mockup, JWT RBAC middleware, tests, and README. All allocation rules, SQL locking logic, and `legacy/dateUtils.js` bug fixes were reviewed and verified.

## 7. Actual Time Spent

- ~[fill in your actual time]
