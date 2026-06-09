import { Tender } from "@/types";

export function getTenderDepartmentLabel(tender: Tender) {
  return (
    tender.department ||
    tender.organization ||
    sourceLabel(tender.source) ||
    "Department not available"
  );
}

export function sourceLabel(source?: string | null) {
  if (!source) return null;

  const value = source.toLowerCase();

  if (value === "gem") return "Government e-Marketplace";
  if (value === "cppp") return "Central Public Procurement Portal";
  if (value === "eprocure") return "State eProcure Portal";
  if (value === "manual") return "Manual Tender";

  return source.toUpperCase();
}