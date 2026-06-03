// types/index.ts
// Central type definitions for the entire frontend

// ── Auth ──────────────────────────────────────────────────────
export interface User {
  id: string
  email: string
  full_name: string | null
  phone: string | null
  role: UserRole
  company_id: string | null
  is_active: boolean
  created_at: string
  last_login: string | null
  company?: Company | null
}

export type UserRole =
  | 'admin'
  | 'company_admin'
  | 'manager'
  | 'employee'
  | 'accountant'
  | 'user'

export interface AuthState {
  user: User | null
  token: string | null
  isAuthenticated: boolean
}

// ── Company ───────────────────────────────────────────────────
export interface Company {
  id: string
  name: string
  gst_number: string | null
  pan_number: string | null
  address: string | null
  industry: string[]
  keywords: string[]
  plan: 'free' | 'pro' | 'enterprise'
  created_at: string
}

// ── Tender ────────────────────────────────────────────────────
export interface Tender {
  id: string;

  title: string;
  department: string | null;
  organization?: string | null;

  location: string | null;
  state: string | null;
  city?: string | null;

  deadline: string | null;
  deadline_dt?: string | null;
  publish_date?: string | null;

  budget_min: number | null;
  budget_max: number | null;
  emd_amount: number | null;

  link: string | null;
  pdf_url: string | null;

  description?: string | null;
  eligibility: string | null;
  contact_info: string | null;

  source: string;
  source_tender_id?: string | null;

  category: string | null;
  tender_type?: string | null;

  ai_summary: string | null;
  ai_category: string | null;
  ai_keywords: string[];
  ai_risk_level: string | null;
  ai_who_should_apply: string | null;
  ai_match_score: number | null;

  alert_sent?: boolean;
  is_active?: boolean;

  scraped_at: string | null;
  created_at?: string | null;
  updated_at?: string | null;

  user_status?: TenderStatus;
  user_notes?: string | null;

  my_status?: TenderStatus;
  my_notes?: string | null;
}

export type TenderStatus =
  | "new"
  | "interested"
  | "not_interested"
  | "in_review"
  | "submitted"
  | "won"
  | "lost";

// ── Notification ──────────────────────────────────────────────
export interface Notification {
  id: string
  title: string | null
  message: string | null
  tender_id: string | null
  is_read: boolean
  sent_at: string
}

// ── Analytics ─────────────────────────────────────────────────
export interface DashboardMetrics {
  total_tenders: number
  new_today: number
  new_this_week: number
  interested: number
  submitted: number
  won: number
  lost: number
  win_rate: number
}

export interface CategoryStat {
  category: string
  count: number
}

export interface MonthStat {
  label: string
  count: number
}

export interface AIInsight {
  icon: string
  type: 'info' | 'warning' | 'success'
  message: string
}

// ── Pagination ────────────────────────────────────────────────
export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  limit?: number
  pages: number
}

// ── Filter State ──────────────────────────────────────────────
export interface TenderFilters {
  keyword: string
  category: string
  state: string
  budget_max: number | null
  sort_by: 'scraped_at' | 'deadline' | 'budget_max'
}

// ── Document ──────────────────────────────────────────────────
export interface Document {
  id: string
  file_name: string
  doc_type: string
  tender_id: string | null
  s3_key: string | null
  file_size: number | null
  created_at: string
}

// ── Local Tender ──────────────────────────────────────────────
export interface LocalTender {
  id: string
  title: string
  description: string | null
  category: string | null
  budget: number | null
  deadline: string | null
  location: string | null
  contact_email: string | null
  status: 'pending' | 'approved' | 'rejected'
  created_at: string
}