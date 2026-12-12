// Relative-path API helper — one origin, `/api` is served by the sibling backend hive service.

import type {
  AssistantRunSnapshot,
  BrandingPresetRow,
  BusinessInput,
  BusinessProfile,
  BusinessRow,
  ClientRow,
  FontStyle,
  HeaderStyle,
  InvoiceDetail,
  InvoicePayload,
  InvoiceRow,
  InvoiceStatus,
  InvoiceSummaryStats,
  PaymentMethodRow,
  PaymentMethodType,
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

  listBrandingPresets: () => reqJson<{ presets: BrandingPresetRow[] }>("/branding-presets"),
  createBrandingPreset: (input: {
    name: string;
    accent_color: string;
    header_style?: HeaderStyle;
    font_style?: FontStyle;
    logo_url?: string;
  }) =>
    reqJson<{ preset: BrandingPresetRow }>("/branding-presets", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
  applyBrandingPreset: (id: number) =>
    reqJson<{ preset: BrandingPresetRow; profile: BusinessProfile }>(
      `/branding-presets/${id}/apply`,
      { method: "POST" },
    ),
  deleteBrandingPreset: (id: number) =>
    reqJson<{ ok: boolean }>(`/branding-presets/${id}`, { method: "DELETE" }),

  listPaymentMethods: () => reqJson<{ payment_methods: PaymentMethodRow[] }>("/payment-methods"),
  createPaymentMethod: (input: {
    label: string;
    method_type?: PaymentMethodType;
    details: string;
    currency?: string;
    is_default?: boolean;
  }) =>
    reqJson<{ payment_method: PaymentMethodRow }>("/payment-methods", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
  updatePaymentMethod: (
    id: number,
    patch: {
      label?: string;
      method_type?: PaymentMethodType;
      details?: string;
      currency?: string;
      is_default?: boolean;
    },
  ) =>
    reqJson<{ payment_method: PaymentMethodRow }>(`/payment-methods/${id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    }),
  deletePaymentMethod: (id: number) =>
    reqJson<{ ok: boolean }>(`/payment-methods/${id}`, { method: "DELETE" }),

  listBusinesses: () => reqJson<{ businesses: BusinessRow[] }>("/businesses"),
  createBusiness: (input: BusinessInput) =>
    reqJson<{ business: BusinessRow }>("/businesses", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
  updateBusiness: (id: number, patch: Partial<BusinessInput>) =>
    reqJson<{ business: BusinessRow }>(`/businesses/${id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    }),
  deleteBusiness: (id: number) =>
    reqJson<{ ok: boolean }>(`/businesses/${id}`, { method: "DELETE" }),

  getSupportingParts: () => reqJson<SupportingPartsStatus>("/supporting-parts"),
  attachAssistantBackend: (backendId: string) =>
    reqJson<{ ok: boolean; status: SupportingPartsStatus }>("/assistant/attach-backend", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ backendId }),
    }),
  runAssistant: (message: string, invoiceId?: number | null) =>
    reqJson<{ ok: boolean; runId: string; agent: string }>("/assistant/run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message, invoiceId: invoiceId ?? null }),
    }),
  peekAssistantRun: (runId: string, agent?: string) => {
    const qs = agent ? `?agent=${encodeURIComponent(agent)}` : "";
    return reqJson<AssistantRunSnapshot>(`/assistant/runs/${encodeURIComponent(runId)}${qs}`);
  },
  stopAssistant: (agent?: string) =>
    reqJson<{ ok: boolean }>("/assistant/stop", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ agent }),
    }),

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

  listInvoices: (params: { status?: string; search?: string; clientId?: number; businessId?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.status && params.status !== "all") qs.set("status", params.status);
    if (params.search?.trim()) qs.set("search", params.search.trim());
    if (params.clientId) qs.set("client_id", String(params.clientId));
    if (params.businessId) qs.set("business_id", String(params.businessId));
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
