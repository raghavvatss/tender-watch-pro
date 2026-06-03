"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  FileSearch,
  PlayCircle,
  RefreshCw,
  Server,
  ShieldCheck,
  TableProperties,
} from "lucide-react";
import toast from "react-hot-toast";
import { scraperAPI, systemAPI } from "@/lib/api";

type ScraperSource = {
  key: string;
  name: string;
  status: string;
  description: string;
};

type ScraperResult = {
  message: string;
  requested_by: string;
  source: string;
  source_url: string;
  found: number;
  created: number;
  updated: number;
  skipped: number;
  errors: string[];
};

export default function AdminPage() {
  const queryClient = useQueryClient();

  const [limit, setLimit] = useState(25);
  const [lastScrapeResult, setLastScrapeResult] =
    useState<ScraperResult | null>(null);

  const { data: healthData, isLoading: healthLoading } = useQuery({
    queryKey: ["system-health"],
    queryFn: () => systemAPI.health().then((res) => res.data),
    staleTime: 20_000,
    retry: 1,
  });

  const { data: dbTestData, isLoading: dbTestLoading } = useQuery({
    queryKey: ["db-test"],
    queryFn: () => systemAPI.dbTest().then((res) => res.data),
    staleTime: 20_000,
    retry: 1,
  });

  const { data: dbTablesData, isLoading: dbTablesLoading } = useQuery({
    queryKey: ["db-tables"],
    queryFn: () => systemAPI.dbTables().then((res) => res.data),
    staleTime: 20_000,
    retry: 1,
  });

  const { data: sourcesData, isLoading: sourcesLoading } = useQuery<{
    sources: ScraperSource[];
  }>({
    queryKey: ["scraper-sources"],
    queryFn: () => scraperAPI.sources().then((res) => res.data),
    staleTime: 30_000,
    retry: 1,
  });

  const scrapeMutation = useMutation({
    mutationFn: () => scraperAPI.scrapeCpppLatest(limit).then((res) => res.data),
    onSuccess: async (data: ScraperResult) => {
      setLastScrapeResult(data);

      toast.success(
        `Scrape done: ${data.created} created, ${data.updated} updated`
      );

      await queryClient.invalidateQueries({ queryKey: ["tenders-page"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-tenders"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-metrics"] });
      await queryClient.invalidateQueries({ queryKey: ["analytics-dashboard"] });
      await queryClient.invalidateQueries({ queryKey: ["analytics-pipeline"] });
      await queryClient.invalidateQueries({ queryKey: ["analytics-category"] });
      await queryClient.invalidateQueries({ queryKey: ["analytics-department"] });
      await queryClient.invalidateQueries({ queryKey: ["analytics-insights"] });
    },
    onError: (error: any) => {
      const message =
        error?.response?.data?.detail ||
        "Scraper failed. Check backend terminal logs.";
      toast.error(message);
    },
  });

  return (
    <div className="min-h-screen bg-[#fbfaf6]">
      <header className="sticky top-0 z-20 border-b border-[#dedbd2] bg-[#fbfaf6]/90 px-6 py-5 backdrop-blur">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-700">
              Admin Control Center
            </p>

            <h1 className="mt-1 text-3xl font-black text-[#111827]">
              System & Scraper Admin
            </h1>

            <p className="mt-1 text-sm text-[#6b7280]">
              Monitor backend health, database tables, and run tender scraper jobs.
            </p>
          </div>

          <button
            onClick={() => {
              queryClient.invalidateQueries();
              toast.success("Refreshing admin data");
            }}
            className="flex h-12 w-fit items-center gap-2 rounded-xl border border-[#d5d1c7] bg-white px-5 text-sm font-extrabold text-[#111827] hover:bg-[#f7f5ef]"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>
      </header>

      <main className="px-6 py-6">
        <section className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <HealthCard
            label="Backend API"
            value={healthLoading ? "Checking..." : "Online"}
            sub={healthData?.status || "Health route active"}
            icon={Server}
            ok={!healthLoading && Boolean(healthData)}
          />

          <HealthCard
            label="Database"
            value={dbTestLoading ? "Checking..." : "Connected"}
            sub={dbTestData?.database || "PostgreSQL"}
            icon={Database}
            ok={!dbTestLoading && Boolean(dbTestData)}
          />

          <HealthCard
            label="Tables"
            value={dbTablesLoading ? "Checking..." : `${dbTablesData?.count || 0}`}
            sub="created tables"
            icon={TableProperties}
            ok={!dbTablesLoading && Number(dbTablesData?.count || 0) > 0}
          />

          <HealthCard
            label="Auth"
            value="Protected"
            sub="JWT routes enabled"
            icon={ShieldCheck}
            ok
          />
        </section>

        <section className="mb-6 grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
          <div className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-[#111827]">
                  Run CPPP Scraper
                </h2>

                <p className="mt-1 text-sm leading-6 text-[#6b7280]">
                  This fetches latest CPPP tenders, applies AI-style analysis,
                  and saves/updates tenders in PostgreSQL.
                </p>
              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                <FileSearch className="h-5 w-5" />
              </div>
            </div>

            <div className="mt-6">
              <label className="mb-2 block text-sm font-bold text-[#374151]">
                Scrape Limit
              </label>

              <select
                value={limit}
                onChange={(event) => setLimit(Number(event.target.value))}
                className="h-12 w-full rounded-xl border border-[#d5d1c7] bg-white px-4 text-sm font-bold text-[#111827] outline-none"
              >
                <option value={10}>10 tenders</option>
                <option value={25}>25 tenders</option>
                <option value={50}>50 tenders</option>
                <option value={100}>100 tenders</option>
              </select>
            </div>

            <button
              onClick={() => scrapeMutation.mutate()}
              disabled={scrapeMutation.isPending}
              className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#111827] px-5 text-sm font-extrabold text-white hover:bg-black disabled:cursor-not-allowed disabled:opacity-60"
            >
              {scrapeMutation.isPending ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Scraping CPPP...
                </>
              ) : (
                <>
                  <PlayCircle className="h-4 w-4" />
                  Run CPPP Scraper
                </>
              )}
            </button>

            <div className="mt-5 rounded-2xl border border-[#dedbd2] bg-white p-4">
              <p className="text-xs font-black uppercase tracking-[0.16em] text-[#6b7280]">
                Safety Note
              </p>

              <p className="mt-2 text-sm leading-6 text-[#374151]">
                The scraper uses idempotent update logic, so running it again
                should update existing tenders instead of blindly duplicating records.
              </p>
            </div>
          </div>

          <div className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-black text-[#111827]">
                  Scraper Sources
                </h2>

                <p className="mt-1 text-sm text-[#6b7280]">
                  Available tender ingestion sources.
                </p>
              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                <Activity className="h-5 w-5" />
              </div>
            </div>

            {sourcesLoading ? (
              <div className="h-28 animate-pulse rounded-2xl border border-[#dedbd2] bg-white" />
            ) : sourcesData?.sources?.length ? (
              <div className="space-y-4">
                {sourcesData.sources.map((source) => (
                  <SourceCard key={source.key} source={source} />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#dedbd2] bg-white p-8 text-center">
                <AlertTriangle className="mx-auto h-7 w-7 text-amber-600" />
                <p className="mt-3 text-sm font-bold text-[#6b7280]">
                  No scraper sources found.
                </p>
              </div>
            )}
          </div>
        </section>

        <section className="mb-6 rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
          <div className="mb-5">
            <h2 className="text-xl font-black text-[#111827]">
              Last Scrape Result
            </h2>

            <p className="mt-1 text-sm text-[#6b7280]">
              Shows the latest scrape response from the current browser session.
            </p>
          </div>

          {lastScrapeResult ? (
            <ScrapeResultPanel result={lastScrapeResult} />
          ) : (
            <div className="rounded-2xl border border-[#dedbd2] bg-white p-8 text-center">
              <FileSearch className="mx-auto h-8 w-8 text-blue-700" />
              <h3 className="mt-4 text-xl font-black text-[#111827]">
                No scrape run yet
              </h3>
              <p className="mt-2 text-sm text-[#6b7280]">
                Run CPPP scraper to see created, updated, skipped, and error counts here.
              </p>
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
          <div className="mb-5">
            <h2 className="text-xl font-black text-[#111827]">Database Tables</h2>
            <p className="mt-1 text-sm text-[#6b7280]">
              Tables currently visible to the API.
            </p>
          </div>

          {dbTablesData?.tables?.length ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {dbTablesData.tables.map((table: string) => (
                <div
                  key={table}
                  className="rounded-2xl border border-[#dedbd2] bg-white p-4"
                >
                  <TableProperties className="h-4 w-4 text-blue-700" />
                  <p className="mt-3 text-sm font-black text-[#111827]">
                    {table}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-[#dedbd2] bg-white p-8 text-center">
              <Database className="mx-auto h-8 w-8 text-blue-700" />
              <p className="mt-3 text-sm font-bold text-[#6b7280]">
                No table data loaded.
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function HealthCard({
  label,
  value,
  sub,
  icon: Icon,
  ok,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ElementType;
  ok: boolean;
}) {
  return (
    <article className="rounded-2xl border border-[#dedbd2] bg-[#f1eee6] p-5">
      <div className="flex items-center justify-between">
        <Icon className="h-5 w-5 text-blue-700" />
        {ok ? (
          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
        ) : (
          <AlertTriangle className="h-5 w-5 text-amber-600" />
        )}
      </div>

      <p className="mt-4 text-sm text-[#6b7280]">{label}</p>

      <p className="mt-1 text-3xl font-black text-[#111827]">{value}</p>

      <p className="mt-2 text-sm font-medium text-emerald-700">{sub}</p>
    </article>
  );
}

function SourceCard({ source }: { source: ScraperSource }) {
  return (
    <article className="rounded-2xl border border-[#dedbd2] bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-black text-[#111827]">{source.name}</h3>

            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700">
              {source.status}
            </span>
          </div>

          <p className="mt-2 text-sm leading-6 text-[#4b5563]">
            {source.description}
          </p>

          <p className="mt-3 text-xs font-black uppercase tracking-[0.16em] text-[#6b7280]">
            Source Key: {source.key}
          </p>
        </div>
      </div>
    </article>
  );
}

function ScrapeResultPanel({ result }: { result: ScraperResult }) {
  return (
    <div>
      <div className="mb-5 grid gap-4 md:grid-cols-4">
        <MiniResult label="Found" value={result.found} />
        <MiniResult label="Created" value={result.created} />
        <MiniResult label="Updated" value={result.updated} />
        <MiniResult label="Skipped" value={result.skipped} />
      </div>

      <div className="rounded-2xl border border-[#dedbd2] bg-white p-5">
        <p className="text-sm font-bold text-[#6b7280]">Message</p>
        <p className="mt-2 text-lg font-black text-[#111827]">
          {result.message}
        </p>

        <p className="mt-4 text-sm text-[#6b7280]">
          Requested by:{" "}
          <span className="font-bold text-[#111827]">{result.requested_by}</span>
        </p>

        <p className="mt-1 text-sm text-[#6b7280]">
          Source:{" "}
          <span className="font-bold text-[#111827]">{result.source}</span>
        </p>

        {result.errors?.length ? (
          <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4">
            <p className="text-sm font-black text-rose-700">Errors</p>

            <ul className="mt-3 space-y-2 text-sm text-rose-700">
              {result.errors.map((error, index) => (
                <li key={`${error}-${index}`}>• {error}</li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-sm font-black text-emerald-700">
              No scrape errors reported.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function MiniResult({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-[#dedbd2] bg-white p-4">
      <p className="text-sm text-[#6b7280]">{label}</p>
      <p className="mt-1 text-3xl font-black text-[#111827]">
        {value.toLocaleString("en-IN")}
      </p>
    </div>
  );
}