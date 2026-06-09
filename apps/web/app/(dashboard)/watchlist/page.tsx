"use client";
import { getTenderDepartmentLabel } from "@/lib/tenderDisplay";
import Link from "next/link";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  ExternalLink,
  FileSearch,
  IndianRupee,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";
import { tendersAPI } from "@/lib/api";
import { Tender } from "@/types";

export default function WatchlistPage() {
  const {
    data,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["watchlist-tenders"],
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

  const watchlistTenders = useMemo(() => {
    return allTenders.filter((tender) => {
      const status = tender.user_status || tender.my_status;
      return status === "interested";
    });
  }, [allTenders]);

  async function removeFromWatchlist(tenderId: string) {
    try {
      await tendersAPI.updateStatus(tenderId, "new", "");
      toast.success("Removed from watchlist");
      refetch();
    } catch {
      toast.error("Could not remove from watchlist");
    }
  }

  return (
    <div className="min-h-screen bg-[#fbfaf6]">
      <header className="sticky top-0 z-20 border-b border-[#dedbd2] bg-[#fbfaf6]/90 px-6 py-5 backdrop-blur">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-700">
            Saved Opportunities
          </p>

          <h1 className="text-3xl font-black text-[#111827]">Watchlist</h1>

          <p className="text-sm text-[#6b7280]">
            Tenders you marked as interested for deeper review.
          </p>
        </div>
      </header>

      <main className="px-6 py-6">
        <section className="mb-6 grid gap-4 md:grid-cols-3">
          <StatCard
            label="Watchlisted"
            value={watchlistTenders.length}
            sub="interested tenders"
          />

          <StatCard
            label="High Match"
            value={
              watchlistTenders.filter(
                (tender) => Number(tender.ai_match_score || 0) >= 70
              ).length
            }
            sub="AI score above 70"
          />

          <StatCard
            label="Needs Review"
            value={
              watchlistTenders.filter(
                (tender) => !tender.user_notes && !tender.my_notes
              ).length
            }
            sub="no notes added"
          />
        </section>

        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-36 animate-pulse rounded-2xl border border-[#d5d1c7] bg-[#f1eee6]"
              />
            ))}
          </div>
        ) : watchlistTenders.length === 0 ? (
          <EmptyWatchlist />
        ) : (
          <div className="space-y-4">
            {watchlistTenders.map((tender) => (
              <WatchlistCard
                key={tender.id}
                tender={tender}
                onRemove={() => removeFromWatchlist(tender.id)}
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

function EmptyWatchlist() {
  return (
    <div className="rounded-3xl border border-[#dedbd2] bg-white p-10 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
        <Star className="h-7 w-7" />
      </div>

      <h2 className="mt-5 text-2xl font-black text-[#111827]">
        No tenders in watchlist yet
      </h2>

      <p className="mx-auto mt-2 max-w-xl text-[#6b7280]">
        Open any tender, set its status to “interested”, and it will appear here
        for deeper review.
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

function WatchlistCard({
  tender,
  onRemove,
}: {
  tender: Tender;
  onRemove: () => void;
}) {
  const score = Number(tender.ai_match_score || 0);

  return (
    <article className="rounded-3xl border border-[#dedbd2] bg-[#fbfaf6] p-5 transition hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <Star className="h-6 w-6 fill-current" />
          </div>

          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge text={tender.category || tender.ai_category || "Other"} />
              <Badge text={tender.ai_risk_level || "low"} />
              <Badge text="interested" />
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

              <span className="flex items-center gap-1 font-bold text-blue-700">
                <Sparkles className="h-4 w-4" />
                AI Match {score}%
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

          <button
            onClick={onRemove}
            className="flex h-11 items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 text-sm font-bold text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-4 w-4" />
            Remove
          </button>
        </div>
      </div>
    </article>
  );
}

function Badge({ text }: { text: string }) {
  return (
    <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-extrabold text-blue-700">
      {text}
    </span>
  );
}

function formatMoney(value?: number | null) {
  if (!value) return "Budget not available";
  return `₹${Number(value).toLocaleString("en-IN")}`;
}