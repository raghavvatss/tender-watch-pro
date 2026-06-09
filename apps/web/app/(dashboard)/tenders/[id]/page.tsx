"use client";
import { getTenderDepartmentLabel } from "@/lib/tenderDisplay";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarDays,
  ExternalLink,
  FileSearch,
  IndianRupee,
  MapPin,
  Save,
  Sparkles,
} from "lucide-react";
import toast from "react-hot-toast";
import { tendersAPI } from "@/lib/api";
import { Tender } from "@/types";

const statusOptions = [
  "new",
  "interested",
  "not_interested",
  "in_review",
  "submitted",
  "won",
  "lost",
];

export default function TenderDetailPage() {
  const params = useParams();
  const tenderId = params.id as string;

  const [status, setStatus] = useState("new");
  const [notes, setNotes] = useState("");

  const { data: tender, isLoading, refetch } = useQuery<Tender>({
    queryKey: ["tender-detail", tenderId],
    queryFn: () => tendersAPI.get(tenderId).then((res) => res.data),
    enabled: Boolean(tenderId),
  });

  useEffect(() => {
    if (tender) {
      setStatus(tender.user_status || tender.my_status || "new");
      setNotes(tender.user_notes || tender.my_notes || "");
    }
  }, [tender]);

  async function handleSaveStatus() {
    try {
      await tendersAPI.updateStatus(tenderId, status, notes);
      toast.success("Tender status updated");
      refetch();
    } catch {
      toast.error("Could not update tender status");
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#fbfaf6] p-6">
        <div className="h-96 animate-pulse rounded-3xl border border-[#dedbd2] bg-[#f1eee6]" />
      </div>
    );
  }

  if (!tender) {
    return (
      <div className="min-h-screen bg-[#fbfaf6] p-6">
        <h1 className="text-3xl font-black text-[#111827]">Tender not found</h1>
        <Link href="/tenders" className="mt-4 inline-flex text-blue-700">
          Back to tenders
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fbfaf6]">
      <header className="border-b border-[#dedbd2] bg-[#fbfaf6] px-6 py-5">
        <Link
          href="/tenders"
          className="inline-flex items-center gap-2 text-sm font-bold text-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Tenders
        </Link>

        <div className="mt-5 flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-700">
              Tender Detail
            </p>

            <h1 className="mt-2 max-w-5xl text-4xl font-black leading-tight text-[#111827]">
              {tender.title}
            </h1>

            <p className="mt-3 text-[#4b5563]">
              {getTenderDepartmentLabel(tender)} ·{" "}
              {tender.state || tender.location || "India"}
            </p>
          </div>

          {tender.link && (
            <a
              href={tender.link}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#111827] px-5 text-sm font-extrabold text-white hover:bg-black"
            >
              Open Source Portal
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
        </div>
      </header>

      <main className="grid gap-6 px-6 py-6 xl:grid-cols-[1fr_360px]">
        <section className="space-y-6">
          <div className="grid gap-4 md:grid-cols-4">
            <InfoCard icon={CalendarDays} label="Deadline" value={tender.deadline || "Not available"} />
            <InfoCard icon={MapPin} label="Location" value={tender.state || tender.location || "India"} />
            <InfoCard icon={IndianRupee} label="Budget Max" value={formatMoney(tender.budget_max)} />
            <InfoCard icon={Sparkles} label="AI Match" value={`${tender.ai_match_score ?? "N/A"}%`} />
          </div>

          <Panel title="AI Summary">
            <p className="leading-8 text-[#374151]">
              {tender.ai_summary || "AI summary is not available for this tender yet."}
            </p>
          </Panel>

          <Panel title="Who Should Apply">
            <p className="leading-8 text-[#374151]">
              {tender.ai_who_should_apply ||
                "Relevant vendors should review the tender requirements before applying."}
            </p>
          </Panel>

          <Panel title="Tender Description">
            <p className="leading-8 text-[#374151]">
              {tender.description || "No detailed description available."}
            </p>
          </Panel>

          <Panel title="Eligibility">
            <p className="leading-8 text-[#374151]">
              {tender.eligibility || "Eligibility details are not available. Please check the source portal."}
            </p>
          </Panel>
        </section>

        <aside className="space-y-6">
          <section className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                <FileSearch className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-black text-[#111827]">Tender Status</h2>
                <p className="text-sm text-[#6b7280]">Track internal progress</p>
              </div>
            </div>

            <div className="mt-5">
              <label className="mb-2 block text-sm font-bold text-[#374151]">
                Status
              </label>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                className="h-12 w-full rounded-xl border border-[#d5d1c7] bg-white px-4 text-sm font-bold outline-none"
              >
                {statusOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-5">
              <label className="mb-2 block text-sm font-bold text-[#374151]">
                Notes
              </label>
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={6}
                placeholder="Add internal notes..."
                className="w-full rounded-xl border border-[#d5d1c7] bg-white px-4 py-3 text-sm font-medium outline-none"
              />
            </div>

            <button
              onClick={handleSaveStatus}
              className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#111827] text-sm font-extrabold text-white hover:bg-black"
            >
              <Save className="h-4 w-4" />
              Save Status
            </button>
          </section>

          <section className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
            <h2 className="text-lg font-black text-[#111827]">AI Classification</h2>

            <div className="mt-4 space-y-3">
              <MiniRow label="Category" value={tender.ai_category || tender.category || "Other"} />
              <MiniRow label="Risk" value={tender.ai_risk_level || "low"} />
              <MiniRow label="Source" value={tender.source || "unknown"} />
              <MiniRow label="Reference" value={tender.source_tender_id || "Not available"} />
            </div>

            {tender.ai_keywords?.length ? (
              <div className="mt-5">
                <p className="mb-2 text-sm font-bold text-[#374151]">Keywords</p>
                <div className="flex flex-wrap gap-2">
                  {tender.ai_keywords.map((keyword) => (
                    <span
                      key={keyword}
                      className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700"
                    >
                      {keyword}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        </aside>
      </main>
    </div>
  );
}

function InfoCard({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-[#dedbd2] bg-[#f1eee6] p-5">
      <Icon className="h-5 w-5 text-blue-700" />
      <p className="mt-4 text-sm text-[#6b7280]">{label}</p>
      <p className="mt-1 text-lg font-black text-[#111827]">{value}</p>
    </div>
  );
}

function Panel({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-[#dedbd2] bg-[#fbfaf6] p-6">
      <h2 className="text-2xl font-black text-[#111827]">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function MiniRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-xl border border-[#dedbd2] bg-white px-4 py-3">
      <p className="text-sm font-bold text-[#6b7280]">{label}</p>
      <p className="text-right text-sm font-black text-[#111827]">{value}</p>
    </div>
  );
}

function formatMoney(value?: number | null) {
  if (!value) return "Not available";
  return `₹${Number(value).toLocaleString("en-IN")}`;
}