"use client";

import Link from "next/link";
import type { ElementType, ReactNode } from "react";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BarChart3,
  BriefcaseBusiness,
  FileSearch,
  Folder,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  Star,
  Users,
  WalletCards,
} from "lucide-react";
import { useAuthStore } from "@/lib/auth";

const mainNav = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Tenders", href: "/tenders", icon: FileSearch, badge: "12" },
  { label: "Watchlist", href: "/watchlist", icon: Star },
  { label: "Applications", href: "/applications", icon: BriefcaseBusiness },
];

const erpNav = [
  { label: "Team", href: "/erp/team", icon: Users },
  { label: "Finance", href: "/erp/finance", icon: WalletCards },
  { label: "Documents", href: "/erp/documents", icon: Folder },
  { label: "Analytics", href: "/analytics", icon: BarChart3 },
];

const adminNav = [
  { label: "Admin", href: "/admin", icon: ShieldCheck },
  { label: "Alerts", href: "/alerts", icon: Bell, badge: "3" },
  { label: "Settings", href: "/settings", icon: Settings },
];

export default function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const { user, isAuthenticated, loadCurrentUser, logout } = useAuthStore();

  useEffect(() => {
    loadCurrentUser();
  }, [loadCurrentUser]);

  useEffect(() => {
    const hasToken = document.cookie.includes("twp_token=");

    if (!hasToken && !isAuthenticated) {
      router.push("/login");
    }
  }, [isAuthenticated, router]);

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#111827]">
      <div className="mx-auto flex min-h-screen max-w-[1440px] border-x border-[#dedbd2] bg-[#fbfaf6]">
        <aside className="sticky top-0 hidden h-screen w-[280px] shrink-0 flex-col border-r border-[#dedbd2] bg-[#f1eee6]/70 backdrop-blur-xl lg:flex">
          <div className="flex h-[72px] shrink-0 items-center gap-3 border-b border-[#dedbd2] px-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
              <FileSearch className="h-5 w-5" />
            </div>

            <div className="min-w-0">
              <p className="truncate font-black text-[#111827]">
                Tender Watch Pro
              </p>
              <p className="truncate text-xs text-[#6b7280]">
                AI Tender Workspace
              </p>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto">
              <SidebarSection title="Main" items={mainNav} pathname={pathname} />
              <SidebarSection title="ERP" items={erpNav} pathname={pathname} />
              <SidebarSection title="Admin" items={adminNav} pathname={pathname} />
            </div>

            <div className="mt-auto shrink-0 border-t border-[#dedbd2] p-4">
              <div className="rounded-2xl border border-[#dedbd2]/80 bg-white/35 p-4 shadow-sm backdrop-blur-md">
                <p className="truncate text-sm font-black text-[#111827]">
                  {user?.full_name || "Logged in"}
                </p>

                <p className="mt-1 truncate text-xs text-[#6b7280]">
                  {user?.email || "Loading user..."}
                </p>

                <button
                  onClick={logout}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#dedbd2]/90 bg-white/30 px-3 py-2 text-sm font-semibold text-[#374151] transition hover:bg-white/80"
                >
                  <LogOut className="h-4 w-4" />
                  Logout
                </button>
              </div>
            </div>
          </div>
        </aside>

        <section className="min-w-0 flex-1">{children}</section>
      </div>
    </main>
  );
}

function SidebarSection({
  title,
  items,
  pathname,
}: {
  title: string;
  items: {
    label: string;
    href: string;
    icon: ElementType;
    badge?: string;
  }[];
  pathname: string;
}) {
  return (
    <div className="border-b border-[#dedbd2] px-4 py-5">
      <p className="mb-3 px-2 text-xs font-black uppercase tracking-[0.14em] text-[#6b7280]">
        {title}
      </p>

      <nav className="space-y-1">
        {items.map((item) => {
          const Icon = item.icon;

          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-bold transition ${
                active
                  ? "bg-white text-[#111827] shadow-sm"
                  : "text-[#374151] hover:bg-white/70"
              }`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>

              {item.badge && (
                <span className="ml-3 shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-black text-rose-600">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}