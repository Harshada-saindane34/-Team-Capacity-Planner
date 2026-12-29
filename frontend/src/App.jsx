import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck2,
  Calendar,
  BarChart3,
  Users,
  Folder,
  ChevronLeft,
  ChevronRight,
  LogOut,
  AlertTriangle,
} from 'lucide-react';
import { api, getToken, setToken } from './api';
import { addDays, formatWeekRange, getMondayOfWeek, getWeekDays } from './utils/dates';
import AuthScreen from './components/AuthScreen';
import WeeklyGrid from './components/WeeklyGrid';
import AllocationForm from './components/AllocationForm';
import ReportsView from './components/ReportsView';
import MembersView from './components/MembersView';
import ProjectsView from './components/ProjectsView';

function getInitials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'U';
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeTab, setActiveTab] = useState('grid');
  const [weekStart, setWeekStart] = useState(() => getMondayOfWeek(new Date()));

  const [members, setMembers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [availabilityByMember, setAvailabilityByMember] = useState({});
  const [report, setReport] = useState(null);

  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const [apiOnline, setApiOnline] = useState(true);

  const weekEnd = useMemo(() => addDays(weekStart, 4), [weekStart]);
  const weekDays = useMemo(() => getWeekDays(weekStart), [weekStart]);

  const handleLogout = useCallback(() => {
    setToken(null);
    setUser(null);
    setMembers([]);
    setProjects([]);
    setLeaves([]);
    setAllocations([]);
    setAvailabilityByMember({});
    setReport(null);
  }, []);

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      const token = getToken();
      if (!token) {
        if (active) setAuthChecking(false);
        return;
      }
      try {
        const res = await api.me();
        if (active) {
          setUser(res.user);
          setApiOnline(true);
        }
      } catch (err) {
        if (err.status === 401) {
          setToken(null);
        } else {
          setApiOnline(false);
          setApiError(err.message);
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    }
    restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setApiError('');
    try {
      const [membersData, projectsData, leavesData, allocationsData, reportData] =
        await Promise.all([
          api.getMembers(),
          api.getProjects(),
          api.getLeaves(),
          api.getAllocations(),
          api.getUtilizationReport(weekStart),
        ]);

      setMembers(membersData);
      setProjects(projectsData);
      setLeaves(leavesData);
      setAllocations(allocationsData);
      setReport(reportData);

      const availEntries = await Promise.all(
        membersData.map(async (m) => {
          const data = await api.getMemberAvailability(m.id, weekStart, weekEnd);
          return [m.id, data.days];
        })
      );
      setAvailabilityByMember(Object.fromEntries(availEntries));
      setApiOnline(true);
    } catch (err) {
      if (err.status === 401) {
        handleLogout();
        return;
      }
      if (err.status === 0) {
        setApiOnline(false);
      }
      setApiError(err.message);
    } finally {
      setLoading(false);
    }
  }, [user, weekStart, weekEnd, handleLogout]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const kpis = useMemo(() => {
    const totalAvail = report
      ? report.members.reduce((sum, m) => sum + m.availableHours, 0)
      : 0;
    const totalBooked = report
      ? report.members.reduce((sum, m) => sum + m.bookedHours, 0)
      : 0;
    const overallUtil =
      totalAvail > 0 ? Math.round((totalBooked / totalAvail) * 100) : 0;

    let overbookedSlots = 0;
    for (const days of Object.values(availabilityByMember)) {
      for (const d of days) {
        if (d.bookedHours > d.capacity) overbookedSlots++;
      }
    }

    return {
      members: members.length,
      projects: projects.length,
      overallUtil,
      overbookedSlots,
    };
  }, [members, projects, report, availabilityByMember]);

  if (authChecking) {
    return (
      <div className="auth-page">
        <div className="card">Checking session...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={(u) => setUser(u)} />;
  }

  const isAdmin = user.role === 'admin';
  const canManageAllocations = user.role === 'admin' || user.role === 'manager';

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <CalendarCheck2 size={21} />
          </div>
          <div>
            <h1 className="brand-title">Team Capacity Planner</h1>
            <p className="brand-sub">Manage people, projects &amp; weekly capacity</p>
          </div>
        </div>

        <div className="topbar-right">
          <nav className="nav-pills">
            <button
              type="button"
              className={`nav-btn ${activeTab === 'grid' ? 'active' : ''}`}
              onClick={() => setActiveTab('grid')}
            >
              <Calendar size={14} />
              <span>Weekly Grid</span>
            </button>
            <button
              type="button"
              className={`nav-btn ${activeTab === 'reports' ? 'active' : ''}`}
              onClick={() => setActiveTab('reports')}
            >
              <BarChart3 size={14} />
              <span>Reports</span>
            </button>
            <button
              type="button"
              className={`nav-btn ${activeTab === 'members' ? 'active' : ''}`}
              onClick={() => setActiveTab('members')}
            >
              <Users size={14} />
              <span>Members</span>
            </button>
            <button
              type="button"
              className={`nav-btn ${activeTab === 'projects' ? 'active' : ''}`}
              onClick={() => setActiveTab('projects')}
            >
              <Folder size={14} />
              <span>Projects</span>
            </button>
          </nav>

          <div className="user-chip">
            <div className="avatar">{getInitials(user.name)}</div>
            <div className="user-meta">
              <span className="user-name">{user.name}</span>
              <span className={`role-badge ${user.role}`}>{user.role}</span>
            </div>
            <button
              type="button"
              className="icon-btn"
              title="Sign out"
              onClick={handleLogout}
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </header>

      <main className="main">
        {apiError && (
          <div className="banner error">
            <AlertTriangle size={16} />
            <span>{apiError}</span>
          </div>
        )}

        {(activeTab === 'grid' || activeTab === 'reports') && (
          <div className="controls-row">
            <div className="week-nav">
              <button
                type="button"
                className="btn-outline"
                onClick={() => setWeekStart(addDays(weekStart, -7))}
              >
                <ChevronLeft size={15} />
                <span>Prev Week</span>
              </button>
              <span className="week-label">{formatWeekRange(weekStart)}</span>
              <button
                type="button"
                className="btn-outline"
                onClick={() => setWeekStart(addDays(weekStart, 7))}
              >
                <span>Next Week</span>
                <ChevronRight size={15} />
              </button>
              <button
                type="button"
                className="btn-outline"
                onClick={() => setWeekStart(getMondayOfWeek(new Date()))}
              >
                Jump to Current Week
              </button>
            </div>

            <div className="kpi-strip">
              <div className="kpi-card">
                <div className="kpi-value">{kpis.members}</div>
                <div className="kpi-label">Members</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-value">{kpis.projects}</div>
                <div className="kpi-label">Projects</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-value">{kpis.overallUtil}%</div>
                <div className="kpi-label">Overall Utilization</div>
              </div>
              <div className="kpi-card">
                <div className={`kpi-value ${kpis.overbookedSlots > 0 ? 'danger' : ''}`}>
                  {kpis.overbookedSlots}
                </div>
                <div className="kpi-label">Overbooking Conflict</div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'grid' && (
          <div className="workspace-grid">
            <WeeklyGrid
              weekStart={weekStart}
              weekDays={weekDays}
              members={members}
              availabilityByMember={availabilityByMember}
              loading={loading}
              onGoToMembers={() => setActiveTab('members')}
            />
            <AllocationForm
              members={members}
              projects={projects}
              weekStart={weekStart}
              weekEnd={weekEnd}
              canEdit={canManageAllocations}
              userRole={user.role}
              onCreated={loadData}
            />
          </div>
        )}

        {activeTab === 'reports' && (
          <ReportsView report={report} weekStart={weekStart} loading={loading} />
        )}

        {activeTab === 'members' && (
          <MembersView
            members={members}
            leaves={leaves}
            allocations={allocations}
            projects={projects}
            isAdmin={isAdmin}
            canManageAllocations={canManageAllocations}
            userRole={user.role}
            onDataChanged={loadData}
          />
        )}

        {activeTab === 'projects' && (
          <ProjectsView
            projects={projects}
            isAdmin={isAdmin}
            userRole={user.role}
            onDataChanged={loadData}
          />
        )}
      </main>

      <footer className="footer-bar" role="status" aria-live="polite">
        <span className={apiOnline ? 'status-dot' : 'status-dot down'} />
        <span>
          {apiOnline
            ? `Synced • ${members.length} ${members.length === 1 ? 'member' : 'members'}, ${projects.length} ${projects.length === 1 ? 'project' : 'projects'}, ${allocations.length} ${allocations.length === 1 ? 'allocation' : 'allocations'}`
            : 'Unable to reach the server. Please check your connection and try again.'}
        </span>
      </footer>
    </div>
  );
}
