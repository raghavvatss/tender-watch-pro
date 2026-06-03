"use client";

import { useState } from "react";
import {
  Bell,
  Building2,
  CheckCircle2,
  Database,
  FileSearch,
  Globe2,
  KeyRound,
  Mail,
  Save,
  Settings,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAuthStore } from "@/lib/auth";

export default function SettingsPage() {
  const { user } = useAuthStore();

  const [fullName, setFullName] = useState(user?.full_name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [companyName, setCompanyName] = useState(user?.company?.name || "");
  const [industry, setIndustry] = useState(
    user?.company?.industry?.join(", ") || ""
  );
  const [keywords, setKeywords] = useState(
    user?.company?.keywords?.join(", ") ||
      "manpower, facility management, training, IT services"
  );

  const [instantAlerts, setInstantAlerts] = useState(true);
  const [dailyDigest, setDailyDigest] = useState(true);
  const [weeklyReport, setWeeklyReport] = useState(false);

  const [defaultScrapeLimit, setDefaultScrapeLimit] = useState("25");
  const [defaultSource, setDefaultSource] = useState("cppp");

  function saveProfile() {
    toast.success("Profile settings saved locally");
  }

  function saveCompany() {
    toast.success("Company settings saved locally");
  }

  function saveNotifications() {
    toast.success("Notification preferences saved locally");
  }

  function saveScraperSettings() {
    toast.success("Scraper defaults saved locally");
  }

  return (
    <div className="min-h-screen bg-[#fbfaf6]">
      <header className="sticky top-0 z-20 border-b border-[#dedbd2] bg-[#fbfaf6]/90 px-6 py-5 backdrop-blur">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-700">
            Admin / Settings
          </p>

          <h1 className="mt-1 text-3xl font-black text-[#111827]">
            Workspace Settings
          </h1>

          <p className="mt-1 text-sm text-[#6b7280]">
            Manage user profile, company preferences, notifications, and scraper defaults.
          </p>
        </div>
      </header>

      <main className="grid gap-6 px-6 py-6 xl:grid-cols-[1fr_360px]">
        <section className="space-y-6">
          <SettingsPanel
            title="Profile Settings"
            description="Basic user information for the logged-in account."
            icon={UserRound}
          >
            <div className="grid gap-5 md:grid-cols-2">
              <Field label="Full Name">
                <input
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="Your name"
                  className="input-style"
                />
              </Field>

              <Field label="Email">
                <input
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="input-style"
                />
              </Field>
            </div>

            <button onClick={saveProfile} className="primary-button mt-5">
              <Save className="h-4 w-4" />
              Save Profile
            </button>
          </SettingsPanel>

          <SettingsPanel
            title="Company Settings"
            description="Company details and preferred tender matching keywords."
            icon={Building2}
          >
            <div className="grid gap-5 md:grid-cols-2">
              <Field label="Company Name">
                <input
                  value={companyName}
                  onChange={(event) => setCompanyName(event.target.value)}
                  placeholder="Company name"
                  className="input-style"
                />
              </Field>

              <Field label="Industry">
                <input
                  value={industry}
                  onChange={(event) => setIndustry(event.target.value)}
                  placeholder="IT, Consulting, Facility Management"
                  className="input-style"
                />
              </Field>
            </div>

            <Field label="Tender Matching Keywords">
              <textarea
                value={keywords}
                onChange={(event) => setKeywords(event.target.value)}
                rows={5}
                placeholder="manpower, training, software, housekeeping"
                className="textarea-style"
              />
            </Field>

            <button onClick={saveCompany} className="primary-button mt-5">
              <Save className="h-4 w-4" />
              Save Company Settings
            </button>
          </SettingsPanel>

          <SettingsPanel
            title="Notification Preferences"
            description="Choose how the system should notify your team."
            icon={Bell}
          >
            <div className="space-y-4">
              <ToggleRow
                title="Instant Tender Alerts"
                description="Notify immediately when a high-match tender is found."
                enabled={instantAlerts}
                onChange={setInstantAlerts}
              />

              <ToggleRow
                title="Daily Digest"
                description="Send a daily summary of new tenders and status changes."
                enabled={dailyDigest}
                onChange={setDailyDigest}
              />

              <ToggleRow
                title="Weekly Management Report"
                description="Send weekly tender pipeline and productivity report."
                enabled={weeklyReport}
                onChange={setWeeklyReport}
              />
            </div>

            <button onClick={saveNotifications} className="primary-button mt-5">
              <Save className="h-4 w-4" />
              Save Notifications
            </button>
          </SettingsPanel>

          <SettingsPanel
            title="Scraper Defaults"
            description="Default settings for manual and scheduled tender scraping."
            icon={FileSearch}
          >
            <div className="grid gap-5 md:grid-cols-2">
              <Field label="Default Source">
                <select
                  value={defaultSource}
                  onChange={(event) => setDefaultSource(event.target.value)}
                  className="input-style"
                >
                  <option value="cppp">CPPP</option>
                  <option value="gem" disabled>
                    GeM — Planned
                  </option>
                  <option value="state_portals" disabled>
                    State Portals — Planned
                  </option>
                </select>
              </Field>

              <Field label="Default Scrape Limit">
                <select
                  value={defaultScrapeLimit}
                  onChange={(event) => setDefaultScrapeLimit(event.target.value)}
                  className="input-style"
                >
                  <option value="10">10 tenders</option>
                  <option value="25">25 tenders</option>
                  <option value="50">50 tenders</option>
                  <option value="100">100 tenders</option>
                </select>
              </Field>
            </div>

            <button onClick={saveScraperSettings} className="primary-button mt-5">
              <Save className="h-4 w-4" />
              Save Scraper Defaults
            </button>
          </SettingsPanel>
        </section>

        <aside className="space-y-6">
          <section className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
              <ShieldCheck className="h-5 w-5" />
            </div>

            <h2 className="mt-4 text-xl font-black text-[#111827]">
              Security Status
            </h2>

            <div className="mt-5 space-y-3">
              <StatusRow label="JWT Authentication" status="Active" />
              <StatusRow label="Protected API Routes" status="Active" />
              <StatusRow label="Role-based Admin" status="Basic" />
              <StatusRow label="2FA" status="Planned" />
            </div>
          </section>

          <section className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
              <Database className="h-5 w-5" />
            </div>

            <h2 className="mt-4 text-xl font-black text-[#111827]">
              System Info
            </h2>

            <div className="mt-5 space-y-3">
              <InfoRow label="Frontend" value="Next.js 15" />
              <InfoRow label="Backend" value="FastAPI" />
              <InfoRow label="Database" value="PostgreSQL" />
              <InfoRow label="Auth" value="JWT Bearer" />
              <InfoRow label="Scraper" value="CPPP Active" />
            </div>
          </section>

          <section className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
              <KeyRound className="h-5 w-5" />
            </div>

            <h2 className="mt-4 text-xl font-black text-[#111827]">
              Next Backend Upgrades
            </h2>

            <div className="mt-5 space-y-3">
              <UpgradeItem text="Save settings to database" />
              <UpgradeItem text="Create real alert CRUD APIs" />
              <UpgradeItem text="Add team invite workflow" />
              <UpgradeItem text="Add document upload storage" />
              <UpgradeItem text="Add scheduled scraper jobs" />
            </div>
          </section>
        </aside>
      </main>
    </div>
  );
}

function SettingsPanel({
  title,
  description,
  icon: Icon,
  children,
}: {
  title: string;
  description: string;
  icon: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
      <div className="mb-5 flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
          <Icon className="h-5 w-5" />
        </div>

        <div>
          <h2 className="text-xl font-black text-[#111827]">{title}</h2>
          <p className="mt-1 text-sm leading-6 text-[#6b7280]">
            {description}
          </p>
        </div>
      </div>

      {children}
    </section>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-bold text-[#374151]">
        {label}
      </label>

      {children}
    </div>
  );
}

function ToggleRow({
  title,
  description,
  enabled,
  onChange,
}: {
  title: string;
  description: string;
  enabled: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#dedbd2] bg-white p-4">
      <div>
        <p className="font-black text-[#111827]">{title}</p>
        <p className="mt-1 text-sm leading-6 text-[#6b7280]">{description}</p>
      </div>

      <button
        onClick={() => onChange(!enabled)}
        className={`relative h-7 w-12 rounded-full transition ${
          enabled ? "bg-blue-600" : "bg-gray-300"
        }`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${
            enabled ? "left-6" : "left-1"
          }`}
        />
      </button>
    </div>
  );
}

function StatusRow({ label, status }: { label: string; status: string }) {
  return (
    <div className="flex items-center justify-between rounded-2xl border border-[#dedbd2] bg-white px-4 py-3">
      <p className="text-sm font-bold text-[#374151]">{label}</p>

      <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700">
        {status}
      </span>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-2xl border border-[#dedbd2] bg-white px-4 py-3">
      <p className="text-sm font-bold text-[#6b7280]">{label}</p>
      <p className="text-sm font-black text-[#111827]">{value}</p>
    </div>
  );
}

function UpgradeItem({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-[#dedbd2] bg-white p-4">
      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
      <p className="text-sm font-semibold leading-6 text-[#374151]">{text}</p>
    </div>
  );
}