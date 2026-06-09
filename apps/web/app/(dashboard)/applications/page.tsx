"use client";
import { getTenderDepartmentLabel } from "@/lib/tenderDisplay";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileSearch,
  IndianRupee,
  Search,
  Trophy,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import { tendersAPI } from "@/lib/api";
import { Tender } from "@/types";

const tabs = ["All", "in_review", "submitted", "won", "lost"];

export default function ApplicationsPage() {
  const [activeTab, setActiveTab] = useState("All");
  const [keyword, setKeyword] = useState("");

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["applications-tenders"],
    queryFn: () =>
      tendersAPI
        .list({
          limit: 100,
          sort_by: "scraped_at",
        })
        .then((res) => res.data),
    staleTime: 30_000,
  });

  const allTenders: Tender[] = data?.data || [];

  const applicationTenders = useMemo(() => {
    return allTenders.filter((tender) => {
      const status = tender.user_status || tender.my_status;

      return ["in_review", "submitted", "won", "lost"].includes(status || "");
    });
  }, [allTenders]);

  const filteredTenders = useMemo(() => {
    return applicationTenders.filter((tender) => {
      const status = tender.user_status || tender.my_status;

      const matchesTab = activeTab === "All" || status === activeTab;

      const text = [
        tender.title,
        tender.department,
        tender.organization,
        tender.ai_summary,
        tender.category,
        tender.ai_category,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const matchesKeyword = keyword.trim()
        ? text.includes(keyword.trim().toLowerCase())
        : true;

      return matchesTab && matchesKeyword;
    });
  }, [applicationTenders, activeTab, keyword]);

  const stats = useMemo(() => {
    return {
      total: applicationTenders.length,
      inReview: applicationTenders.filter(
        (tender) => (tender.user_status || tender.my_status) === "in_review"
      ).length,
      submitted: applicationTenders.filter(
        (tender) => (tender.user_status || tender.my_status) === "submitted"
      ).length,
      won: applicationTenders.filter(
        (tender) => (tender.user_status || tender.my_status) === "won"
      ).length,
      lost: applicationTenders.filter(
        (tender) => (tender.user_status || tender.my_status) === "lost"
      ).length,
    };
  }, [applicationTenders]);

  async function updateApplicationStatus(tenderId: string, status: string) {
    try {
      await tendersAPI.updateStatus(tenderId, status, "");
      toast.success(`Moved to ${status}`);
      refetch();
    } catch {
      toast.error("Could not update application status");
    }
  }

  return (
    <div className="min-h-screen bg-[#fbfaf6]">
      <header className="sticky top-0 z-20 border-b border-[#dedbd2] bg-[#fbfaf6]/90 px-6 py-5 backdrop-blur">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-700">
              Tender Execution
            </p>

            <h1 className="mt-1 text-3xl font-black text-[#111827]">
              Applications
            </h1>

            <p className="mt-1 text-sm text-[#6b7280]">
              Track tenders that moved beyond discovery into review, submission, win, or loss.
            </p>
          </div>

          <div className="flex h-12 w-full items-center gap-2 rounded-xl border border-[#d5d1c7] bg-white px-4 xl:w-[380px]">
            <Search className="h-4 w-4 text-[#6b7280]" />
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Search applications..."
              className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-[#9ca3af]"
            />
          </div>
        </div>
      </header>

      <main className="px-6 py-6">
        <section className="mb-6 grid gap-4 md:grid-cols-5">
          <StatCard label="Total" value={stats.total} icon={BriefcaseBusiness} />
          <StatCard label="In Review" value={stats.inReview} icon={Clock3} />
          <StatCard label="Submitted" value={stats.submitted} icon={FileSearch} />
          <StatCard label="Won" value={stats.won} icon={Trophy} />
          <StatCard label="Lost" value={stats.lost} icon={XCircle} />
        </section>

        <section className="mb-6 rounded-2xl border border-[#dedbd2] bg-[#f1eee6] p-4">
          <div className="flex flex-wrap gap-3">
            {tabs.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`rounded-full border px-4 py-2 text-sm font-bold transition ${
                  activeTab === tab
                    ? "border-[#111827] bg-white text-[#111827]"
                    : "border-[#d5d1c7] bg-[#fbfaf6] text-[#374151] hover:bg-white"
                }`}
              >
                {formatTab(tab)}
              </button>
            ))}
          </div>
        </section>

        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-40 animate-pulse rounded-2xl border border-[#d5d1c7] bg-[#f1eee6]"
              />
            ))}
          </div>
        ) : filteredTenders.length === 0 ? (
          <EmptyApplications />
        ) : (
          <div className="space-y-4">
            {filteredTenders.map((tender) => (
              <ApplicationCard
                key={tender.id}
                tender={tender}
                onMove={updateApplicationStatus}
              />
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
  icon: Icon,
}: {
  label: string;
  value: number;
  icon: React.ElementType;
}) {
  return (
    <div className="rounded-2xl border border-[#dedbd2] bg-[#f1eee6] p-5">
      <Icon className="h-5 w-5 text-blue-700" />

      <p className="mt-4 text-sm text-[#6b7280]">{label}</p>

      <p className="mt-1 text-4xl font-black text-[#111827]">
        {value.toLocaleString("en-IN")}
      </p>
    </div>
  );
}

function EmptyApplications() {
  return (
    <div className="rounded-3xl border border-[#dedbd2] bg-white p-10 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
        <BriefcaseBusiness className="h-7 w-7" />
      </div>

      <h2 className="mt-5 text-2xl font-black text-[#111827]">
        No applications yet
      </h2>

      <p className="mx-auto mt-2 max-w-xl text-[#6b7280]">
        Open a tender and set its status to “in_review” or “submitted” to start tracking it here.
      </p>

      <Link
        href="/tenders"
        className="mt-6 inline-flex h-12 items-center rounded-xl bg-[#111827] px-6 text-sm font-extrabold text-white hover:bg-black"
      >
        Browse Tenders
      </Link>
    </div>
  );
}

function ApplicationCard({
  tender,
  onMove,
}: {
  tender: Tender;
  onMove: (tenderId: string, status: string) => void;
}) {
  const status = tender.user_status || tender.my_status || "new";
  const score = Number(tender.ai_match_score || 0);

  return (
    <article className="rounded-3xl border border-[#dedbd2] bg-[#fbfaf6] p-5 transition hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md">
      <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
        <div className="flex gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
            {status === "won" ? (
              <Trophy className="h-6 w-6" />
            ) : status === "lost" ? (
              <XCircle className="h-6 w-6" />
            ) : status === "submitted" ? (
              <CheckCircle2 className="h-6 w-6" />
            ) : (
              <BriefcaseBusiness className="h-6 w-6" />
            )}
          </div>

          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <StatusBadge status={status} />
              <Badge text={tender.category || tender.ai_category || "Other"} />
              <Badge text={`AI ${score}%`} />
            </div>

            <h2 className="text-xl font-black leading-snug text-[#111827]">
              {tender.title}
            </h2>

            <p className="mt-2 text-sm font-medium text-[#4b5563]">
              {getTenderDepartmentLabel(tender)} ·{" "}
              {tender.state || tender.location || "India"}
            </p>

            {tender.ai_summary && (
              <p className="mt-3 max-w-4xl text-sm leading-6 text-[#4b5563]">
                {tender.ai_summary}
              </p>
            )}

            {(tender.user_notes || tender.my_notes) && (
              <div className="mt-4 rounded-2xl border border-[#dedbd2] bg-white p-4">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#6b7280]">
                  Internal Notes
                </p>

                <p className="mt-2 text-sm leading-6 text-[#374151]">
                  {tender.user_notes || tender.my_notes}
                </p>
              </div>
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
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-3">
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

          {status !== "submitted" && (
            <button
              onClick={() => onMove(tender.id, "submitted")}
              className="flex h-11 items-center rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-sm font-bold text-emerald-700 hover:bg-emerald-100"
            >
              Mark Submitted
            </button>
          )}

          {status !== "won" && (
            <button
              onClick={() => onMove(tender.id, "won")}
              className="flex h-11 items-center rounded-xl border border-amber-200 bg-amber-50 px-4 text-sm font-bold text-amber-700 hover:bg-amber-100"
            >
              Mark Won
            </button>
          )}

          {status !== "lost" && (
            <button
              onClick={() => onMove(tender.id, "lost")}
              className="flex h-11 items-center rounded-xl border border-rose-200 bg-rose-50 px-4 text-sm font-bold text-rose-700 hover:bg-rose-100"
            >
              Mark Lost
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function StatusBadge({ status }: { status: string }) {
  const classes: Record<string, string> = {
    in_review: "bg-blue-50 text-blue-700",
    submitted: "bg-emerald-50 text-emerald-700",
    won: "bg-amber-50 text-amber-700",
    lost: "bg-rose-50 text-rose-700",
  };

  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-extrabold ${
        classes[status] || "bg-gray-100 text-gray-700"
      }`}
    >
      {formatTab(status)}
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

function formatTab(value: string) {
  if (value === "All") return "All";
  return value
    .split("_")
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
}

function formatMoney(value?: number | null) {
  if (!value) return "Budget not available";
  return `₹${Number(value).toLocaleString("en-IN")}`;
}