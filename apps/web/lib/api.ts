// lib/api.ts
// Axios instance with:
// - Base URL from env
// - JWT token auto-injection in headers
// - 401 auto-logout
// - Typed API methods for every endpoint

import axios, { AxiosInstance, AxiosError } from 'axios'
import Cookies from 'js-cookie'
import toast from 'react-hot-toast'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

// ── Create Axios Instance ─────────────────────────────────────
const api: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
})

// ── Request Interceptor: Attach JWT ───────────────────────────
api.interceptors.request.use((config) => {
  const token = Cookies.get('twp_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// ── Response Interceptor: Handle Errors ──────────────────────
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      Cookies.remove("twp_token");

      if (typeof window !== "undefined" && window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }

    return Promise.reject(error);
  }
);
// ── Auth API ──────────────────────────────────────────────────
export const authAPI = {
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }),

  signup: (data: {
    email: string
    password: string
    full_name: string
    company_name?: string
    phone?: string
  }) => api.post('/auth/signup', data),

  me: () => api.get('/auth/me'),
}

// ── Tenders API ───────────────────────────────────────────────
export const tendersAPI = {
  list: (params: Record<string, unknown>) =>
    api.get('/tenders/', { params }),

  get: (id: string) => api.get(`/tenders/${id}`),

  aiSummary: (id: string) => api.post(`/tenders/${id}/ai-summary`),

  updateStatus: (id: string, status: string, notes?: string) =>
    api.patch(`/tenders/${id}/status`, { status, notes }),

  watchlist: () => api.get('/tenders/watchlist/me'),
}

// ── Users API ─────────────────────────────────────────────────
export const usersAPI = {
  me: () => api.get('/users/me'),

  updateProfile: (data: { full_name?: string; phone?: string }) =>
    api.put('/users/me', data),

  changePassword: (old_password: string, new_password: string) =>
    api.put('/users/me/password', { old_password, new_password }),

  getCompany: () => api.get('/users/me/company'),

  updateCompany: (data: Record<string, unknown>) =>
    api.put('/users/me/company', data),

  listAll: (page = 1) => api.get('/users/', { params: { page } }),

  updateRole: (userId: string, role: string) =>
    api.put(`/users/${userId}/role`, { role }),
}

// ── Alerts API ────────────────────────────────────────────────


// ── Applications API ──────────────────────────────────────────
export const applicationsAPI = {
  create: (tender_id: string, bid_amount?: number, notes?: string) =>
    api.post('/applications/', { tender_id, bid_amount, notes }),

  list: (params?: Record<string, unknown>) =>
    api.get('/applications/', { params }),

  get: (id: string) => api.get(`/applications/${id}`),

  update: (id: string, data: Record<string, unknown>) =>
    api.put(`/applications/${id}`, data),

  submit: (id: string) => api.post(`/applications/${id}/submit`),

  aiProposal: (id: string) => api.post(`/applications/${id}/ai-proposal`),

  checkEligibility: (id: string) =>
    api.post(`/applications/${id}/check-eligibility`),

  delete: (id: string) => api.delete(`/applications/${id}`),
}

// ── Analytics API ─────────────────────────────────────────────
export const analyticsAPI = {
  dashboard: () => api.get('/analytics/dashboard'),
  pipeline: () => api.get('/analytics/pipeline'),
  byCategory: () => api.get('/analytics/by-category'),
  byDepartment: () => api.get('/analytics/by-department'),
  byMonth: () => api.get('/analytics/by-month'),
  winRate: () => api.get('/analytics/win-rate'),
  aiInsights: () => api.get('/analytics/ai-insights'),
}

// ── Admin API ─────────────────────────────────────────────────
export const adminAPI = {
  stats: () => api.get('/admin/stats'),
  users: (page = 1) => api.get('/admin/users', { params: { page } }),
  updateUser: (id: string, data: Record<string, unknown>) =>
    api.put(`/admin/users/${id}`, data),
  triggerScrape: () => api.post('/admin/scrape/trigger'),
  tenders: (page = 1) => api.get('/admin/tenders', { params: { page } }),
  deleteTender: (id: string) => api.delete(`/admin/tenders/${id}`),
  pendingLocalTenders: () => api.get('/admin/local-tenders'),
  approveLocalTender: (id: string, action: 'approve' | 'reject') =>
    api.put(`/admin/local-tenders/${id}/approve`, { action }),
  notifications: (page = 1) =>
    api.get('/admin/notifications', { params: { page } }),
}

// ── Documents API ─────────────────────────────────────────────
export const documentsAPI = {
  list: (tender_id?: string) =>
    api.get('/documents/', { params: { tender_id } }),

  upload: (formData: FormData) =>
    api.post('/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  delete: (id: string) => api.delete(`/documents/${id}`),
}

// ── Notifications API ─────────────────────────────────────────
export const notificationsAPI = {
  list: (page = 1) => api.get('/notifications/', { params: { page } }),
  unreadCount: () => api.get('/notifications/unread-count'),
  markAllRead: () => api.put('/notifications/read-all'),
  markRead: (id: string) => api.put(`/notifications/${id}/read`),
}

// ── Local Tenders API ─────────────────────────────────────────
export const localTendersAPI = {
  browse: (params?: Record<string, unknown>) =>
    api.get('/local-tenders/', { params }),
  post: (data: Record<string, unknown>) => api.post('/local-tenders/', data),
  mine: () => api.get('/local-tenders/mine'),
  get: (id: string) => api.get(`/local-tenders/${id}`),
  delete: (id: string) => api.delete(`/local-tenders/${id}`),
}

export default api
export const scraperAPI = {
  sources: () => api.get("/scraper/sources"),

  scrapeCpppLatest: (limit: number = 25) =>
    api.post("/scraper/cppp/latest", null, {
      params: { limit },
    }),

  run: (source: string = "cppp", limit: number = 25) =>
    api.post("/scraper/run", null, {
      params: { source, limit },
    }),
};
export const alertsAPI = {
  list: () => api.get("/alerts/"),

  create: (data: {
    name?: string;
    keywords: string[];
    categories: string[];
    frequency: "instant" | "daily" | "weekly";
    active: boolean;
  }) => api.post("/alerts/", data),

  update: (
    id: string,
    data: {
      name?: string;
      keywords?: string[];
      categories?: string[];
      frequency?: "instant" | "daily" | "weekly";
      active?: boolean;
    }
  ) => api.patch(`/alerts/${id}`, data),

  delete: (id: string) => api.delete(`/alerts/${id}`),

  matches: (id: string) => api.get(`/alerts/${id}/matches`),
};
export const systemAPI = {
  health: () => api.get("/health"),

  dbTest: () => api.get("/db-test"),

  dbTables: () => api.get("/db-tables"),
};