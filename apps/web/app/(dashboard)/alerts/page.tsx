"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCircle2,
  Clock3,
  FileSearch,
  Plus,
  Search,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";
import { alertsAPI, tendersAPI } from "@/lib/api";
import { Tender } from "@/types";

type AlertFrequency = "instant" | "daily" | "weekly";

type AlertRule = {
  id: string;
  name: string;
  keywords: string[];
  categories: string[];
  frequency: AlertFrequency;
  active: boolean;
  created_at?: string | null;
};

export default function AlertsPage() {
  const queryClient = useQueryClient();

  const [newName, setNewName] = useState("");
  const [newKeywords, setNewKeywords] = useState("");
  const [newCategory, setNewCategory] = useState("All");
  const [newFrequency, setNewFrequency] = useState<AlertFrequency>("daily");

  const { data: alertsData, isLoading: alertsLoading } = useQuery({
    queryKey: ["alerts"],
    queryFn: () => alertsAPI.list().then((res) => res.data),
    staleTime: 30_000,
  });

  const { data: tendersData, isLoading: tendersLoading } = useQuery({
    queryKey: ["alerts-tenders"],
    queryFn: () =>
      tendersAPI
        .list({
          limit: 100,
          sort_by: "scraped_at",
        })
        .then((res) => res.data),
    staleTime: 30_000,
  });

  const alerts: AlertRule[] = alertsData?.data || [];
  const tenders: Tender[] = tendersData?.data || [];

  const createMutation = useMutation({
  mutationFn: async (payload: {
    name?: string;
    keywords: string[];
    categories: string[];
    frequency: AlertFrequency;
    active: boolean;
  }) => {
    const response = await alertsAPI.create(payload);
    return response.data;
  },

    onSuccess: () => {
      toast.success("Alert created");
      queryClient.invalidateQueries({ queryKey: ["alerts"] });

      setNewName("");
      setNewKeywords("");
      setNewCategory("All");
      setNewFrequency("daily");
    },

    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || "Could not create alert");
    },
  });

  const updateMutation = useMutation({
  mutationFn: async ({
    id,
    payload,
  }: {
    id: string;
    payload: Partial<AlertRule>;
  }) => {
    const response = await alertsAPI.update(id, payload);
    return response.data;
  },

    onSuccess: () => {
      toast.success("Alert updated");
      queryClient.invalidateQueries({ queryKey: ["alerts"] });
    },

    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || "Could not update alert");
    },
  });

  const deleteMutation = useMutation({
  mutationFn: async (id: string) => {
    const response = await alertsAPI.delete(id);
    return response.data;
   },   

    onSuccess: () => {
      toast.success("Alert deleted");
      queryClient.invalidateQueries({ queryKey: ["alerts"] });
    },

    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || "Could not delete alert");
    },
  });

  const stats = useMemo(() => {
    const activeAlerts = alerts.filter((alert) => alert.active).length;
    const inactiveAlerts = alerts.length - activeAlerts;

    const totalMatches = alerts.reduce((sum, alert) => {
      return sum + getMatchingTenders(alert, tenders).length;
    }, 0);

    return {
      total: alerts.length,
      active: activeAlerts,
      inactive: inactiveAlerts,
      matches: totalMatches,
    };
  }, [alerts, tenders]);

  function createAlert() {
    if (!newName.trim()) {
      toast.error("Enter alert name");
      return;
    }

    const keywords = newKeywords
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    const categories = newCategory === "All" ? [] : [newCategory];

    if (!keywords.length && !categories.length) {
      toast.error("Add at least one keyword or category");
      return;
    }

    createMutation.mutate({
      name: newName.trim(),
      keywords,
      categories,
      frequency: newFrequency,
      active: true,
    });
  }

  function toggleAlert(alert: AlertRule) {
    updateMutation.mutate({
      id: alert.id,
      payload: {
        active: !alert.active,
      },
    });
  }

  function deleteAlert(alertId: string) {
    deleteMutation.mutate(alertId);
  }

  return (
    <div className="min-h-screen bg-[#fbfaf6]">
      <header className="sticky top-0 z-20 border-b border-[#dedbd2] bg-[#fbfaf6]/90 px-6 py-5 backdrop-blur">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-700">
              Admin / Alerts
            </p>

            <h1 className="mt-1 text-3xl font-black text-[#111827]">
              Tender Alerts
            </h1>

            <p className="mt-1 text-sm text-[#6b7280]">
              Create persistent keyword and category rules saved in PostgreSQL.
            </p>
          </div>

          <div className="flex h-12 items-center gap-2 rounded-xl border border-[#d5d1c7] bg-white px-4 text-sm font-bold text-[#111827]">
            <BellRing className="h-4 w-4 text-blue-700" />
            {stats.active} active alerts
          </div>
        </div>
      </header>

      <main className="px-6 py-6">
        <section className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Total Alerts" value={stats.total} sub="saved rules" icon={Bell} />
          <StatCard label="Active" value={stats.active} sub="monitoring tenders" icon={CheckCircle2} />
          <StatCard label="Inactive" value={stats.inactive} sub="paused rules" icon={ToggleLeft} />
          <StatCard label="Current Matches" value={stats.matches} sub="matched tenders" icon={Sparkles} />
        </section>

        <section className="mb-6 grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
          <div className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
            <div className="mb-5">
              <h2 className="text-xl font-black text-[#111827]">
                Create Alert Rule
              </h2>

              <p className="mt-1 text-sm text-[#6b7280]">
                Add a rule and save it into the backend database.
              </p>
            </div>

            <div className="space-y-5">
              <Field label="Alert Name">
                <input
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder="Example: IT Software Tenders"
                  className="h-12 w-full rounded-xl border border-[#d5d1c7] bg-white px-4 text-sm font-semibold outline-none placeholder:text-[#9ca3af]"
                />
              </Field>

              <Field label="Keywords">
                <div className="flex h-12 items-center gap-2 rounded-xl border border-[#d5d1c7] bg-white px-4">
                  <Search className="h-4 w-4 text-[#6b7280]" />

                  <input
                    value={newKeywords}
                    onChange={(event) => setNewKeywords(event.target.value)}
                    placeholder="software, portal, manpower"
                    className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-[#9ca3af]"
                  />
                </div>
              </Field>

              <Field label="Category">
                <select
                  value={newCategory}
                  onChange={(event) => setNewCategory(event.target.value)}
                  className="h-12 w-full rounded-xl border border-[#d5d1c7] bg-white px-4 text-sm font-bold text-[#111827] outline-none"
                >
                  <option value="All">All Categories</option>
                  <option value="IT / Software">IT / Software</option>
                  <option value="Facility Management">Facility Management</option>
                  <option value="Manpower Outsourcing">Manpower Outsourcing</option>
                  <option value="Civil / Construction">Civil / Construction</option>
                  <option value="Electrical">Electrical</option>
                  <option value="Other">Other</option>
                </select>
              </Field>

              <Field label="Frequency">
                <select
                  value={newFrequency}
                  onChange={(event) =>
                    setNewFrequency(event.target.value as AlertFrequency)
                  }
                  className="h-12 w-full rounded-xl border border-[#d5d1c7] bg-white px-4 text-sm font-bold text-[#111827] outline-none"
                >
                  <option value="instant">Instant</option>
                  <option value="daily">Daily Digest</option>
                  <option value="weekly">Weekly Digest</option>
                </select>
              </Field>

              <button
                onClick={createAlert}
                disabled={createMutation.isPending}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#111827] px-5 text-sm font-extrabold text-white hover:bg-black disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {createMutation.isPending ? "Creating..." : "Create Alert"}
              </button>
            </div>
          </div>

          <div className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
            <div className="mb-5">
              <h2 className="text-xl font-black text-[#111827]">
                Alert Engine Status
              </h2>

              <p className="mt-1 text-sm text-[#6b7280]">
                Current alert engine overview.
              </p>
            </div>

            <div className="space-y-4">
              <EngineStatus
                title="Backend CRUD"
                description="Alerts are now saved, updated, and deleted through FastAPI."
                status="Active"
                icon={CheckCircle2}
              />

              <EngineStatus
                title="Tender Matching"
                description="Matches alerts against scraped tenders from the database."
                status={tendersLoading ? "Loading" : "Active"}
                icon={FileSearch}
              />

              <EngineStatus
                title="Notification Delivery"
                description="Email/WhatsApp/Telegram delivery is planned for the next backend phase."
                status="Planned"
                icon={Clock3}
              />
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
          <div className="mb-5">
            <h2 className="text-xl font-black text-[#111827]">Alert Rules</h2>

            <p className="mt-1 text-sm text-[#6b7280]">
              Manage persistent monitoring rules for high-relevance tender discovery.
            </p>
          </div>

          {alertsLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="h-28 animate-pulse rounded-2xl border border-[#dedbd2] bg-white"
                />
              ))}
            </div>
          ) : alerts.length === 0 ? (
            <EmptyAlerts />
          ) : (
            <div className="space-y-4">
              {alerts.map((alert) => (
                <AlertCard
                  key={alert.id}
                  alert={alert}
                  matches={getMatchingTenders(alert, tenders).length}
                  onToggle={() => toggleAlert(alert)}
                  onDelete={() => deleteAlert(alert.id)}
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
}: {
  label: string;
  value: number;
  sub: string;
  icon: React.ElementType;
}) {
  return (
    <div className="rounded-2xl border border-[#dedbd2] bg-[#f1eee6] p-5">
      <Icon className="h-5 w-5 text-blue-700" />
      <p className="mt-4 text-sm text-[#6b7280]">{label}</p>
      <p className="mt-1 text-4xl font-black text-[#111827]">
        {value.toLocaleString("en-IN")}
      </p>
      <p className="mt-2 text-sm font-medium text-emerald-700">{sub}</p>
    </div>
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

function EngineStatus({
  title,
  description,
  status,
  icon: Icon,
}: {
  title: string;
  description: string;
  status: string;
  icon: React.ElementType;
}) {
  const isActive = status === "Active";

  return (
    <article className="rounded-2xl border border-[#dedbd2] bg-white p-5">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
          <Icon className="h-5 w-5" />
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-black text-[#111827]">{title}</h3>

            <span
              className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                isActive
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-50 text-amber-700"
              }`}
            >
              {status}
            </span>
          </div>

          <p className="mt-2 text-sm leading-6 text-[#4b5563]">
            {description}
          </p>
        </div>
      </div>
    </article>
  );
}

function AlertCard({
  alert,
  matches,
  onToggle,
  onDelete,
}: {
  alert: AlertRule;
  matches: number;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="rounded-2xl border border-[#dedbd2] bg-[#fbfaf6] p-5">
      <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
        <div className="flex gap-4">
          <div
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${
              alert.active
                ? "bg-blue-100 text-blue-700"
                : "bg-gray-100 text-gray-500"
            }`}
          >
            {alert.active ? (
              <BellRing className="h-6 w-6" />
            ) : (
              <Bell className="h-6 w-6" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-black text-[#111827]">
                {alert.name}
              </h3>

              <StatusBadge active={alert.active} />
              <Badge text={alert.frequency} />
              <Badge text={`${matches} matches`} />
            </div>

            <p className="mt-2 text-sm text-[#6b7280]">
              Created: {alert.created_at || "Not available"}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {alert.keywords.map((keyword) => (
                <KeywordBadge key={keyword} text={keyword} />
              ))}

              {alert.categories.map((category) => (
                <CategoryBadge key={category} text={category} />
              ))}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-3">
          <button
            onClick={onToggle}
            className="flex h-11 items-center gap-2 rounded-xl border border-[#d5d1c7] bg-white px-4 text-sm font-bold text-[#111827] hover:bg-[#f7f5ef]"
          >
            {alert.active ? (
              <ToggleRight className="h-4 w-4 text-emerald-700" />
            ) : (
              <ToggleLeft className="h-4 w-4 text-gray-500" />
            )}
            {alert.active ? "Pause" : "Activate"}
          </button>

          <button
            onClick={onDelete}
            className="flex h-11 items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 text-sm font-bold text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}

function EmptyAlerts() {
  return (
    <div className="rounded-3xl border border-[#dedbd2] bg-white p-10 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
        <AlertTriangle className="h-7 w-7" />
      </div>

      <h2 className="mt-5 text-2xl font-black text-[#111827]">
        No alerts created
      </h2>

      <p className="mx-auto mt-2 max-w-xl text-[#6b7280]">
        Add keyword or category rules to start monitoring tenders automatically.
      </p>
    </div>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-extrabold ${
        active ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-600"
      }`}
    >
      {active ? "active" : "inactive"}
    </span>
  );
}

function Badge({ text }: { text: string }) {
  return (
    <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-extrabold text-blue-700">
      {text}
    </span>
  );
}

function KeywordBadge({ text }: { text: string }) {
  return (
    <span className="rounded-full border border-[#dedbd2] bg-white px-3 py-1 text-xs font-bold text-[#374151]">
      #{text}
    </span>
  );
}

function CategoryBadge({ text }: { text: string }) {
  return (
    <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-extrabold text-amber-700">
      {text}
    </span>
  );
}

function getMatchingTenders(alert: AlertRule, tenders: Tender[]) {
  if (!alert.active) return [];

  return tenders.filter((tender) => {
    const searchableText = [
      tender.title,
      tender.department,
      tender.organization,
      tender.category,
      tender.ai_category,
      tender.ai_summary,
      ...(tender.ai_keywords || []),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    const keywordMatch = alert.keywords.some((keyword) =>
      searchableText.includes(keyword.toLowerCase())
    );

    const categoryMatch = alert.categories.some((category) => {
      return tender.category === category || tender.ai_category === category;
    });

    return keywordMatch || categoryMatch;
  });
}