import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  MessageSquare,
  Moon,
  PenLine,
  Plus,
  Printer,
  Save,
  Search,
  Send,
  Settings,
  Sun,
  Trash2,
  X,
} from "lucide-react";

import { InvoiceEditor, type InvoiceFormState } from "@/components/InvoiceEditor";
import { InvoicePaper } from "@/components/InvoicePaper";
import { SettingsModal, type SettingsTab } from "@/components/SettingsModal";
import { invoiceApi } from "@/lib/api";
import type {
  BusinessProfile,
  BusinessRow,
  InvoiceDetail,
  InvoiceStatus,
  PaymentMethodRow,
} from "@/lib/types";
import { cn, formatMoney } from "@/lib/utils";

type StatusFilter = "all" | "draft" | "sent" | "paid" | "overdue" | "void";
type WorkspaceMode = "edit" | "preview" | "split";

function isoToday(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDays(iso: string, days: number): string {
  const ms = Date.parse(`${iso}T00:00:00.000Z`);
  if (!Number.isFinite(ms)) return isoToday();
  return new Date(ms + days * 86_400_000).toISOString().slice(0, 10);
}

function emptyFormFromCombo(
  business?: BusinessRow | null,
  profile?: BusinessProfile | null,
  paymentMethods: PaymentMethodRow[] = [],
): InvoiceFormState {
  const issue = isoToday();
  const due = addDays(issue, business?.default_due_days ?? profile?.default_due_days ?? 14);
  const linkedPm = business?.default_payment_method_id
    ? paymentMethods.find((m) => m.id === business.default_payment_method_id)
    : paymentMethods.find((m) => m.is_default === 1);
  return {
    id: null,
    business_id: business?.id ?? null,
    client_id: null,
    invoice_number: "",
    status: "draft",
    effective_status: "draft",
    issue_date: issue,
    due_date: due,
    currency: business?.default_currency || profile?.default_currency || "USD",
    issuer_name: business?.company_name || profile?.company_name || "",
    issuer_email: business?.email || profile?.email || "",
    issuer_phone: business?.phone || profile?.phone || "",
    issuer_address: business?.address || profile?.address || "",
    issuer_tax_id: business?.tax_id || profile?.tax_id || "",
    client_name: "",
    client_company: "",
    client_email: "",
    client_address: "",
    client_tax_id: "",
    discount_type: "percent",
    discount_value: 0,
    tax_rate: business?.default_tax_rate ?? profile?.default_tax_rate ?? 0,
    shipping: 0,
    notes: business?.default_notes || profile?.default_notes || "",
    payment_details:
      linkedPm?.details || business?.payment_details || profile?.payment_details || "",
    accent_color: business?.accent_color || profile?.accent_color || "#E8532A",
    header_style: business?.header_style || profile?.header_style || "bar",
    font_style: business?.font_style || profile?.font_style || "sans",
    logo_url: business?.logo_url || profile?.logo_url || "",
    items: [{ description: "", quantity: 1, unit: "hrs", unit_price: 0 }],
  };
}

function detailToForm(inv: InvoiceDetail): InvoiceFormState {
  return {
    id: inv.id,
    business_id: inv.business_id,
    client_id: inv.client_id,
    invoice_number: inv.invoice_number,
    status: inv.status,
    effective_status: inv.effective_status,
    issue_date: inv.issue_date,
    due_date: inv.due_date,
    currency: inv.currency,
    issuer_name: inv.issuer_name,
    issuer_email: inv.issuer_email,
    issuer_phone: inv.issuer_phone,
    issuer_address: inv.issuer_address,
    issuer_tax_id: inv.issuer_tax_id,
    client_name: inv.client_name,
    client_company: inv.client_company,
    client_email: inv.client_email,
    client_address: inv.client_address,
    client_tax_id: inv.client_tax_id,
    discount_type: inv.discount_type,
    discount_value: inv.discount_value,
    tax_rate: inv.tax_rate,
    shipping: inv.shipping,
    notes: inv.notes,
    payment_details: inv.payment_details,
    accent_color: inv.accent_color,
    header_style: inv.header_style,
    font_style: inv.font_style,
    logo_url: inv.logo_url,
    items:
      inv.items.length > 0
        ? inv.items.map((it) => ({
            description: it.description,
            quantity: it.quantity,
            unit: it.unit,
            unit_price: it.unit_price,
          }))
        : [{ description: "", quantity: 1, unit: "hrs", unit_price: 0 }],
  };
}

const STATUS_BADGE: Record<InvoiceStatus, string> = {
  draft: "bg-zinc-500/15 text-zinc-400 border-zinc-500/25",
  sent: "bg-sky-500/15 text-sky-400 border-sky-500/25",
  paid: "bg-emerald-500/15 text-emerald-400 border-emerald-500/25",
  overdue: "bg-rose-500/15 text-rose-400 border-rose-500/25",
  void: "bg-neutral-500/15 text-neutral-400 border-neutral-500/25",
};

export default function InvoiceApp() {
  const qc = useQueryClient();

  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem("adi.invoice.theme");
    return saved ? saved === "dark" : true;
  });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [businessFilter, setBusinessFilter] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);
  const [mobilePane, setMobilePane] = useState<"list" | "detail">("list");
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>("split");
  const [form, setForm] = useState<InvoiceFormState | null>(null);
  const [dirty, setDirty] = useState(false);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null);
  const [showAssistantDrawer, setShowAssistantDrawer] = useState(false);
  const [assistantMounted, setAssistantMounted] = useState(false);

  const openAssistantDrawer = () => {
    setAssistantMounted(true);
    setShowAssistantDrawer(true);
  };

  // Refresh invoices/clients/presets when the embedded ADI messenger finishes an agent run.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data && typeof event.data === "object" && event.data.type === "adi:embed:run-finished") {
        qc.invalidateQueries({ queryKey: ["invoices"] });
        qc.invalidateQueries({ queryKey: ["businesses"] });
        qc.invalidateQueries({ queryKey: ["clients"] });
        qc.invalidateQueries({ queryKey: ["payment-methods"] });
        if (selectedId !== null) {
          qc.invalidateQueries({ queryKey: ["invoice", selectedId] });
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [qc, selectedId]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("adi.invoice.theme", dark ? "dark" : "light");
  }, [dark]);

  const notify = (text: string, kind: "ok" | "err" = "ok") => {
    setToast({ text, kind });
    setTimeout(() => {
      setToast((cur) => (cur?.text === text ? null : cur));
    }, 3200);
  };

  const profileQuery = useQuery({
    queryKey: ["profile"],
    queryFn: () => invoiceApi.getProfile(),
  });

  const businessesQuery = useQuery({
    queryKey: ["businesses"],
    queryFn: () => invoiceApi.listBusinesses(),
  });

  const clientsQuery = useQuery({
    queryKey: ["clients"],
    queryFn: () => invoiceApi.listClients(),
  });

  const brandingPresetsQuery = useQuery({
    queryKey: ["branding-presets"],
    queryFn: () => invoiceApi.listBrandingPresets(),
  });

  const paymentMethodsQuery = useQuery({
    queryKey: ["payment-methods"],
    queryFn: () => invoiceApi.listPaymentMethods(),
  });

  const invoicesQuery = useQuery({
    queryKey: ["invoices", statusFilter, search, businessFilter],
    queryFn: () =>
      invoiceApi.listInvoices({
        status: statusFilter,
        search,
        businessId: businessFilter ?? undefined,
      }),
  });

  const detailQuery = useQuery({
    queryKey: ["invoice", selectedId],
    queryFn: () => invoiceApi.getInvoice(selectedId!),
    enabled: selectedId !== null && !creatingNew,
  });

  const supportingPartsQuery = useQuery({
    queryKey: ["supporting-parts"],
    queryFn: () => invoiceApi.getSupportingParts(),
    staleTime: 60_000,
  });

  const profile = profileQuery.data?.profile ?? null;
  const businesses = businessesQuery.data?.businesses ?? [];
  const clients = clientsQuery.data?.clients ?? [];
  const brandingPresets = brandingPresetsQuery.data?.presets ?? [];
  const paymentMethods = paymentMethodsQuery.data?.payment_methods ?? [];
  const invoices = invoicesQuery.data?.invoices ?? [];
  const summary = invoicesQuery.data?.summary ?? null;

  // Auto-select the first invoice when data arrives and nothing is open.
  useEffect(() => {
    if (!creatingNew && selectedId === null && invoices.length > 0) {
      setSelectedId(invoices[0]!.id);
    }
  }, [invoices, selectedId, creatingNew]);

  // Sync loaded detail into the editor form when switching selection.
  useEffect(() => {
    if (!creatingNew && detailQuery.data?.invoice) {
      setForm(detailToForm(detailQuery.data.invoice));
      setDirty(false);
    }
  }, [detailQuery.data, creatingNew]);

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["invoices"] });
    qc.invalidateQueries({ queryKey: ["businesses"] });
    qc.invalidateQueries({ queryKey: ["clients"] });
    qc.invalidateQueries({ queryKey: ["profile"] });
    qc.invalidateQueries({ queryKey: ["branding-presets"] });
    qc.invalidateQueries({ queryKey: ["payment-methods"] });
    if (selectedId !== null) {
      qc.invalidateQueries({ queryKey: ["invoice", selectedId] });
    }
  };

  const saveMutation = useMutation({
    mutationFn: async (data: InvoiceFormState) => {
      const validItems = data.items.filter((it) => it.description.trim().length > 0);
      if (validItems.length === 0) {
        throw new Error("Add at least one line item with a description.");
      }
      const payload = {
        invoice_number: data.invoice_number.trim() || undefined,
        status: data.status,
        business_id: data.business_id,
        client_id: data.client_id,
        issue_date: data.issue_date,
        due_date: data.due_date,
        currency: data.currency,
        issuer_name: data.issuer_name,
        issuer_email: data.issuer_email,
        issuer_phone: data.issuer_phone,
        issuer_address: data.issuer_address,
        issuer_tax_id: data.issuer_tax_id,
        client_name: data.client_name,
        client_company: data.client_company,
        client_email: data.client_email,
        client_address: data.client_address,
        client_tax_id: data.client_tax_id,
        discount_type: data.discount_type,
        discount_value: data.discount_value,
        tax_rate: data.tax_rate,
        shipping: data.shipping,
        notes: data.notes,
        payment_details: data.payment_details,
        accent_color: data.accent_color,
        header_style: data.header_style,
        font_style: data.font_style,
        logo_url: data.logo_url,
        items: validItems,
      };
      if (data.id === null) {
        return invoiceApi.createInvoice(payload);
      }
      return invoiceApi.updateInvoice(data.id, payload);
    },
    onSuccess: (res) => {
      setCreatingNew(false);
      setSelectedId(res.invoice.id);
      setForm(detailToForm(res.invoice));
      setDirty(false);
      invalidateAll();
      notify(`Saved ${res.invoice.invoice_number}`);
    },
    onError: (err) => {
      notify(err instanceof Error ? err.message : "Failed to save invoice", "err");
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: InvoiceStatus }) =>
      invoiceApi.setStatus(id, status),
    onSuccess: (res) => {
      setForm(detailToForm(res.invoice));
      setDirty(false);
      invalidateAll();
      notify(`Marked ${res.invoice.invoice_number} as ${res.invoice.effective_status}`);
    },
    onError: (err) => notify(err instanceof Error ? err.message : "Status update failed", "err"),
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: number) => invoiceApi.duplicateInvoice(id),
    onSuccess: (res) => {
      setCreatingNew(false);
      setSelectedId(res.invoice.id);
      setForm(detailToForm(res.invoice));
      setDirty(false);
      invalidateAll();
      notify(`Duplicated as ${res.invoice.invoice_number}`);
    },
    onError: (err) => notify(err instanceof Error ? err.message : "Duplicate failed", "err"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => invoiceApi.deleteInvoice(id),
    onSuccess: () => {
      setSelectedId(null);
      setForm(null);
      setDirty(false);
      setMobilePane("list");
      invalidateAll();
      notify("Invoice deleted");
    },
    onError: (err) => notify(err instanceof Error ? err.message : "Delete failed", "err"),
  });

  const profileMutation = useMutation({
    mutationFn: (patch: Partial<BusinessProfile>) => invoiceApi.updateProfile(patch),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["profile"] });
      setSettingsTab(null);
      notify("Settings saved");
    },
    onError: (err) => notify(err instanceof Error ? err.message : "Profile save failed", "err"),
  });

  const startNewInvoice = () => {
    setCreatingNew(true);
    setSelectedId(null);
    const activeBiz =
      (businessFilter ? businesses.find((b) => b.id === businessFilter) : null) ??
      businesses.find((b) => b.is_default === 1) ??
      businesses[0] ??
      null;
    setForm(emptyFormFromCombo(activeBiz, profile, paymentMethods));
    setDirty(true);
    setMobilePane("detail");
    if (workspaceMode === "preview") setWorkspaceMode("split");
  };

  const primaryCurrency = useMemo(() => {
    const keys = Object.keys(summary?.totals_by_currency ?? {});
    if (profile?.default_currency && summary?.totals_by_currency[profile.default_currency]) {
      return profile.default_currency;
    }
    return keys[0] ?? profile?.default_currency ?? "USD";
  }, [summary, profile]);

  const primaryTotals = summary?.totals_by_currency[primaryCurrency] ?? {
    paid: 0,
    outstanding: 0,
    draft: 0,
    overdue: 0,
  };

  const navItems: Array<{ id: StatusFilter; label: string; count: number }> = [
    { id: "all", label: "All Invoices", count: summary?.counts.all ?? 0 },
    { id: "draft", label: "Drafts", count: summary?.counts.draft ?? 0 },
    { id: "sent", label: "Sent", count: summary?.counts.sent ?? 0 },
    { id: "overdue", label: "Overdue", count: summary?.counts.overdue ?? 0 },
    { id: "paid", label: "Paid", count: summary?.counts.paid ?? 0 },
    { id: "void", label: "Void", count: summary?.counts.void ?? 0 },
  ];

  return (
    <div className="h-full flex flex-col bg-background text-foreground overflow-hidden">
      {/* Top Bar */}
      <header className="no-print h-12 shrink-0 border-b border-border bg-secondary/60 px-3 sm:px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-7 w-7 rounded-md bg-primary/15 border border-primary/30 flex items-center justify-center text-primary shrink-0">
            <FileText className="h-4 w-4" />
          </div>
          <div className="truncate">
            <span className="text-sm font-semibold tracking-tight sm:hidden">Invoices</span>
            <span className="hidden sm:inline text-sm font-semibold tracking-tight">
              Invoice Generator
            </span>
            {profile?.company_name && (
              <span className="hidden md:inline text-xs text-muted-foreground ml-2">
                · {profile.company_name}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={startNewInvoice}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> New Invoice
          </button>
          <a
            href="/api/invoices/export/csv"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent transition-colors"
            title="Export ledger as CSV"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-muted-foreground" /> CSV
          </a>
          {supportingPartsQuery.data?.reachable && supportingPartsQuery.data.installed && (
            supportingPartsQuery.data.ready ? (
              <button
                type="button"
                onClick={openAssistantDrawer}
                className="inline-flex items-center gap-1.5 rounded-md border border-primary/40 bg-primary/10 px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-primary/20 transition-colors cursor-pointer"
                title={`Chat with ${supportingPartsQuery.data.agent.id ?? supportingPartsQuery.data.agent.name}`}
              >
                <MessageSquare className="h-3.5 w-3.5 text-primary" />
                <span className="hidden sm:inline">Chat with Assistant</span>
              </button>
            ) : (
              <a
                href={`https://app.adi/settings/agents?agent=${encodeURIComponent(
                  supportingPartsQuery.data.agent.id ?? supportingPartsQuery.data.agent.name,
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-500 hover:bg-accent transition-colors"
                title="Attach an LLM backend to invoice-assistant in ADI Settings"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                Setup Agent
              </a>
            )
          )}
          <button
            type="button"
            onClick={() => setSettingsTab("businesses")}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent transition-colors cursor-pointer"
            title="Settings (Presets, Designs, Payments, Clients, AI Agent)"
          >
            <Settings className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="hidden sm:inline">Settings</span>
          </button>
          <button
            type="button"
            onClick={() => setDark((d) => !d)}
            className="p-1.5 rounded-md border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
            title="Toggle light/dark theme"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main 3-Pane Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Sidebar */}
        <aside className="no-print hidden lg:flex w-52 shrink-0 flex-col border-r border-border bg-secondary/40 p-3 gap-4 overflow-y-auto">
          <div className="space-y-0.5">
            <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Views
            </div>
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setStatusFilter(item.id)}
                className={cn(
                  "w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors cursor-pointer",
                  statusFilter === item.id
                    ? "bg-accent text-foreground font-medium"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent/50",
                )}
              >
                <span>{item.label}</span>
                <span className="tabular-nums text-[11px] opacity-75">{item.count}</span>
              </button>
            ))}
          </div>

          {/* Presets Filter */}
          <div className="space-y-0.5 pt-2 border-t border-border">
            <div className="flex items-center justify-between px-2 pb-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Presets
              </span>
              <button
                type="button"
                onClick={() => setSettingsTab("businesses")}
                className="text-[10px] text-primary hover:underline cursor-pointer"
              >
                + Add
              </button>
            </div>
            <button
              type="button"
              onClick={() => setBusinessFilter(null)}
              className={cn(
                "w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors cursor-pointer",
                businessFilter === null
                  ? "bg-accent text-foreground font-medium"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/50",
              )}
            >
              <span>All Presets</span>
              <span className="tabular-nums text-[11px] opacity-75">{summary?.counts.all ?? 0}</span>
            </button>
            {businesses.map((biz) => (
              <button
                key={biz.id}
                type="button"
                onClick={() => setBusinessFilter(biz.id)}
                className={cn(
                  "w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors cursor-pointer",
                  businessFilter === biz.id
                    ? "bg-accent text-foreground font-medium"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent/50",
                )}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: biz.accent_color }}
                  />
                  <span className="truncate">{biz.name}</span>
                </span>
                <span className="tabular-nums text-[11px] opacity-75 shrink-0">
                  {biz.invoice_count ?? 0}
                </span>
              </button>
            ))}
          </div>

          {/* KPI Summary */}
          <div className="space-y-2 pt-2 border-t border-border">
            <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Summary ({primaryCurrency})
            </div>
            <div className="rounded-lg border border-border bg-card p-2.5 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Paid</span>
                <span className="font-semibold text-emerald-500 tabular-nums">
                  {formatMoney(primaryTotals.paid, primaryCurrency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Outstanding</span>
                <span className="font-semibold text-sky-400 tabular-nums">
                  {formatMoney(primaryTotals.outstanding, primaryCurrency)}
                </span>
              </div>
              {primaryTotals.overdue > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Overdue</span>
                  <span className="font-semibold text-rose-400 tabular-nums">
                    {formatMoney(primaryTotals.overdue, primaryCurrency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1 border-t border-border">
                <span className="text-muted-foreground">Drafts</span>
                <span className="tabular-nums text-foreground">
                  {formatMoney(primaryTotals.draft, primaryCurrency)}
                </span>
              </div>
            </div>
          </div>
        </aside>

        {/* Middle Pane: Invoice List */}
        <section
          className={cn(
            "no-print w-full md:w-72 lg:w-80 shrink-0 border-r border-border flex-col min-h-0 bg-background",
            mobilePane === "detail" ? "hidden md:flex" : "flex",
          )}
        >
          <div className="p-2.5 border-b border-border space-y-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search invoices or clients…"
                className="w-full rounded-md border border-input bg-secondary/50 pl-8 pr-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
            {/* Compact status pills on smaller screens */}
            <div className="flex lg:hidden gap-1 overflow-x-auto pb-0.5">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStatusFilter(item.id)}
                  className={cn(
                    "shrink-0 rounded px-2 py-0.5 text-[11px] cursor-pointer",
                    statusFilter === item.id
                      ? "bg-primary text-primary-foreground font-medium"
                      : "bg-secondary text-muted-foreground",
                  )}
                >
                  {item.label} ({item.count})
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-border">
            {invoices.length === 0 ? (
              <div className="p-6 text-center space-y-3">
                <p className="text-xs text-muted-foreground">
                  {search || statusFilter !== "all"
                    ? "No invoices match your filter."
                    : "No invoices yet. Create your first invoice to get started."}
                </p>
                {!search && statusFilter === "all" && (
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={startNewInvoice}
                      className="inline-flex items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" /> Create Invoice
                    </button>
                  </div>
                )}
              </div>
            ) : (
              invoices.map((inv) => {
                const active = !creatingNew && inv.id === selectedId;
                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => {
                      setCreatingNew(false);
                      setSelectedId(inv.id);
                      setMobilePane("detail");
                    }}
                    className={cn(
                      "w-full text-left px-3.5 py-3 transition-colors cursor-pointer",
                      active ? "bg-accent/80" : "hover:bg-accent/40",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold font-mono text-foreground truncate">
                        {inv.invoice_number}
                      </span>
                      <span
                        className={cn(
                          "px-1.5 py-0.5 rounded border text-[10px] font-semibold uppercase tracking-wide",
                          STATUS_BADGE[inv.effective_status],
                        )}
                      >
                        {inv.effective_status}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-medium text-foreground truncate">
                      {inv.client_company || inv.client_name || "No client"}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                      <span>Due {inv.due_date}</span>
                      <span className="font-semibold text-foreground tabular-nums">
                        {formatMoney(inv.total, inv.currency)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right Pane: Editor & Live Print Preview */}
        <main
          className={cn(
            "flex-1 flex-col min-w-0 min-h-0 bg-secondary/20",
            mobilePane === "list" ? "hidden md:flex" : "flex",
          )}
        >
          {form ? (
            <>
              {/* Workspace Toolbar */}
              <div className="no-print shrink-0 border-b border-border bg-card/80 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMobilePane("list")}
                    className="md:hidden inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs font-medium text-foreground hover:bg-accent cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> List
                  </button>
                  <div className="flex items-center gap-1 rounded-md bg-secondary p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setWorkspaceMode("edit")}
                    className={cn(
                      "inline-flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer",
                      workspaceMode === "edit"
                        ? "bg-card text-foreground font-medium shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <PenLine className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkspaceMode("split")}
                    className={cn(
                      "hidden xl:inline-flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer",
                      workspaceMode === "split"
                        ? "bg-card text-foreground font-medium shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Split
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkspaceMode("preview")}
                    className={cn(
                      "inline-flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer",
                      workspaceMode === "preview"
                        ? "bg-card text-foreground font-medium shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Eye className="h-3.5 w-3.5" /> Preview
                  </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={saveMutation.isPending}
                    onClick={() => saveMutation.mutate(form)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-opacity",
                      dirty || form.id === null
                        ? "bg-primary text-primary-foreground hover:opacity-90"
                        : "border border-border bg-card text-foreground hover:bg-accent",
                    )}
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saveMutation.isPending
                      ? "Saving…"
                      : form.id === null
                        ? "Create Invoice"
                        : dirty
                          ? "Save Changes"
                          : "Saved"}
                  </button>

                  {form.id !== null && (
                    <>
                      {form.status === "draft" && (
                        <button
                          type="button"
                          onClick={() => statusMutation.mutate({ id: form.id!, status: "sent" })}
                          className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium hover:bg-accent cursor-pointer"
                        >
                          <Send className="h-3.5 w-3.5 text-sky-400" /> Mark Sent
                        </button>
                      )}
                      {form.status !== "paid" && form.status !== "void" && (
                        <button
                          type="button"
                          onClick={() => statusMutation.mutate({ id: form.id!, status: "paid" })}
                          className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium hover:bg-accent cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Mark Paid
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium hover:bg-accent cursor-pointer"
                        title="Print or Save as PDF"
                      >
                        <Printer className="h-3.5 w-3.5" /> Print / PDF
                      </button>
                      <a
                        href={`/api/invoices/${form.id}/html?download=1`}
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium hover:bg-accent"
                        title="Download standalone HTML invoice"
                      >
                        <Download className="h-3.5 w-3.5" /> HTML
                      </a>
                      <button
                        type="button"
                        onClick={() => duplicateMutation.mutate(form.id!)}
                        className="p-1.5 rounded-md border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
                        title="Duplicate invoice"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Delete invoice ${form.invoice_number}?`)) {
                            deleteMutation.mutate(form.id!);
                          }
                        }}
                        className="p-1.5 rounded-md border border-border bg-card text-muted-foreground hover:text-destructive hover:bg-accent cursor-pointer"
                        title="Delete invoice"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Editor + Paper Preview Canvas */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                <div
                  className={cn(
                    "mx-auto grid gap-6",
                    workspaceMode === "split"
                      ? "max-w-[1440px] grid-cols-1 xl:grid-cols-2 items-start"
                      : "max-w-3xl grid-cols-1",
                  )}
                >
                  {(workspaceMode === "edit" || workspaceMode === "split") && (
                    <div className="no-print">
                      <InvoiceEditor
                        form={form}
                        businesses={businesses}
                        clients={clients}
                        paymentMethods={paymentMethods}
                        onManageBusinesses={() => setSettingsTab("businesses")}
                        onManagePaymentMethods={() => setSettingsTab("payments")}
                        onChange={(next) => {
                          setForm(next);
                          setDirty(true);
                        }}
                      />
                    </div>
                  )}

                  {/* Always keep InvoicePaper in DOM during print even if user is in Edit tab */}
                  <div
                    className={cn(
                      workspaceMode === "edit" ? "hidden print:block" : "block",
                    )}
                  >
                    <InvoicePaper invoice={form} profile={profile} />
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="no-print flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <div className="h-12 w-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                <FileText className="h-6 w-6" />
              </div>
              <h2 className="text-base font-semibold">Select an invoice or create a new one</h2>
              <p className="text-xs text-muted-foreground max-w-sm">
                Draft itemized invoices with live A4/Letter preview, instant PDF printing, client
                reuse, and local SQLite persistence.
              </p>
              <button
                type="button"
                onClick={startNewInvoice}
                className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-xs font-medium text-primary-foreground hover:opacity-90 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> New Invoice
              </button>
            </div>
          )}
        </main>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={cn(
            "no-print fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium shadow-lg",
            toast.kind === "err"
              ? "bg-destructive text-white border-destructive"
              : "bg-card text-foreground border-border",
          )}
        >
          {toast.kind === "err" ? (
            <AlertCircle className="h-3.5 w-3.5" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
          )}
          {toast.text}
        </div>
      )}

      {/* Embedded ADI Messenger Drawer — kept mounted after first open so closing never resets chat state */}
      {assistantMounted && (
        <div
          className={cn(
            "no-print fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs",
            !showAssistantDrawer && "hidden",
          )}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAssistantDrawer(false);
          }}
        >
          <div className="flex h-full w-full max-w-4xl flex-col border-l border-border bg-card shadow-2xl">
            <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <MessageSquare className="h-4 w-4 text-primary" />
                <span>Chat with Assistant</span>
                <span className="text-muted-foreground font-normal">
                  · {supportingPartsQuery.data?.agent.id ?? "invoice-assistant"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <a
                  href={`https://app.adi/embed/messanger/full?agents=${encodeURIComponent(
                    supportingPartsQuery.data?.agent.id ?? "invoice-assistant",
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 rounded text-muted-foreground hover:text-foreground"
                  title="Open in new tab"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setShowAssistantDrawer(false)}
                  className="p-1 rounded text-muted-foreground hover:text-foreground cursor-pointer"
                  title="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <iframe
              src={`https://app.adi/embed/messanger/full?agents=${encodeURIComponent(
                supportingPartsQuery.data?.agent.id ?? "invoice-assistant",
              )}`}
              title="Invoice Assistant Messenger"
              className="flex-1 w-full border-0 bg-background"
              allow="clipboard-read; clipboard-write; microphone"
            />
          </div>
        </div>
      )}

      {/* Modals */}
      {settingsTab && profile && (
        <SettingsModal
          initialTab={settingsTab}
          profile={profile}
          businesses={businesses}
          brandingPresets={brandingPresets}
          paymentMethods={paymentMethods}
          clients={clients}
          supportingParts={supportingPartsQuery.data ?? null}
          saving={profileMutation.isPending}
          onSaveProfile={(patch) => profileMutation.mutate(patch)}
          onCreateBusiness={async (input) => {
            const res = await invoiceApi.createBusiness(input);
            invalidateAll();
            notify(`Created preset "${res.business.name}"`);
          }}
          onUpdateBusiness={async (id, patch) => {
            const res = await invoiceApi.updateBusiness(id, patch);
            invalidateAll();
            notify(`Updated preset "${res.business.name}"`);
          }}
          onDeleteBusiness={async (id) => {
            try {
              await invoiceApi.deleteBusiness(id);
              if (businessFilter === id) setBusinessFilter(null);
              invalidateAll();
              notify("Preset deleted");
            } catch (err) {
              notify(err instanceof Error ? err.message : "Unable to delete preset", "err");
            }
          }}
          onApplyPreset={async (id) => {
            const res = await invoiceApi.applyBrandingPreset(id);
            qc.invalidateQueries({ queryKey: ["profile"] });
            notify(`Applied preset "${res.preset.name}"`);
          }}
          onCreatePreset={async (input) => {
            const res = await invoiceApi.createBrandingPreset(input);
            qc.invalidateQueries({ queryKey: ["branding-presets"] });
            notify(`Saved preset "${res.preset.name}"`);
          }}
          onDeletePreset={async (id) => {
            await invoiceApi.deleteBrandingPreset(id);
            qc.invalidateQueries({ queryKey: ["branding-presets"] });
            notify("Preset deleted");
          }}
          onCreatePaymentMethod={async (input) => {
            const res = await invoiceApi.createPaymentMethod(input);
            qc.invalidateQueries({ queryKey: ["payment-methods"] });
            notify(`Saved payment method "${res.payment_method.label}"`);
          }}
          onSetDefaultPaymentMethod={async (id) => {
            await invoiceApi.updatePaymentMethod(id, { is_default: true });
            qc.invalidateQueries({ queryKey: ["payment-methods"] });
            notify("Updated default payment method");
          }}
          onDeletePaymentMethod={async (id) => {
            await invoiceApi.deletePaymentMethod(id);
            qc.invalidateQueries({ queryKey: ["payment-methods"] });
            notify("Payment method removed");
          }}
          onCreateClient={async (input) => {
            await invoiceApi.createClient(input);
            qc.invalidateQueries({ queryKey: ["clients"] });
            notify(`Added client ${input.name}`);
          }}
          onDeleteClient={async (id) => {
            await invoiceApi.deleteClient(id);
            qc.invalidateQueries({ queryKey: ["clients"] });
            notify("Client removed");
          }}
          onClose={() => setSettingsTab(null)}
        />
      )}
    </div>
  );
}
