"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  ExternalLink,
  FileSearch,
  IndianRupee,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import toast from "react-hot-toast";
import { scraperAPI, tendersAPI } from "@/lib/api";
import { Tender } from "@/types";

const categoryFilters = [
  "All",
  "Electrical",
  "Civil / Construction",
  "IT / Software",
  "Manpower Outsourcing",
  "Facility Management",
  "Other",
];

const sourceFilters = ["all", "cppp", "gem", "eprocure", "manual"];

export default function TendersPage() {
  const [keyword, setKeyword] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [sortBy, setSortBy] = useState("scraped_at");

  const [selectedSource, setSelectedSource] = useState("all");
  const [scrapeSource, setScrapeSource] = useState("cppp");
  const [scrapeLimit, setScrapeLimit] = useState(25);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["tenders-page", keyword, activeCategory, sortBy],
    queryFn: () =>
      tendersAPI
        .list({
          keyword: keyword || undefined,
          category: activeCategory === "All" ? undefined : activeCategory,
          sort_by: sortBy,
          limit: 100,
        })
        .then((res) => res.data),
    staleTime: 30_000,
  });

  const tenders: Tender[] = data?.data || [];

  const visibleTenders = useMemo(() => {
    return tenders.filter((tender) => {
      if (selectedSource === "all") return true;
      return tender.source === selectedSource;
    });
  }, [tenders, selectedSource]);

  const scrapeMutation = useMutation({
    mutationFn: async () => {
      const response = await scraperAPI.run(scrapeSource, scrapeLimit);
      return response.data;
    },

    onSuccess: (result) => {
      toast.success(
        `Scrape done: ${result.created || 0} created, ${
          result.updated || 0
        } updated`
      );

      refetch();
    },

    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || "Scraper failed");
    },
  });

  const stats = useMemo(() => {
    const highMatch = visibleTenders.filter(
      (tender) => Number(tender.ai_match_score || 0) >= 70
    ).length;

    const urgent = visibleTenders.filter((tender) => {
      const deadlineText = tender.deadline || "";
      return (
        deadlineText.toLowerCase().includes("may") ||
        deadlineText.toLowerCase().includes("jun")
      );
    }).length;

    return {
      total: visibleTenders.length,
      highMatch,
      urgent,
    };
  }, [visibleTenders]);

  async function handleSeed() {
    try {
      const response = await tendersAPI.seedTest();

      toast.success(
        `Seed completed. Created ${response.data.created}, skipped ${response.data.skipped_existing}`
      );

      refetch();
    } catch {
      toast.error("Could not seed tenders");
    }
  }

  return (
    <div className="min-h-screen bg-[#fbfaf6]">
      <header className="sticky top-0 z-20 border-b border-[#dedbd2] bg-[#fbfaf6]/90 px-6 py-5 backdrop-blur">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-700">
              Tender Discovery
            </p>

            <h1 className="mt-1 text-3xl font-black text-[#111827]">
              Live Tenders
            </h1>

            <p className="mt-1 text-sm text-[#6b7280]">
              Browse scraped government tenders, AI summaries, match scores, and deadlines.
            </p>
          </div>

          <div className="flex w-full flex-col gap-3 xl:w-auto xl:flex-row">
            <div className="flex h-12 w-full items-center gap-2 rounded-xl border border-[#d5d1c7] bg-white px-4 xl:w-[340px]">
              <Search className="h-4 w-4 text-[#6b7280]" />

              <input
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Search title, department, AI summary..."
                className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-[#9ca3af]"
              />
            </div>

            <select
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
              className="h-12 w-full rounded-xl border border-[#d5d1c7] bg-white px-4 text-sm font-bold text-[#111827] outline-none xl:w-[180px]"
            >
              <option value="scraped_at">Latest Scraped</option>
              <option value="deadline">Deadline</option>
              <option value="budget_max">Budget</option>
            </select>

            <button
              onClick={handleSeed}
              className="h-12 w-full rounded-xl border border-[#d5d1c7] bg-white px-5 text-sm font-extrabold text-[#111827] hover:bg-[#f7f5ef] xl:w-auto"
            >
              Seed Test
            </button>
          </div>
        </div>
      </header>

      <main className="px-6 py-6">
        <section className="mb-6 rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-700">
                Tender Search & Scraping
              </p>

              <h2 className="mt-1 text-2xl font-black text-[#111827]">
                Search across scraped government tenders
              </h2>

              <p className="mt-1 text-sm text-[#6b7280]">
                Search tenders, filter by source, and run scraper jobs from one place.
              </p>
            </div>

            <div className="flex flex-col gap-3 md:flex-row">
              <select
                value={scrapeSource}
                onChange={(event) => setScrapeSource(event.target.value)}
                className="h-12 rounded-xl border border-[#d5d1c7] bg-white px-4 text-sm font-bold text-[#111827] outline-none"
              >
                <option value="cppp">CPPP</option>
                <option value="gem">GeM - planned</option>
                <option value="eprocure">State eProcure - planned</option>
              </select>

              <select
                value={scrapeLimit}
                onChange={(event) => setScrapeLimit(Number(event.target.value))}
                className="h-12 rounded-xl border border-[#d5d1c7] bg-white px-4 text-sm font-bold text-[#111827] outline-none"
              >
                <option value={10}>10 tenders</option>
                <option value={25}>25 tenders</option>
                <option value={50}>50 tenders</option>
                <option value={100}>100 tenders</option>
              </select>

              <button
                onClick={() => scrapeMutation.mutate()}
                disabled={scrapeMutation.isPending}
                className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#111827] px-5 text-sm font-extrabold text-white hover:bg-black disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-4 w-4 ${
                    scrapeMutation.isPending ? "animate-spin" : ""
                  }`}
                />
                {scrapeMutation.isPending ? "Scraping..." : "Run Scraper"}
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            {sourceFilters.map((source) => (
              <button
                key={source}
                onClick={() => setSelectedSource(source)}
                className={`rounded-full border px-4 py-2 text-sm font-bold transition ${
                  selectedSource === source
                    ? "border-[#111827] bg-white text-[#111827]"
                    : "border-[#d5d1c7] bg-[#fbfaf6] text-[#374151] hover:bg-white"
                }`}
              >
                {source === "all" ? "All Sources" : source.toUpperCase()}
              </button>
            ))}
          </div>
        </section>

        <section className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <StatCard
            label="Total Tenders"
            value={stats.total}
            sub="available in current view"
          />

          <StatCard
            label="High Match"
            value={stats.highMatch}
            sub="AI score above 70"
          />

          <StatCard
            label="Urgent"
            value={stats.urgent}
            sub="deadline-sensitive tenders"
          />
        </section>

        <section className="mb-6 rounded-2xl border border-[#dedbd2] bg-[#f1eee6] p-4">
          <div className="mb-4 flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#374151]" />
            <p className="text-sm font-extrabold text-[#111827]">Filters</p>
          </div>

          <div className="flex flex-wrap gap-3">
            {categoryFilters.map((category) => (
              <button
                key={category}
                onClick={() => setActiveCategory(category)}
                className={`rounded-full border px-4 py-2 text-sm font-bold transition ${
                  activeCategory === category
                    ? "border-[#111827] bg-white text-[#111827]"
                    : "border-[#d5d1c7] bg-[#fbfaf6] text-[#374151] hover:bg-white"
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        </section>

        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-36 animate-pulse rounded-2xl border border-[#d5d1c7] bg-[#f1eee6]"
              />
            ))}
          </div>
        ) : visibleTenders.length === 0 ? (
          <div className="rounded-3xl border border-[#dedbd2] bg-white p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
              <FileSearch className="h-6 w-6" />
            </div>

            <h2 className="mt-5 text-2xl font-black text-[#111827]">
              No tenders found
            </h2>

            <p className="mt-2 text-[#6b7280]">
              Run scraper from this page, change source filter, or seed test tenders.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleTenders.map((tender) => (
              <TenderCard key={tender.id} tender={tender} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: number;
  sub: string;
}) {
  return (
    <div className="rounded-2xl border border-[#dedbd2] bg-[#f1eee6] p-5">
      <p className="text-sm text-[#6b7280]">{label}</p>

      <p className="mt-2 text-4xl font-black text-[#111827]">
        {value.toLocaleString("en-IN")}
      </p>

      <p className="mt-1 text-sm font-medium text-emerald-700">{sub}</p>
    </div>
  );
}

function TenderCard({ tender }: { tender: Tender }) {
  const score = Number(tender.ai_match_score || 0);

  return (
    <article className="rounded-3xl border border-[#dedbd2] bg-[#fbfaf6] p-5 transition hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
            <FileSearch className="h-6 w-6" />
          </div>

          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge text={tender.source?.toUpperCase() || "SOURCE"} tone="gray" />
              <Badge text={tender.category || tender.ai_category || "Other"} tone="blue" />
              <Badge
                text={tender.ai_risk_level || "low"}
                tone={tender.ai_risk_level === "high" ? "red" : "green"}
              />
              <Badge text={tender.user_status || tender.my_status || "new"} tone="gray" />
            </div>

            <h2 className="text-xl font-black leading-snug text-[#111827]">
              {tender.title}
            </h2>

            <p className="mt-2 text-sm font-medium text-[#4b5563]">
              {tender.department ||
                  tender.organization ||
                  sourceLabel(tender.source) ||
                  "Department not available"}{" "}
                · {tender.state || tender.location || "India"}
            </p>

            {tender.ai_summary && (
              <p className="mt-3 max-w-4xl text-sm leading-6 text-[#4b5563]">
                {tender.ai_summary}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-[#6b7280]">
              <span className="flex items-center gap-1">
                <CalendarDays className="h-4 w-4" />
                {tender.deadline || "No deadline"}
              </span>

              <span className="flex items-center gap-1">
                <IndianRupee className="h-4 w-4" />
                {formatMoney(tender.budget_max)}
              </span>

              <span className="flex items-center gap-1 font-bold text-blue-700">
                <Sparkles className="h-4 w-4" />
                AI Match {score}%
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 gap-3">
          {tender.link && (
            <a
              href={tender.link}
              target="_blank"
              rel="noreferrer"
              className="flex h-11 items-center gap-2 rounded-xl border border-[#d5d1c7] bg-white px-4 text-sm font-bold text-[#111827] hover:bg-[#f7f5ef]"
            >
              Source
              <ExternalLink className="h-4 w-4" />
            </a>
          )}

          <Link
            href={`/tenders/${tender.id}`}
            className="flex h-11 items-center rounded-xl bg-[#111827] px-5 text-sm font-extrabold text-white hover:bg-black"
          >
            View Details
          </Link>
        </div>
      </div>
    </article>
  );
}

function Badge({
  text,
  tone,
}: {
  text: string;
  tone: "blue" | "green" | "red" | "gray";
}) {
  const classes = {
    blue: "bg-blue-50 text-blue-700",
    green: "bg-emerald-50 text-emerald-700",
    red: "bg-rose-50 text-rose-700",
    gray: "bg-gray-100 text-gray-700",
  };

  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-extrabold ${classes[tone]}`}
    >
      {text}
    </span>
  );
}

function formatMoney(value?: number | null) {
  if (!value) return "Budget not available";
  return `₹${Number(value).toLocaleString("en-IN")}`;
}
function sourceLabel(source?: string | null) {
  if (!source) return null;

  const value = source.toLowerCase();

  if (value === "gem") return "Government e-Marketplace";
  if (value === "cppp") return "Central Public Procurement Portal";
  if (value === "eprocure") return "State eProcure Portal";

  return source.toUpperCase();
}