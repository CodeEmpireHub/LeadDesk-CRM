import axios from 'axios';

// The browser never stores a JWT: the session lives in an HttpOnly cookie.
// For CSRF we echo the non-HttpOnly `leaddesk_csrf` cookie back as a header
// on every state-changing request (double-submit pattern, enforced server-side).
function readCsrfCookie() {
  const match = document.cookie.match(/(?:^|;\s*)leaddesk_csrf=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : '';
}

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export const apiClient = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

apiClient.interceptors.request.use((config) => {
  const method = (config.method || 'get').toLowerCase();
  if (!['get', 'head', 'options'].includes(method)) {
    const token = readCsrfCookie();
    if (token) config.headers['X-CSRF-Token'] = token;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error?.config?.url || '';
    const isAuthProbe = url.includes('/auth/me') || url.includes('/auth/login');
    if (error?.response?.status === 401 && !isAuthProbe && window.location.pathname !== '/login') {
      // Session expired/revoked: send the user to login with a message.
      window.location.assign('/login?reason=expired');
    }
    return Promise.reject(error);
  }
);

export function apiErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  const data = error?.response?.data;
  if (data?.error?.message) return data.error.message;
  if (error?.code === 'ERR_NETWORK' || error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT' || !error?.response) return 'Cannot reach the server. Check that the API is running.';
  if (error.response.status >= 500) return 'The server is unavailable. Please check the API and database, then try again.';
  if (error.response.status === 404) return 'API endpoint not found. Check the server configuration.';
  return fallback;
}

export function fieldErrors(error) {
  const details = error?.response?.data?.error?.details || [];
  const map = {};
  for (const d of details) {
    if (d?.field) map[d.field] = d.message;
  }
  return map;
}

const unwrap = (promise) => promise.then((r) => r.data.data);

export const api = {
  health: () => apiClient.get('/health').then((r) => r.data),
  login: (email, password) => unwrap(apiClient.post('/auth/login', { email, password })),
  logout: () => unwrap(apiClient.post('/auth/logout', {})),
  me: () => unwrap(apiClient.get('/auth/me')),
  csrf: () => unwrap(apiClient.get('/auth/csrf')),

  listUsers: (params) => apiClient.get('/users', { params }).then((r) => r.data),
  createUser: (body) => unwrap(apiClient.post('/users', body)),
  updateUser: (id, body) => unwrap(apiClient.patch(`/users/${id}`, body)),
  team: () => unwrap(apiClient.get('/users/team')),
  assignableUsers: () => unwrap(apiClient.get('/users/assignable')),

  listLeads: (params) => apiClient.get('/leads', { params }).then((r) => r.data),
  getLead: (id) => unwrap(apiClient.get(`/leads/${id}`)),
  createLead: (body) => unwrap(apiClient.post('/leads', body)),
  updateLead: (id, body) => unwrap(apiClient.patch(`/leads/${id}`, body)),
  assignLead: (id, ownerId) => unwrap(apiClient.patch(`/leads/${id}/assignment`, { ownerId })),
  changeLeadStatus: (id, body) => unwrap(apiClient.patch(`/leads/${id}/status`, body)),
  setLeadArchived: (id, archived) => unwrap(apiClient.patch(`/leads/${id}/archive`, { archived })),
  leadActivity: (id) => unwrap(apiClient.get(`/leads/${id}/activity`)),
  listNotes: (leadId) => unwrap(apiClient.get(`/leads/${leadId}/notes`)),
  createNote: (leadId, body) => unwrap(apiClient.post(`/leads/${leadId}/notes`, { body })),

  listDealsForLead: (leadId) => unwrap(apiClient.get(`/leads/${leadId}/deals`)),
  createDeal: (leadId, body) => unwrap(apiClient.post(`/leads/${leadId}/deals`, body)),
  listDeals: (params) => apiClient.get('/deals', { params }).then((r) => r.data),
  updateDeal: (id, body) => unwrap(apiClient.patch(`/deals/${id}`, body)),

  listCustomers: (params) => apiClient.get('/customers', { params }).then((r) => r.data),
  getCustomer: (id) => unwrap(apiClient.get(`/customers/${id}`)),

  listTasks: (params) => apiClient.get('/tasks', { params }).then((r) => r.data),
  listTasksForLead: (leadId) => unwrap(apiClient.get(`/tasks/lead/${leadId}`)),
  createTask: (body) => unwrap(apiClient.post('/tasks', body)),
  updateTask: (id, body) => unwrap(apiClient.patch(`/tasks/${id}`, body)),

  dashboardSummary: (params) => unwrap(apiClient.get('/dashboard/summary', { params })),
  teamReport: (params) => unwrap(apiClient.get('/reports/team', { params })),
  exportLeadsCsv: async (params) => {
    const response = await apiClient.get('/reports/leads.csv', { params, responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'leaddesk-leads.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },
};
