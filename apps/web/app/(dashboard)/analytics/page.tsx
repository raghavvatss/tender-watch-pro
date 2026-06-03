"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  BarChart3,
  Bell,
  BriefcaseBusiness,
  FileSearch,
  Lightbulb,
  PieChart,
  Send,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  Trophy,
  XCircle,
} from "lucide-react";
import { analyticsAPI } from "@/lib/api";

type DashboardMetrics = {
  total_tenders: number;
  new_today: number;
  new_this_week: number;
  interested: number;
  submitted: number;
  won: number;
  lost: number;
  win_rate: number;
};

type PipelineData = Record<string, number>;

type Insight = {
  icon: string;
  type: "info" | "warning" | "success";
  message: string;
};

type CategoryStat = {
  category: string;
  count: number;
};

type DepartmentStat = {
  department: string;
  count: number;
};

type WinRateData = {
  won: number;
  lost: number;
  total_decided: number;
  win_rate: number;
};

export default function AnalyticsPage() {
  const { data: metrics, isLoading: metricsLoading } = useQuery<DashboardMetrics>({
    queryKey: ["analytics-dashboard"],
    queryFn: () => analyticsAPI.dashboard().then((res) => res.data),
    staleTime: 30_000,
  });

  const { data: pipeline } = useQuery<PipelineData>({
    queryKey: ["analytics-pipeline"],
    queryFn: () => analyticsAPI.pipeline().then((res) => res.data),
    staleTime: 30_000,
  });

  const { data: insightsData } = useQuery<{ insights: Insight[] }>({
    queryKey: ["analytics-insights"],
    queryFn: () => analyticsAPI.aiInsights().then((res) => res.data),
    staleTime: 60_000,
  });

  const { data: categoryData } = useQuery<CategoryStat[]>({
    queryKey: ["analytics-category"],
    queryFn: () => analyticsAPI.byCategory().then((res) => res.data),
    staleTime: 60_000,
  });

  const { data: departmentData } = useQuery<DepartmentStat[]>({
    queryKey: ["analytics-department"],
    queryFn: () => analyticsAPI.byDepartment().then((res) => res.data),
    staleTime: 60_000,
  });

  const { data: winRateData } = useQuery<WinRateData>({
    queryKey: ["analytics-win-rate"],
    queryFn: () => analyticsAPI.winRate().then((res) => res.data),
    staleTime: 60_000,
  });

  const pipelineTotal = useMemo(() => {
    if (!pipeline) return 0;
    return Object.values(pipeline).reduce((sum, value) => sum + Number(value || 0), 0);
  }, [pipeline]);

  const topCategoryCount = useMemo(() => {
    if (!categoryData?.length) return 0;
    return Math.max(...categoryData.map((item) => item.count));
  }, [categoryData]);

  const topDepartmentCount = useMemo(() => {
    if (!departmentData?.length) return 0;
    return Math.max(...departmentData.map((item) => item.count));
  }, [departmentData]);

  return (
    <div className="min-h-screen bg-[#fbfaf6]">
      <header className="sticky top-0 z-20 border-b border-[#dedbd2] bg-[#fbfaf6]/90 px-6 py-5 backdrop-blur">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-700">
            Analytics
          </p>

          <h1 className="mt-1 text-3xl font-black text-[#111827]">
            Tender Intelligence Dashboard
          </h1>

          <p className="mt-1 text-sm text-[#6b7280]">
            Track tender volume, pipeline movement, category mix, department concentration, and AI insights.
          </p>
        </div>
      </header>

      <main className="px-6 py-6">
        <section className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Total Tenders"
            value={metricsLoading ? "..." : formatNumber(metrics?.total_tenders || 0)}
            sub={`+${metrics?.new_today || 0} today`}
            icon={FileSearch}
          />

          <MetricCard
            label="Interested"
            value={formatNumber(metrics?.interested || 0)}
            sub="watchlist movement"
            icon={Star}
          />

          <MetricCard
            label="Submitted"
            value={formatNumber(metrics?.submitted || 0)}
            sub="applications filed"
            icon={Send}
          />

          <MetricCard
            label="Win Rate"
            value={`${metrics?.win_rate || 0}%`}
            sub={`${metrics?.won || 0} won / ${metrics?.lost || 0} lost`}
            icon={Trophy}
          />
        </section>

        <section className="mb-6 grid gap-6 xl:grid-cols-[1fr_0.9fr]">
          <div className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-black text-[#111827]">
                  Tender Pipeline
                </h2>
                <p className="mt-1 text-sm text-[#6b7280]">
                  Current status distribution for your tender workflow.
                </p>
              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                <BarChart3 className="h-5 w-5" />
              </div>
            </div>

            <div className="space-y-4">
              <PipelineRow
                label="New"
                value={pipeline?.new || 0}
                total={pipelineTotal}
                tone="blue"
              />
              <PipelineRow
                label="Interested"
                value={pipeline?.interested || 0}
                total={pipelineTotal}
                tone="amber"
              />
              <PipelineRow
                label="Submitted"
                value={pipeline?.submitted || 0}
                total={pipelineTotal}
                tone="emerald"
              />
              <PipelineRow
                label="Won"
                value={pipeline?.won || 0}
                total={pipelineTotal}
                tone="green"
              />
              <PipelineRow
                label="Lost"
                value={pipeline?.lost || 0}
                total={pipelineTotal}
                tone="rose"
              />
            </div>
          </div>

          <div className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-black text-[#111827]">
                  Win/Loss Snapshot
                </h2>
                <p className="mt-1 text-sm text-[#6b7280]">
                  Decided tender outcomes.
                </p>
              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                <Target className="h-5 w-5" />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <MiniStat
                label="Won"
                value={winRateData?.won || 0}
                icon={Trophy}
              />

              <MiniStat
                label="Lost"
                value={winRateData?.lost || 0}
                icon={XCircle}
              />

              <MiniStat
                label="Rate"
                value={`${winRateData?.win_rate || 0}%`}
                icon={TrendingUp}
              />
            </div>

            <div className="mt-6 rounded-2xl border border-[#dedbd2] bg-white p-5">
              <p className="text-sm font-bold text-[#6b7280]">Decision Quality</p>
              <p className="mt-2 text-sm leading-6 text-[#374151]">
                Win rate becomes meaningful once enough tenders are marked as won or lost.
                Keep status updates consistent so management metrics stay reliable.
              </p>
            </div>
          </div>
        </section>

        <section className="mb-6 grid gap-6 xl:grid-cols-2">
          <DistributionPanel
            title="Tenders by Category"
            description="Which tender categories dominate your database."
            icon={PieChart}
            items={(categoryData || []).map((item) => ({
              label: item.category,
              count: item.count,
            }))}
            maxCount={topCategoryCount}
          />

          <DistributionPanel
            title="Top Departments"
            description="Departments or buyers appearing most often."
            icon={BriefcaseBusiness}
            items={(departmentData || []).map((item) => ({
              label: item.department,
              count: item.count,
            }))}
            maxCount={topDepartmentCount}
          />
        </section>

        <section className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
              <Sparkles className="h-5 w-5" />
            </div>

            <div>
              <h2 className="text-xl font-black text-[#111827]">AI Insights</h2>
              <p className="mt-1 text-sm text-[#6b7280]">
                Smart observations based on current tender and pipeline data.
              </p>
            </div>
          </div>

          {insightsData?.insights?.length ? (
            <div className="grid gap-4 xl:grid-cols-2">
              {insightsData.insights.map((insight, index) => (
                <InsightCard key={`${insight.message}-${index}`} insight={insight} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-[#dedbd2] bg-white p-8 text-center">
              <Lightbulb className="mx-auto h-8 w-8 text-blue-700" />
              <h3 className="mt-4 text-xl font-black text-[#111827]">
                No insights yet
              </h3>
              <p className="mt-2 text-sm text-[#6b7280]">
                Scrape tenders and update statuses to generate useful insights.
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function MetricCard({
  label,
  value,
  sub,
  icon: Icon,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ElementType;
}) {
  return (
    <article className="rounded-2xl border border-[#dedbd2] bg-[#f1eee6] p-5">
      <Icon className="h-5 w-5 text-blue-700" />

      <p className="mt-4 text-sm text-[#6b7280]">{label}</p>

      <p className="mt-1 text-4xl font-black text-[#111827]">{value}</p>

      <p className="mt-2 text-sm font-medium text-emerald-700">{sub}</p>
    </article>
  );
}

function PipelineRow({
  label,
  value,
  total,
  tone,
}: {
  label: string;
  value: number;
  total: number;
  tone: "blue" | "amber" | "emerald" | "green" | "rose";
}) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;

  const colorMap = {
    blue: "bg-blue-500",
    amber: "bg-amber-500",
    emerald: "bg-emerald-500",
    green: "bg-green-600",
    rose: "bg-rose-500",
  };

  return (
    <div className="rounded-2xl border border-[#dedbd2] bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-black text-[#111827]">{label}</p>
        <p className="text-sm font-bold text-[#6b7280]">
          {value} · {pct}%
        </p>
      </div>

      <div className="h-3 overflow-hidden rounded-full bg-[#ece8df]">
        <div
          className={`h-full rounded-full ${colorMap[tone]}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function MiniStat({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number | string;
  icon: React.ElementType;
}) {
  return (
    <div className="rounded-2xl border border-[#dedbd2] bg-white p-4">
      <Icon className="h-5 w-5 text-blue-700" />
      <p className="mt-4 text-sm text-[#6b7280]">{label}</p>
      <p className="mt-1 text-3xl font-black text-[#111827]">{value}</p>
    </div>
  );
}

function DistributionPanel({
  title,
  description,
  icon: Icon,
  items,
  maxCount,
}: {
  title: string;
  description: string;
  icon: React.ElementType;
  items: { label: string; count: number }[];
  maxCount: number;
}) {
  return (
    <section className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-black text-[#111827]">{title}</h2>
          <p className="mt-1 text-sm text-[#6b7280]">{description}</p>
        </div>

        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
          <Icon className="h-5 w-5" />
        </div>
      </div>

      {items.length ? (
        <div className="space-y-4">
          {items.slice(0, 8).map((item) => {
            const pct = maxCount > 0 ? Math.round((item.count / maxCount) * 100) : 0;

            return (
              <div key={item.label} className="rounded-2xl border border-[#dedbd2] bg-white p-4">
                <div className="mb-3 flex items-center justify-between gap-4">
                  <p className="truncate text-sm font-black text-[#111827]">
                    {item.label}
                  </p>
                  <p className="text-sm font-bold text-[#6b7280]">
                    {item.count}
                  </p>
                </div>

                <div className="h-3 overflow-hidden rounded-full bg-[#ece8df]">
                  <div
                    className="h-full rounded-full bg-blue-600"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#dedbd2] bg-white p-8 text-center">
          <Activity className="mx-auto h-7 w-7 text-blue-700" />
          <p className="mt-3 text-sm font-bold text-[#6b7280]">
            No data available yet.
          </p>
        </div>
      )}
    </section>
  );
}

function InsightCard({ insight }: { insight: Insight }) {
  const icon =
    insight.type === "warning"
      ? Bell
      : insight.type === "success"
        ? TrendingUp
        : Lightbulb;

  const Icon = icon;

  const tone =
    insight.type === "warning"
      ? "bg-amber-50 text-amber-700"
      : insight.type === "success"
        ? "bg-emerald-50 text-emerald-700"
        : "bg-blue-50 text-blue-700";

  return (
    <article className="rounded-2xl border border-[#dedbd2] bg-white p-5">
      <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${tone}`}>
        <Icon className="h-5 w-5" />
      </div>

      <p className="mt-4 text-xs font-black uppercase tracking-[0.16em] text-blue-700">
        {insight.type}
      </p>

      <p className="mt-2 text-sm leading-7 text-[#374151]">{insight.message}</p>
    </article>
  );
}

function formatNumber(value: number) {
  return Number(value || 0).toLocaleString("en-IN");
}