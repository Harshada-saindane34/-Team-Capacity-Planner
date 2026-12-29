const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';
const TOKEN_KEY = 'tcp_auth_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  constructor(status, message, data = null) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch (networkErr) {
    throw new ApiError(0, 'Cannot reach backend API. Make sure the server is running on port 3000.');
  }

  if (res.status === 204) {
    return null;
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const message = (data && data.error) || `Request failed with status ${res.status}.`;
    throw new ApiError(res.status, message, data);
  }

  return data;
}

export const api = {
  health: () => apiRequest('/health'),
  register: (payload) =>
    apiRequest('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) =>
    apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => apiRequest('/auth/me'),

  getMembers: () => apiRequest('/members'),
  createMember: (payload) =>
    apiRequest('/members', { method: 'POST', body: JSON.stringify(payload) }),
  getMemberAvailability: (id, from, to) =>
    apiRequest(`/members/${id}/availability?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),

  getProjects: () => apiRequest('/projects'),
  createProject: (payload) =>
    apiRequest('/projects', { method: 'POST', body: JSON.stringify(payload) }),

  getLeaves: () => apiRequest('/leaves'),
  createLeave: (payload) =>
    apiRequest('/leaves', { method: 'POST', body: JSON.stringify(payload) }),

  getAllocations: () => apiRequest('/allocations'),
  createAllocation: (payload) =>
    apiRequest('/allocations', { method: 'POST', body: JSON.stringify(payload) }),
  deleteAllocation: (id) =>
    apiRequest(`/allocations/${id}`, { method: 'DELETE' }),

  getUtilizationReport: (weekStart) =>
    apiRequest(`/reports/utilization?weekStart=${encodeURIComponent(weekStart)}`),
};
