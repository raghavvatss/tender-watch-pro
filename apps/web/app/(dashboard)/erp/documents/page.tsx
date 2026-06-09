"use client";
import { getTenderDepartmentLabel } from "@/lib/tenderDisplay"
import Link from "next/link";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowUpRight,
  Download,
  ExternalLink,
  FileArchive,
  FileSearch,
  FileText,
  Folder,
  Link2,
  Plus,
  UploadCloud,
} from "lucide-react";
import { tendersAPI } from "@/lib/api";
import { Tender } from "@/types";

type DocumentRecord = {
  id: string;
  tenderId: string;
  tenderTitle: string;
  department: string;
  sourceLink: string | null;
  pdfUrl: string | null;
  status: "available" | "missing_pdf" | "source_only";
  category: string;
  aiRisk: string;
};

export default function DocumentsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["documents-tenders"],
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

  const documentRecords = useMemo<DocumentRecord[]>(() => {
    return tenders.map((tender) => {
      let status: DocumentRecord["status"] = "missing_pdf";

      if (tender.pdf_url) {
        status = "available";
      } else if (tender.link) {
        status = "source_only";
      }

      return {
        id: tender.id,
        tenderId: tender.id,
        tenderTitle: tender.title,
        department:
          getTenderDepartmentLabel(tender)
        sourceLink: tender.link || null,
        pdfUrl: tender.pdf_url || null,
        status,
        category: tender.category || tender.ai_category || "Other",
        aiRisk: tender.ai_risk_level || "low",
      };
    });
  }, [tenders]);

  const stats = useMemo(() => {
    return {
      total: documentRecords.length,
      pdfAvailable: documentRecords.filter(
        (record) => record.status === "available"
      ).length,
      sourceOnly: documentRecords.filter(
        (record) => record.status === "source_only"
      ).length,
      missingPdf: documentRecords.filter(
        (record) => record.status === "missing_pdf"
      ).length,
    };
  }, [documentRecords]);

  return (
    <div className="min-h-screen bg-[#fbfaf6]">
      <header className="sticky top-0 z-20 border-b border-[#dedbd2] bg-[#fbfaf6]/90 px-6 py-5 backdrop-blur">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-700">
              ERP / Documents
            </p>

            <h1 className="mt-1 text-3xl font-black text-[#111827]">
              Document Center
            </h1>

            <p className="mt-1 text-sm text-[#6b7280]">
              Track tender source links, PDFs, supporting documents, and future uploads.
            </p>
          </div>

          <button className="flex h-12 w-fit items-center gap-2 rounded-xl bg-[#111827] px-5 text-sm font-extrabold text-white hover:bg-black">
            <UploadCloud className="h-4 w-4" />
            Upload Document
          </button>
        </div>
      </header>

      <main className="px-6 py-6">
        <section className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Tracked Tenders"
            value={stats.total}
            sub="document records"
            icon={Folder}
          />

          <StatCard
            label="PDF Available"
            value={stats.pdfAvailable}
            sub="direct PDFs found"
            icon={FileText}
          />

          <StatCard
            label="Source Only"
            value={stats.sourceOnly}
            sub="portal link available"
            icon={Link2}
          />

          <StatCard
            label="Missing PDF"
            value={stats.missingPdf}
            sub="needs manual upload/OCR"
            icon={AlertCircle}
          />
        </section>

        <section className="mb-6 grid gap-4 xl:grid-cols-3">
          <DocumentInsight
            title="Source Links"
            value={`${stats.sourceOnly}`}
            description="These tenders have official portal links. Open the source portal to download bid documents manually."
            icon={ExternalLink}
          />

          <DocumentInsight
            title="OCR Ready Later"
            value="Phase 2"
            description="Next upgrade can parse PDFs to extract EMD, eligibility, deadlines, and required documents."
            icon={FileSearch}
          />

          <DocumentInsight
            title="Upload Workflow"
            value="Planned"
            description="Manual uploads will later connect to application records and tender document checklists."
            icon={UploadCloud}
          />
        </section>

        <section className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
          <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-xl font-black text-[#111827]">
                Tender Documents
              </h2>

              <p className="mt-1 text-sm text-[#6b7280]">
                Every scraped tender appears here with available document/source status.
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
          ) : documentRecords.length === 0 ? (
            <EmptyDocuments />
          ) : (
            <div className="space-y-4">
              {documentRecords.map((record) => (
                <DocumentCard key={record.id} record={record} />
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

function DocumentInsight({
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

function EmptyDocuments() {
  return (
    <div className="rounded-3xl border border-[#dedbd2] bg-white p-10 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
        <FileArchive className="h-7 w-7" />
      </div>

      <h2 className="mt-5 text-2xl font-black text-[#111827]">
        No documents yet
      </h2>

      <p className="mx-auto mt-2 max-w-xl text-[#6b7280]">
        Scrape tenders first. Once tenders are in the system, their source links
        and document status will appear here.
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

function DocumentCard({ record }: { record: DocumentRecord }) {
  return (
    <article className="rounded-2xl border border-[#dedbd2] bg-[#fbfaf6] p-5">
      <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
        <div className="flex gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
            {record.pdfUrl ? (
              <FileText className="h-6 w-6" />
            ) : (
              <FileSearch className="h-6 w-6" />
            )}
          </div>

          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <StatusBadge status={record.status} />
              <Badge text={record.category} />
              <Badge text={`Risk: ${record.aiRisk}`} />
            </div>

            <h3 className="text-xl font-black leading-snug text-[#111827]">
              {record.tenderTitle}
            </h3>

            <p className="mt-2 text-sm font-medium text-[#4b5563]">
              {record.department}
            </p>

            <div className="mt-4 grid gap-3 md:grid-cols-3">
              <MiniMetric
                label="Source Link"
                value={record.sourceLink ? "Available" : "Missing"}
              />

              <MiniMetric
                label="PDF"
                value={record.pdfUrl ? "Available" : "Not captured"}
              />

              <MiniMetric
                label="Upload Status"
                value="Manual upload pending"
              />
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-3">
          {record.sourceLink && (
            <a
              href={record.sourceLink}
              target="_blank"
              rel="noreferrer"
              className="flex h-11 items-center gap-2 rounded-xl border border-[#d5d1c7] bg-white px-4 text-sm font-bold text-[#111827] hover:bg-[#f7f5ef]"
            >
              Source
              <ExternalLink className="h-4 w-4" />
            </a>
          )}

          {record.pdfUrl && (
            <a
              href={record.pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="flex h-11 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-sm font-bold text-emerald-700 hover:bg-emerald-100"
            >
              PDF
              <Download className="h-4 w-4" />
            </a>
          )}

          <Link
            href={`/tenders/${record.tenderId}`}
            className="flex h-11 items-center rounded-xl bg-[#111827] px-5 text-sm font-extrabold text-white hover:bg-black"
          >
            View Tender
          </Link>

          <button className="flex h-11 items-center gap-2 rounded-xl border border-[#d5d1c7] bg-white px-4 text-sm font-bold text-[#111827] hover:bg-[#f7f5ef]">
            <Plus className="h-4 w-4" />
            Add File
          </button>
        </div>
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

function StatusBadge({ status }: { status: DocumentRecord["status"] }) {
  const labelMap = {
    available: "PDF Available",
    source_only: "Source Only",
    missing_pdf: "Missing PDF",
  };

  const classMap = {
    available: "bg-emerald-50 text-emerald-700",
    source_only: "bg-blue-50 text-blue-700",
    missing_pdf: "bg-amber-50 text-amber-700",
  };

  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-extrabold ${classMap[status]}`}
    >
      {labelMap[status]}
    </span>
  );
}

function Badge({ text }: { text: string }) {
  return (
    <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-extrabold text-gray-700">
      {text}
    </span>
  );
}