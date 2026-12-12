// Relative-path API helper — one origin, `/api` is served by the sibling backend hive service.

import type {
  BusinessProfile,
  ClientRow,
  InvoiceDetail,
  InvoicePayload,
  InvoiceRow,
  InvoiceStatus,
  InvoiceSummaryStats,
  SupportingPartsStatus,
} from "./types";

async function reqJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, init);
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const msg =
      typeof data === "object" && data !== null && "error" in data
        ? String((data as { error: unknown }).error)
        : `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}

export const invoiceApi = {
  getProfile: () => reqJson<{ profile: BusinessProfile }>("/profile"),
  updateProfile: (patch: Partial<BusinessProfile>) =>
    reqJson<{ profile: BusinessProfile }>("/profile", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    }),

  getSupportingParts: () => reqJson<SupportingPartsStatus>("/supporting-parts"),

  listClients: () => reqJson<{ clients: ClientRow[] }>("/clients"),
  createClient: (input: Partial<ClientRow> & { name: string }) =>
    reqJson<{ client: ClientRow }>("/clients", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
  updateClient: (id: number, patch: Partial<ClientRow>) =>
    reqJson<{ client: ClientRow }>(`/clients/${id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    }),
  deleteClient: (id: number) =>
    reqJson<{ ok: boolean }>(`/clients/${id}`, { method: "DELETE" }),

  listInvoices: (params: { status?: string; search?: string; clientId?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.status && params.status !== "all") qs.set("status", params.status);
    if (params.search?.trim()) qs.set("search", params.search.trim());
    if (params.clientId) qs.set("client_id", String(params.clientId));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return reqJson<{ invoices: InvoiceRow[]; summary: InvoiceSummaryStats }>(`/invoices${suffix}`);
  },
  getInvoice: (id: number) => reqJson<{ invoice: InvoiceDetail }>(`/invoices/${id}`),
  createInvoice: (payload: InvoicePayload) =>
    reqJson<{ invoice: InvoiceDetail; summary: InvoiceSummaryStats }>("/invoices", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    }),
  updateInvoice: (id: number, payload: Partial<InvoicePayload>) =>
    reqJson<{ invoice: InvoiceDetail; summary: InvoiceSummaryStats }>(`/invoices/${id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    }),
  setStatus: (id: number, status: InvoiceStatus) =>
    reqJson<{ invoice: InvoiceDetail; summary: InvoiceSummaryStats }>(`/invoices/${id}/status`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status }),
    }),
  duplicateInvoice: (id: number) =>
    reqJson<{ invoice: InvoiceDetail; summary: InvoiceSummaryStats }>(`/invoices/${id}/duplicate`, {
      method: "POST",
    }),
  deleteInvoice: (id: number) =>
    reqJson<{ ok: boolean; summary: InvoiceSummaryStats }>(`/invoices/${id}`, {
      method: "DELETE",
    }),
  seedSampleData: () =>
    reqJson<{ clientsCreated: number; invoicesCreated: number; summary: InvoiceSummaryStats }>(
      "/seed",
      { method: "POST" },
    ),
};
