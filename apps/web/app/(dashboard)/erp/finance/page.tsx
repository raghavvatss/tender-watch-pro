"use client";
import { getTenderDepartmentLabel } from "@/lib/tenderDisplay";
import Link from "next/link";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowUpRight,
  Banknote,
  BriefcaseBusiness,
  CalendarDays,
  FileSearch,
  IndianRupee,
  Landmark,
  ReceiptText,
  ShieldCheck,
  WalletCards,
} from "lucide-react";
import { tendersAPI } from "@/lib/api";
import { Tender } from "@/types";

type FinanceRecord = {
  id: string;
  tenderId: string;
  title: string;
  department: string;
  status: string;
  deadline: string;
  budgetMax: number | null;
  emdAmount: number | null;
  tenderFee: number | null;
  risk: string;
};

export default function FinancePage() {
  const { data, isLoading } = useQuery({
    queryKey: ["finance-tenders"],
    queryFn: () =>
      tendersAPI
        .list({
          limit: 100,
          sort_by: "scraped_at",
        })
        .then((res) => res.data),
    staleTime: 30_000,
  });

  const tenders: Tender[] = data?.data || [];

  const financeRecords = useMemo<FinanceRecord[]>(() => {
    return tenders.map((tender) => ({
      id: tender.id,
      tenderId: tender.id,
      title: tender.title,
      department:
        getTenderDepartmentLabel(tender),
      status: tender.user_status || tender.my_status || "new",
      deadline: tender.deadline || "Not available",
      budgetMax: tender.budget_max || null,
      emdAmount: tender.emd_amount || null,
      tenderFee: null,
      risk: tender.ai_risk_level || "low",
    }));
  }, [tenders]);

  const activeFinanceRecords = useMemo(() => {
    return financeRecords.filter((record) =>
      ["interested", "in_review", "submitted", "won"].includes(record.status)
    );
  }, [financeRecords]);

  const stats = useMemo(() => {
    const totalTenderValue = activeFinanceRecords.reduce(
      (sum, record) => sum + Number(record.budgetMax || 0),
      0
    );

    const totalEmd = activeFinanceRecords.reduce(
      (sum, record) => sum + Number(record.emdAmount || 0),
      0
    );

    const submittedExposure = activeFinanceRecords
      .filter((record) => record.status === "submitted")
      .reduce((sum, record) => sum + Number(record.budgetMax || 0), 0);

    const wonValue = activeFinanceRecords
      .filter((record) => record.status === "won")
      .reduce((sum, record) => sum + Number(record.budgetMax || 0), 0);

    return {
      totalTenderValue,
      totalEmd,
      submittedExposure,
      wonValue,
      activeCount: activeFinanceRecords.length,
    };
  }, [activeFinanceRecords]);

  return (
    <div className="min-h-screen bg-[#fbfaf6]">
      <header className="sticky top-0 z-20 border-b border-[#dedbd2] bg-[#fbfaf6]/90 px-6 py-5 backdrop-blur">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-700">
              ERP / Finance
            </p>

            <h1 className="mt-1 text-3xl font-black text-[#111827]">
              Finance Tracker
            </h1>

            <p className="mt-1 text-sm text-[#6b7280]">
              Track EMD, tender value, bid exposure, and financial review status.
            </p>
          </div>

          <button className="flex h-12 w-fit items-center gap-2 rounded-xl bg-[#111827] px-5 text-sm font-extrabold text-white hover:bg-black">
            <ReceiptText className="h-4 w-4" />
            Add Finance Entry
          </button>
        </div>
      </header>

      <main className="px-6 py-6">
        <section className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Active Finance Items"
            value={stats.activeCount.toLocaleString("en-IN")}
            sub="watchlist/review/submitted/won"
            icon={WalletCards}
          />

          <StatCard
            label="Tender Value Tracked"
            value={formatMoney(stats.totalTenderValue)}
            sub="based on available budget"
            icon={IndianRupee}
          />

          <StatCard
            label="EMD Exposure"
            value={formatMoney(stats.totalEmd)}
            sub="available EMD amounts"
            icon={Landmark}
          />

          <StatCard
            label="Won Value"
            value={formatMoney(stats.wonValue)}
            sub="marked as won"
            icon={ShieldCheck}
          />
        </section>

        <section className="mb-6 grid gap-4 xl:grid-cols-3">
          <FinanceInsight
            title="Submitted Exposure"
            value={formatMoney(stats.submittedExposure)}
            description="Total estimated value of tenders currently marked as submitted."
            icon={BriefcaseBusiness}
          />

          <FinanceInsight
            title="Missing EMD Data"
            value={`${activeFinanceRecords.filter((record) => !record.emdAmount).length}`}
            description="These tenders need manual EMD/tender fee entry once document parsing is added."
            icon={AlertCircle}
          />

          <FinanceInsight
            title="Next Finance Upgrade"
            value="OCR + Docs"
            description="Later we will parse PDFs and extract EMD, fees, eligibility, and payment terms."
            icon={FileSearch}
          />
        </section>

        <section className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
          <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-xl font-black text-[#111827]">
                Finance Records
              </h2>

              <p className="mt-1 text-sm text-[#6b7280]">
                Tenders with interested, in-review, submitted, or won status are tracked here.
              </p>
            </div>

            <Link
              href="/tenders"
              className="flex h-11 w-fit items-center gap-2 rounded-xl border border-[#d5d1c7] bg-white px-4 text-sm font-bold text-[#111827] hover:bg-[#f7f5ef]"
            >
              Browse Tenders
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>

          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="h-28 animate-pulse rounded-2xl border border-[#d5d1c7] bg-[#fbfaf6]"
                />
              ))}
            </div>
          ) : activeFinanceRecords.length === 0 ? (
            <EmptyFinance />
          ) : (
            <div className="space-y-4">
              {activeFinanceRecords.map((record) => (
                <FinanceRecordCard key={record.id} record={record} />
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
  value: string;
  sub: string;
  icon: React.ElementType;
}) {
  return (
    <div className="rounded-2xl border border-[#dedbd2] bg-[#f1eee6] p-5">
      <Icon className="h-5 w-5 text-blue-700" />

      <p className="mt-4 text-sm text-[#6b7280]">{label}</p>

      <p className="mt-1 text-3xl font-black text-[#111827]">{value}</p>

      <p className="mt-2 text-sm font-medium text-emerald-700">{sub}</p>
    </div>
  );
}

function FinanceInsight({
  title,
  value,
  description,
  icon: Icon,
}: {
  title: string;
  value: string;
  description: string;
  icon: React.ElementType;
}) {
  return (
    <article className="rounded-3xl border border-[#dedbd2] bg-[#fbfaf6] p-5">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
        <Icon className="h-5 w-5" />
      </div>

      <p className="mt-4 text-sm font-bold text-[#6b7280]">{title}</p>

      <p className="mt-1 text-3xl font-black text-[#111827]">{value}</p>

      <p className="mt-3 text-sm leading-6 text-[#4b5563]">{description}</p>
    </article>
  );
}

function EmptyFinance() {
  return (
    <div className="rounded-3xl border border-[#dedbd2] bg-white p-10 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
        <WalletCards className="h-7 w-7" />
      </div>

      <h2 className="mt-5 text-2xl font-black text-[#111827]">
        No finance records yet
      </h2>

      <p className="mx-auto mt-2 max-w-xl text-[#6b7280]">
        Mark tenders as interested, in_review, submitted, or won to start
        tracking their financial exposure here.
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

function FinanceRecordCard({ record }: { record: FinanceRecord }) {
  return (
    <article className="rounded-2xl border border-[#dedbd2] bg-[#fbfaf6] p-5">
      <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
        <div className="flex gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
            <Banknote className="h-6 w-6" />
          </div>

          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge text={formatStatus(record.status)} />
              <Badge text={`Risk: ${record.risk}`} />
            </div>

            <h3 className="text-xl font-black leading-snug text-[#111827]">
              {record.title}
            </h3>

            <p className="mt-2 text-sm font-medium text-[#4b5563]">
              {record.department}
            </p>

            <div className="mt-4 grid gap-3 md:grid-cols-3">
              <MiniMetric
                label="Tender Value"
                value={formatMoney(record.budgetMax)}
              />

              <MiniMetric
                label="EMD Amount"
                value={formatMoney(record.emdAmount)}
              />

              <MiniMetric
                label="Tender Fee"
                value={
                  record.tenderFee ? formatMoney(record.tenderFee) : "Not added"
                }
              />
            </div>

            <p className="mt-4 flex items-center gap-2 text-sm text-[#6b7280]">
              <CalendarDays className="h-4 w-4" />
              Deadline: {record.deadline}
            </p>
          </div>
        </div>

        <Link
          href={`/tenders/${record.tenderId}`}
          className="flex h-11 shrink-0 items-center rounded-xl bg-[#111827] px-5 text-sm font-extrabold text-white hover:bg-black"
        >
          View Tender
        </Link>
      </div>
    </article>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[#dedbd2] bg-white p-4">
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#6b7280]">
        {label}
      </p>

      <p className="mt-2 text-lg font-black text-[#111827]">{value}</p>
    </div>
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
  if (!value) return "Not available";
  return `₹${Number(value).toLocaleString("en-IN")}`;
}

function formatStatus(value: string) {
  return value
    .split("_")
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
}