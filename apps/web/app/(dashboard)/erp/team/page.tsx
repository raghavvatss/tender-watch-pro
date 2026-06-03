"use client";

import { useMemo } from "react";
import {
  BadgeCheck,
  BriefcaseBusiness,
  FileSearch,
  Mail,
  Plus,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";
import { useAuthStore } from "@/lib/auth";

type TeamMember = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: "active" | "pending" | "inactive";
  department: string;
  ownership: string;
};

export default function TeamPage() {
  const { user } = useAuthStore();

  const teamMembers = useMemo<TeamMember[]>(() => {
    const currentUser: TeamMember = {
      id: user?.id || "current-user",
      name: user?.full_name || "Current User",
      email: user?.email || "Not available",
      role: user?.role || "company_admin",
      status: "active",
      department: "Tender Operations",
      ownership: "Dashboard, tender review, application tracking",
    };

    return [
      currentUser,
      {
        id: "demo-1",
        name: "BD Executive",
        email: "bd.executive@example.com",
        role: "employee",
        status: "pending",
        department: "Business Development",
        ownership: "Tender discovery, initial shortlisting",
      },
      {
        id: "demo-2",
        name: "Finance Reviewer",
        email: "finance@example.com",
        role: "accountant",
        status: "pending",
        department: "Finance",
        ownership: "EMD, bid value, payment documents",
      },
      {
        id: "demo-3",
        name: "Manager",
        email: "manager@example.com",
        role: "manager",
        status: "pending",
        department: "Management",
        ownership: "Final review, submission approval",
      },
    ];
  }, [user]);

  const stats = {
    total: teamMembers.length,
    active: teamMembers.filter((member) => member.status === "active").length,
    pending: teamMembers.filter((member) => member.status === "pending").length,
    admins: teamMembers.filter((member) =>
      ["admin", "company_admin", "manager"].includes(member.role)
    ).length,
  };

  return (
    <div className="min-h-screen bg-[#fbfaf6]">
      <header className="sticky top-0 z-20 border-b border-[#dedbd2] bg-[#fbfaf6]/90 px-6 py-5 backdrop-blur">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-700">
              ERP / Team
            </p>

            <h1 className="mt-1 text-3xl font-black text-[#111827]">
              Team Management
            </h1>

            <p className="mt-1 text-sm text-[#6b7280]">
              Manage internal users, tender ownership, and workflow responsibilities.
            </p>
          </div>

          <button className="flex h-12 w-fit items-center gap-2 rounded-xl bg-[#111827] px-5 text-sm font-extrabold text-white hover:bg-black">
            <Plus className="h-4 w-4" />
            Add Team Member
          </button>
        </div>
      </header>

      <main className="px-6 py-6">
        <section className="mb-6 grid gap-4 md:grid-cols-4">
          <StatCard label="Total Members" value={stats.total} icon={Users} />
          <StatCard label="Active" value={stats.active} icon={BadgeCheck} />
          <StatCard label="Pending Setup" value={stats.pending} icon={UserRound} />
          <StatCard label="Admins / Managers" value={stats.admins} icon={ShieldCheck} />
        </section>

        <section className="mb-6 grid gap-4 xl:grid-cols-3">
          <WorkflowCard
            title="Tender Identification"
            owner="BD Executive"
            description="Find relevant tenders, shortlist opportunities, and mark them for review."
          />

          <WorkflowCard
            title="Due Diligence"
            owner="Manager"
            description="Check eligibility, deadline, documents, risk level, and business fit."
          />

          <WorkflowCard
            title="Financial Review"
            owner="Finance Reviewer"
            description="Review EMD, tender fee, bid value, payment terms, and financial documents."
          />
        </section>

        <section className="rounded-3xl border border-[#dedbd2] bg-[#f1eee6] p-5">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-black text-[#111827]">
                Team Members
              </h2>
              <p className="mt-1 text-sm text-[#6b7280]">
                These are the users who will work on tender discovery, review, submission, and tracking.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {teamMembers.map((member) => (
              <TeamMemberCard key={member.id} member={member} />
            ))}
          </div>
        </section>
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

function WorkflowCard({
  title,
  owner,
  description,
}: {
  title: string;
  owner: string;
  description: string;
}) {
  return (
    <article className="rounded-3xl border border-[#dedbd2] bg-[#fbfaf6] p-5">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
        <FileSearch className="h-5 w-5" />
      </div>

      <h3 className="mt-4 text-lg font-black text-[#111827]">{title}</h3>

      <p className="mt-1 text-sm font-bold text-blue-700">Owner: {owner}</p>

      <p className="mt-3 text-sm leading-6 text-[#4b5563]">{description}</p>
    </article>
  );
}

function TeamMemberCard({ member }: { member: TeamMember }) {
  return (
    <article className="rounded-2xl border border-[#dedbd2] bg-[#fbfaf6] p-5">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
            <UserRound className="h-6 w-6" />
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-black text-[#111827]">
                {member.name}
              </h3>

              <StatusBadge status={member.status} />
              <RoleBadge role={member.role} />
            </div>

            <p className="mt-2 flex items-center gap-2 text-sm text-[#6b7280]">
              <Mail className="h-4 w-4" />
              {member.email}
            </p>

            <p className="mt-2 flex items-center gap-2 text-sm text-[#6b7280]">
              <BriefcaseBusiness className="h-4 w-4" />
              {member.department}
            </p>

            <p className="mt-3 max-w-3xl text-sm leading-6 text-[#4b5563]">
              {member.ownership}
            </p>
          </div>
        </div>

        <button className="h-11 rounded-xl border border-[#d5d1c7] bg-white px-5 text-sm font-bold text-[#111827] hover:bg-[#f7f5ef]">
          Manage
        </button>
      </div>
    </article>
  );
}

function StatusBadge({ status }: { status: TeamMember["status"] }) {
  const classes = {
    active: "bg-emerald-50 text-emerald-700",
    pending: "bg-amber-50 text-amber-700",
    inactive: "bg-gray-100 text-gray-700",
  };

  return (
    <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${classes[status]}`}>
      {status}
    </span>
  );
}

function RoleBadge({ role }: { role: string }) {
  return (
    <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-extrabold text-blue-700">
      {role}
    </span>
  );
}