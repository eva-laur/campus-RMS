import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./client";

export interface AuditEntry {
  _id: string;
  actor: { _id: string; name: string; email: string; role: string } | null;
  actorRole: string;
  action: string;
  module: string;
  targetId: string | null;
  details: unknown;
  ip: string | null;
  status: number;
  createdAt: string;
}

interface AuditPage {
  total: number;
  page: number;
  pages: number;
  logs: AuditEntry[];
}

/** Admin/manager only. Server supports module/actor/date-range filtering +
 *  pagination; this fetches one large page and does the rest of the
 *  filtering (free-text, status bucket) client-side, same as the original
 *  design — the audit log isn't expected to grow past a few thousand rows
 *  within the 90-day retention window. */
export function useAuditLogs(params: { module?: string; startDate?: string; endDate?: string } = {}) {
  const qs = new URLSearchParams({ limit: "500", ...params } as Record<string, string>).toString();
  return useQuery({
    queryKey: ["audit", params],
    queryFn: () => apiFetch<AuditPage>(`/audit?${qs}`),
  });
}
