"use client";
import { getTenderDepartmentLabel } from "@/lib/tenderDisplay";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  Building2,
  CalendarDays,
  Clock3,
  FileSearch,
  Filter,
  Lightbulb,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Zap,
} from "lucide-react";
import { analyticsAPI, tendersAPI } from "@/lib/api";
import { Tender } from "@/types";

interface Metrics {
  total_tenders: number;
  new_today: number;
  new_this_week: number;
  interested: number;
  submitted: number;
  won: number;
  lost: number;
  win_rate: number;
}

interface Insight {
  icon: string;
  type: "info" | "warning" | "success";
  message: string;
}

const filterPills = ["All", "Electrical", "Civil", "IT", "Urgent"];

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState("Live Tenders");
  const [activeFilter, setActiveFilter] = useState("All");
  const [keyword, setKeyword] = useState("");

  const { data: metrics } = useQuery<Metrics>({
    queryKey: ["dashboard-metrics"],
    queryFn: () => analyticsAPI.dashboard().then((res) => res.data),
    staleTime: 30_000,
  });

  const { data: insightsData } = useQuery<{ insights: Insight[] }>({
    queryKey: ["ai-insights"],
    queryFn: () => analyticsAPI.aiInsights().then((res) => res.data),
    staleTime: 60_000,
  });

  const { data: tendersData, isLoading: tendersLoading } = useQuery({
    queryKey: ["dashboard-tenders", keyword],
    queryFn: () =>
      tendersAPI
        .list({
          keyword: keyword || undefined,
          limit: 8,
        })
        .then((res) => res.data),
    staleTime: 30_000,
  });

  const tenders: Tender[] = tendersData?.data || [];

  const metricCards = useMemo(
    () => [
      {
        label: "Total Tenders",
        value: metrics?.total_tenders ?? 0,
        sub: `↗ +${metrics?.new_today ?? 0} today`,
      },
      {
        label: "Interested",
        value: metrics?.interested ?? 0,
        sub: "↗ in watchlist",
      },
      {
        label: "Submitted",
        value: metrics?.submitted ?? 0,
        sub: "pending review",
      },
      {
        label: "Win Rate",
        value: `${metrics?.win_rate ?? 0}%`,
        sub: "↗ performance",
      },
    ],
    [metrics]
  );

  return (
    <div className="min-h-screen bg-[#fbfaf6]">
      <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-[#dedbd2] bg-[#fbfaf6]/90 px-6 backdrop-blur">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-extrabold tracking-tight text-[#111827]">
            Dashboard
          </h1>

          <div className="hidden h-11 w-[280px] items-center gap-2 rounded-xl border border-[#d5d1c7] bg-[#f7f5ef] px-3 md:flex">
            <Search className="h-4 w-4 text-[#6b7280]" />
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Search tenders..."
              className="w-full bg-transparent text-sm outline-none placeholder:text-[#6b7280]"
            />
          </div>

          <button className="hidden h-11 items-center gap-2 rounded-xl border border-[#d5d1c7] bg-white px-4 text-sm font-semibold text-[#111827] md:flex">
            <SlidersHorizontal className="h-4 w-4" />
            Filter
          </button>
        </div>

        <button className="flex h-12 items-center gap-2 rounded-xl border border-[#d5d1c7] bg-white px-5 text-sm font-bold text-[#111827] hover:bg-[#f7f5ef]">
          <Plus className="h-4 w-4" />
          New Tender
        </button>
      </header>

      <div className="grid gap-0 lg:grid-cols-[1fr_320px]">
        <main className="min-w-0 px-6 py-6">
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {metricCards.map((card) => (
              <div
                key={card.label}
                className="rounded-xl border border-[#e1ded5] bg-[#f1eee6] p-5"
              >
                <p className="text-sm text-[#6b7280]">{card.label}</p>
                <p className="mt-2 text-3xl font-extrabold text-[#0f172a]">
                  {typeof card.value === "number"
                    ? card.value.toLocaleString("en-IN")
                    : card.value}
                </p>
                <p className="mt-1 text-sm font-medium text-emerald-700">
                  {card.sub}
                </p>
              </div>
            ))}
          </section>

          <section className="mt-8">
            <div className="flex items-center gap-8 border-b border-[#d5d1c7]">
              {["Live Tenders", "Watchlist", "Applications", "Analytics"].map(
                (tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`border-b-2 px-1 pb-3 text-sm font-bold ${
                      activeTab === tab
                        ? "border-[#111827] text-[#111827]"
                        : "border-transparent text-[#374151]"
                    }`}
                  >
                    {tab}
                  </button>
                )
              )}
            </div>

            <div className="mt-4 flex flex-wrap gap-3">
              {filterPills.map((pill) => (
                <button
                  key={pill}
                  onClick={() => setActiveFilter(pill)}
                  className={`flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold ${
                    activeFilter === pill
                      ? "border-[#111827] bg-white text-[#111827]"
                      : "border-[#d5d1c7] bg-[#fbfaf6] text-[#374151]"
                  }`}
                >
                  {pill === "All" && <Filter className="h-4 w-4" />}
                  {pill === "Electrical" && <Zap className="h-4 w-4" />}
                  {pill === "Civil" && <Building2 className="h-4 w-4" />}
                  {pill === "IT" && <FileSearch className="h-4 w-4" />}
                  {pill === "Urgent" && <Clock3 className="h-4 w-4" />}
                  {pill}
                </button>
              ))}
            </div>

            <div className="mt-5 space-y-4">
              {tendersLoading ? (
                <TenderSkeleton />
              ) : tenders.length === 0 ? (
                <div className="rounded-2xl border border-[#d5d1c7] bg-white p-8 text-center">
                  <p className="text-lg font-bold text-[#111827]">
                    No tenders found
                  </p>
                  <p className="mt-1 text-sm text-[#6b7280]">
                    Seed test tenders from Swagger or backend first.
                  </p>
                </div>
              ) : (
                tenders.map((tender, index) => (
                  <TenderRow key={tender.id} tender={tender} index={index} />
                ))
              )}
            </div>
          </section>
        </main>

        <aside className="hidden border-l border-[#dedbd2] bg-[#f1eee6] p-5 lg:block">
          <section className="rounded-2xl border border-[#dedbd2] bg-[#fbfaf6] p-5">
            <div className="mb-5 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-blue-600" />
              <h2 className="font-extrabold text-[#111827]">AI Insights</h2>
            </div>

            <div className="space-y-4">
              {(insightsData?.insights || []).map((insight, index) => (
                <div
                  key={`${insight.message}-${index}`}
                  className="rounded-xl border border-[#dedbd2] bg-white p-4"
                >
                  <div className="mb-2 flex items-center gap-2">
                    {insight.type === "warning" ? (
                      <Clock3 className="h-4 w-4 text-blue-600" />
                    ) : insight.type === "success" ? (
                      <TrendingUp className="h-4 w-4 text-blue-600" />
                    ) : (
                      <Bell className="h-4 w-4 text-blue-600" />
                    )}
                    <p className="text-xs font-bold uppercase tracking-wide text-blue-700">
                      {insight.type}
                    </p>
                  </div>

                  <p className="text-sm leading-6 text-[#374151]">
                    {insight.message}
                  </p>
                </div>
              ))}

              {!insightsData?.insights?.length && (
                <div className="rounded-xl border border-[#dedbd2] bg-white p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <Lightbulb className="h-4 w-4 text-blue-600" />
                    <p className="text-xs font-bold uppercase tracking-wide text-blue-700">
                      Info
                    </p>
                  </div>
                  <p className="text-sm leading-6 text-[#374151]">
                    Start tracking tenders to generate useful AI insights.
                  </p>
                </div>
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function TenderRow({ tender, index }: { tender: Tender; index: number }) {
  const isHighlighted = index === 0;

  return (
    <a
      href={`/tenders/${tender.id}`}
      className={`block rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:shadow-md ${
        isHighlighted
          ? "border-blue-500 bg-[#fffaf0]"
          : "border-[#d5d1c7] bg-[#fbfaf6]"
      }`}
    >
      <div className="flex gap-4">
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
            isHighlighted ? "bg-amber-100" : "bg-blue-100"
          }`}
        >
          {isHighlighted ? (
            <Zap className="h-5 w-5 text-amber-700" />
          ) : (
            <FileSearch className="h-5 w-5 text-blue-700" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-1 font-extrabold text-[#111827]">
            {tender.title}
          </h3>

          <p className="mt-1 text-sm text-[#374151]">
            {getTenderDepartmentLabel(tender)} ·{" "}
            {tender.state || tender.location || "India"}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
            <span
              className={`rounded-full px-3 py-1 font-bold ${
                isHighlighted
                  ? "bg-rose-50 text-rose-700"
                  : "bg-emerald-50 text-emerald-700"
              }`}
            >
              {isHighlighted ? "Urgent" : "Open"}
            </span>

            <span className="rounded-full bg-blue-50 px-3 py-1 font-bold text-blue-700">
              {tender.user_status || tender.my_status || "New"}
            </span>

            <span className="font-semibold text-[#374151]">
              AI match{" "}
              <span className="ml-1 text-[#111827]">
                {tender.ai_match_score ?? "N/A"}%
              </span>
            </span>

            <span className="ml-auto flex items-center gap-1 text-[#6b7280]">
              <CalendarDays className="h-3.5 w-3.5" />
              {tender.deadline || "No deadline"}
            </span>
          </div>
        </div>
      </div>
    </a>
  );
}

function TenderSkeleton() {
  return (
    <div className="space-y-4">
      {[1, 2, 3].map((item) => (
        <div
          key={item}
          className="h-28 animate-pulse rounded-2xl border border-[#d5d1c7] bg-[#f1eee6]"
        />
      ))}
    </div>
  );
}