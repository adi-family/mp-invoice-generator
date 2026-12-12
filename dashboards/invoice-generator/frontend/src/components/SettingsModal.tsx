import { useState } from "react";
import {
  Bot,
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  Palette,
  PenLine,
  Plus,
  Star,
  Trash2,
  Users,
  X,
  XCircle,
} from "lucide-react";
import type {
  BrandingPresetRow,
  BusinessInput,
  BusinessProfile,
  BusinessRow,
  ClientRow,
  FontStyle,
  HeaderStyle,
  PaymentMethodRow,
  PaymentMethodType,
  SupportingPartsStatus,
} from "@/lib/types";
import { formatMoney } from "@/lib/utils";

export type SettingsTab = "businesses" | "branding" | "payments" | "clients" | "agent";

interface SettingsModalProps {
  initialTab?: SettingsTab;
  profile: BusinessProfile;
  businesses: BusinessRow[];
  brandingPresets: BrandingPresetRow[];
  paymentMethods: PaymentMethodRow[];
  clients: ClientRow[];
  supportingParts: SupportingPartsStatus | null;
  saving: boolean;
  onSaveProfile: (patch: Partial<BusinessProfile>) => void;
  onCreateBusiness: (input: BusinessInput) => Promise<void>;
  onUpdateBusiness: (id: number, patch: Partial<BusinessInput>) => Promise<void>;
  onDeleteBusiness: (id: number) => Promise<void>;
  onApplyPreset: (id: number) => Promise<void>;
  onCreatePreset: (input: {
    name: string;
    accent_color: string;
    header_style: HeaderStyle;
    font_style: FontStyle;
    logo_url: string;
  }) => Promise<void>;
  onDeletePreset: (id: number) => Promise<void>;
  onCreatePaymentMethod: (input: {
    label: string;
    method_type: PaymentMethodType;
    details: string;
    currency: string;
    is_default: boolean;
  }) => Promise<void>;
  onSetDefaultPaymentMethod: (id: number) => Promise<void>;
  onDeletePaymentMethod: (id: number) => Promise<void>;
  onCreateClient: (input: Partial<ClientRow> & { name: string }) => Promise<void>;
  onDeleteClient: (id: number) => Promise<void>;
  onClose: () => void;
}

const inputCls =
  "w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring";
const labelCls = "block text-[11px] font-medium uppercase tracking-wider text-muted-foreground mb-1";

const METHOD_TYPES: Array<{ value: PaymentMethodType; label: string }> = [
  { value: "bank", label: "Bank / ACH / Wire" },
  { value: "sepa", label: "SEPA / IBAN" },
  { value: "paypal", label: "PayPal" },
  { value: "card", label: "Card / Stripe Link" },
  { value: "crypto", label: "Crypto / USDC" },
  { value: "other", label: "Other" },
];

interface BusinessDraft {
  id: number | null;
  name: string;
  company_name: string;
  email: string;
  phone: string;
  address: string;
  tax_id: string;
  default_currency: string;
  default_tax_rate: number;
  default_due_days: number;
  invoice_prefix: string;
  next_number: number;
  default_notes: string;
  branding_preset_id: number | null;
  accent_color: string;
  header_style: HeaderStyle;
  font_style: FontStyle;
  logo_url: string;
  default_payment_method_id: number | null;
  payment_details: string;
  is_default: boolean;
}

function emptyBusinessDraft(
  presets: BrandingPresetRow[],
  paymentMethods: PaymentMethodRow[],
): BusinessDraft {
  const preset = presets[0] ?? null;
  const pm = paymentMethods.find((m) => m.is_default === 1) ?? paymentMethods[0] ?? null;
  return {
    id: null,
    name: "",
    company_name: "",
    email: "",
    phone: "",
    address: "",
    tax_id: "",
    default_currency: pm?.currency || "USD",
    default_tax_rate: 0,
    default_due_days: 14,
    invoice_prefix: "INV-",
    next_number: 1,
    default_notes: "Thank you for your business. Please include the invoice number on your transfer.",
    branding_preset_id: preset?.id ?? null,
    accent_color: preset?.accent_color ?? "#E8532A",
    header_style: preset?.header_style ?? "bar",
    font_style: preset?.font_style ?? "sans",
    logo_url: preset?.logo_url ?? "",
    default_payment_method_id: pm?.id ?? null,
    payment_details: pm?.details ?? "",
    is_default: false,
  };
}

function rowToBusinessDraft(b: BusinessRow): BusinessDraft {
  return {
    id: b.id,
    name: b.name,
    company_name: b.company_name,
    email: b.email,
    phone: b.phone,
    address: b.address,
    tax_id: b.tax_id,
    default_currency: b.default_currency,
    default_tax_rate: b.default_tax_rate,
    default_due_days: b.default_due_days,
    invoice_prefix: b.invoice_prefix,
    next_number: b.next_number,
    default_notes: b.default_notes,
    branding_preset_id: b.branding_preset_id,
    accent_color: b.accent_color,
    header_style: b.header_style,
    font_style: b.font_style,
    logo_url: b.logo_url,
    default_payment_method_id: b.default_payment_method_id,
    payment_details: b.payment_details,
    is_default: b.is_default === 1,
  };
}

export function SettingsModal({
  initialTab = "businesses",
  profile,
  businesses,
  brandingPresets,
  paymentMethods,
  clients,
  supportingParts,
  saving,
  onSaveProfile,
  onCreateBusiness,
  onUpdateBusiness,
  onDeleteBusiness,
  onApplyPreset,
  onCreatePreset,
  onDeletePreset,
  onCreatePaymentMethod,
  onSetDefaultPaymentMethod,
  onDeletePaymentMethod,
  onCreateClient,
  onDeleteClient,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [draft, setDraft] = useState<BusinessProfile>(profile);

  // Business Combo editor state (null = list view, object = creating or editing a combo)
  const [bizDraft, setBizDraft] = useState<BusinessDraft | null>(null);
  const [bizBusy, setBizBusy] = useState(false);

  // New branding preset form
  const [presetName, setPresetName] = useState("");
  const [presetBusy, setPresetBusy] = useState(false);

  // New payment method form
  const [pmLabel, setPmLabel] = useState("");
  const [pmType, setPmType] = useState<PaymentMethodType>("bank");
  const [pmCurrency, setPmCurrency] = useState(profile.default_currency || "USD");
  const [pmDetails, setPmDetails] = useState("");
  const [pmDefault, setPmDefault] = useState(paymentMethods.length === 0);
  const [pmBusy, setPmBusy] = useState(false);

  // New client form
  const [clientName, setClientName] = useState("");
  const [clientCompany, setClientCompany] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientAddress, setClientAddress] = useState("");
  const [clientTaxId, setClientTaxId] = useState("");
  const [clientCurrency, setClientCurrency] = useState(profile.default_currency || "USD");
  const [clientBusy, setClientBusy] = useState(false);

  const patch = (p: Partial<BusinessProfile>) => setDraft((cur) => ({ ...cur, ...p }));
  const patchBiz = (p: Partial<BusinessDraft>) =>
    setBizDraft((cur) => (cur ? { ...cur, ...p } : cur));

  const handleSaveBusinessCombo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bizDraft || !bizDraft.name.trim() || !bizDraft.company_name.trim()) return;
    setBizBusy(true);
    try {
      const payload: BusinessInput = {
        name: bizDraft.name.trim(),
        company_name: bizDraft.company_name.trim(),
        email: bizDraft.email,
        phone: bizDraft.phone,
        address: bizDraft.address,
        tax_id: bizDraft.tax_id,
        default_currency: bizDraft.default_currency,
        default_tax_rate: bizDraft.default_tax_rate,
        default_due_days: bizDraft.default_due_days,
        invoice_prefix: bizDraft.invoice_prefix,
        next_number: bizDraft.next_number,
        default_notes: bizDraft.default_notes,
        branding_preset_id: bizDraft.branding_preset_id,
        accent_color: bizDraft.accent_color,
        header_style: bizDraft.header_style,
        font_style: bizDraft.font_style,
        logo_url: bizDraft.logo_url,
        default_payment_method_id: bizDraft.default_payment_method_id,
        payment_details: bizDraft.payment_details,
        is_default: bizDraft.is_default,
      };
      if (bizDraft.id === null) {
        await onCreateBusiness(payload);
      } else {
        await onUpdateBusiness(bizDraft.id, payload);
      }
      setBizDraft(null);
    } finally {
      setBizBusy(false);
    }
  };

  const handleSaveCustomPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    setPresetBusy(true);
    try {
      await onCreatePreset({
        name: presetName.trim(),
        accent_color: draft.accent_color,
        header_style: draft.header_style,
        font_style: draft.font_style,
        logo_url: draft.logo_url,
      });
      setPresetName("");
    } finally {
      setPresetBusy(false);
    }
  };

  const handleAddPaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pmLabel.trim() || !pmDetails.trim()) return;
    setPmBusy(true);
    try {
      await onCreatePaymentMethod({
        label: pmLabel.trim(),
        method_type: pmType,
        details: pmDetails.trim(),
        currency: pmCurrency.trim().toUpperCase(),
        is_default: pmDefault,
      });
      setPmLabel("");
      setPmDetails("");
      setPmDefault(false);
    } finally {
      setPmBusy(false);
    }
  };

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) return;
    setClientBusy(true);
    try {
      await onCreateClient({
        name: clientName.trim(),
        company: clientCompany,
        email: clientEmail,
        address: clientAddress,
        tax_id: clientTaxId,
        currency: clientCurrency,
      });
      setClientName("");
      setClientCompany("");
      setClientEmail("");
      setClientAddress("");
      setClientTaxId("");
    } finally {
      setClientBusy(false);
    }
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: "businesses", label: `Presets (${businesses.length})`, icon: <Building2 className="h-3.5 w-3.5" /> },
    { id: "branding", label: "Designs", icon: <Palette className="h-3.5 w-3.5" /> },
    { id: "payments", label: "Payments", icon: <CreditCard className="h-3.5 w-3.5" /> },
    { id: "clients", label: `Clients (${clients.length})`, icon: <Users className="h-3.5 w-3.5" /> },
    { id: "agent", label: "AI Agent", icon: <Bot className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs no-print">
      <div className="w-full max-w-3xl rounded-xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 px-4 sm:px-5 py-3.5 border-b border-border">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Settings</h2>
            <button
              type="button"
              onClick={onClose}
              className="sm:hidden p-1 rounded text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex gap-1 overflow-x-auto max-w-full rounded-md bg-secondary p-0.5 text-xs">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    if (t.id !== "businesses") setBizDraft(null);
                  }}
                  className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-2.5 py-1 rounded cursor-pointer transition-colors ${
                    tab === t.id
                      ? "bg-card text-foreground shadow-xs font-medium"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t.icon} {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="hidden sm:block p-1 rounded text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* BUSINESS + DESIGN + PAYMENT COMBOS TAB */}
          {tab === "businesses" && (
            <div className="space-y-4">
              {!bizDraft ? (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-muted-foreground">
                      Each preset pairs a <strong>Business Entity</strong> +{" "}
                      <strong>Design</strong> + <strong>Default Payment Method</strong>. Pick
                      any preset on an invoice to switch all three at once.
                    </p>
                    <button
                      type="button"
                      onClick={() => setBizDraft(emptyBusinessDraft(brandingPresets, paymentMethods))}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" /> New Preset
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {businesses.map((biz) => (
                      <div
                        key={biz.id}
                        className="rounded-lg border border-border bg-background/60 overflow-hidden flex flex-col"
                      >
                        {/* Mini design header bar */}
                        {biz.header_style === "banner" ? (
                          <div
                            className="h-7 px-3 flex items-center justify-between text-white text-[10px] font-semibold uppercase tracking-wider"
                            style={{ backgroundColor: biz.accent_color }}
                          >
                            <span className="truncate">{biz.company_name}</span>
                            <span>{biz.invoice_prefix}###</span>
                          </div>
                        ) : biz.header_style === "bar" ? (
                          <div className="h-1.5 w-full" style={{ backgroundColor: biz.accent_color }} />
                        ) : (
                          <div className="h-1 w-full bg-border" />
                        )}

                        <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="h-2.5 w-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: biz.accent_color }}
                                />
                                <span className="text-sm font-semibold text-foreground truncate">
                                  {biz.name}
                                </span>
                              </div>
                              {biz.is_default === 1 && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-primary/15 text-primary text-[10px] font-semibold shrink-0">
                                  <Star className="h-2.5 w-2.5 fill-current" /> Default
                                </span>
                              )}
                            </div>

                            <div className="text-xs text-muted-foreground truncate">
                              {biz.company_name}
                              {biz.tax_id ? ` · ${biz.tax_id}` : ""}
                            </div>

                            {/* Combo pills: Design + Payment + Currency */}
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-secondary text-[10.5px] text-foreground">
                                <Palette className="h-3 w-3 text-muted-foreground" />
                                {biz.branding_preset_name || `${biz.header_style} · ${biz.font_style}`}
                              </span>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-secondary text-[10.5px] text-foreground">
                                <CreditCard className="h-3 w-3 text-muted-foreground" />
                                {biz.payment_method_label || "Custom payment"}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-secondary text-[10.5px] font-mono text-muted-foreground">
                                {biz.default_currency} · {biz.invoice_prefix}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-border/70">
                            <span className="text-[11px] text-muted-foreground">
                              {biz.invoice_count ?? 0} invoice{(biz.invoice_count ?? 0) === 1 ? "" : "s"}
                            </span>
                            <div className="flex items-center gap-1">
                              {biz.is_default !== 1 && (
                                <button
                                  type="button"
                                  onClick={() => onUpdateBusiness(biz.id, { is_default: true })}
                                  title="Set as default preset"
                                  className="p-1.5 rounded text-muted-foreground hover:text-primary cursor-pointer"
                                >
                                  <Star className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setBizDraft(rowToBusinessDraft(biz))}
                                className="inline-flex items-center gap-1 rounded border border-border bg-card px-2 py-1 text-[11px] font-medium hover:bg-accent cursor-pointer"
                              >
                                <PenLine className="h-3 w-3" /> Edit
                              </button>
                              {businesses.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteBusiness(biz.id)}
                                  title="Delete preset"
                                  className="p-1.5 rounded text-muted-foreground hover:text-destructive cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <form onSubmit={handleSaveBusinessCombo} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                      {bizDraft.id === null ? "New Preset" : `Edit: ${bizDraft.name}`}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setBizDraft(null)}
                      className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      ← Back to all presets
                    </button>
                  </div>

                  {/* 1. Business Identity */}
                  <div className="rounded-lg border border-border bg-secondary/30 p-3.5 space-y-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                      1 · Business Identity
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={labelCls}>Preset Label *</label>
                        <input
                          required
                          className={inputCls}
                          placeholder="e.g. Northstar US (USD) or EU Agency"
                          value={bizDraft.name}
                          onChange={(e) => patchBiz({ name: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Legal Company Name *</label>
                        <input
                          required
                          className={inputCls}
                          placeholder="Northstar Systems Studio LLC"
                          value={bizDraft.company_name}
                          onChange={(e) => patchBiz({ company_name: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Billing Email</label>
                        <input
                          className={inputCls}
                          value={bizDraft.email}
                          onChange={(e) => patchBiz({ email: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Tax / VAT / EIN ID</label>
                        <input
                          className={inputCls}
                          value={bizDraft.tax_id}
                          onChange={(e) => patchBiz({ tax_id: e.target.value })}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>Business Address</label>
                      <textarea
                        rows={2}
                        className={inputCls}
                        value={bizDraft.address}
                        onChange={(e) => patchBiz({ address: e.target.value })}
                      />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      <div>
                        <label className={labelCls}>Prefix</label>
                        <input
                          className={inputCls}
                          value={bizDraft.invoice_prefix}
                          onChange={(e) => patchBiz({ invoice_prefix: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Next #</label>
                        <input
                          type="number"
                          min={1}
                          className={inputCls}
                          value={bizDraft.next_number}
                          onChange={(e) => patchBiz({ next_number: Number(e.target.value) })}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Currency</label>
                        <input
                          className={`${inputCls} uppercase`}
                          value={bizDraft.default_currency}
                          onChange={(e) =>
                            patchBiz({ default_currency: e.target.value.toUpperCase() })
                          }
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Tax %</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.1"
                          className={inputCls}
                          value={bizDraft.default_tax_rate}
                          onChange={(e) => patchBiz({ default_tax_rate: Number(e.target.value) })}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Due Days</label>
                        <input
                          type="number"
                          min={0}
                          max={365}
                          className={inputCls}
                          value={bizDraft.default_due_days}
                          onChange={(e) => patchBiz({ default_due_days: Number(e.target.value) })}
                        />
                      </div>
                    </div>
                  </div>

                  {/* 2. Linked Design Preset */}
                  <div className="rounded-lg border border-border bg-secondary/30 p-3.5 space-y-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                      2 · Design / Branding
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={labelCls}>Branding Preset</label>
                        <select
                          className={inputCls}
                          value={bizDraft.branding_preset_id ?? ""}
                          onChange={(e) => {
                            const id = e.target.value ? Number(e.target.value) : null;
                            const preset = brandingPresets.find((p) => p.id === id);
                            patchBiz({
                              branding_preset_id: id,
                              ...(preset
                                ? {
                                    accent_color: preset.accent_color,
                                    header_style: preset.header_style,
                                    font_style: preset.font_style,
                                    ...(preset.logo_url ? { logo_url: preset.logo_url } : {}),
                                  }
                                : {}),
                            });
                          }}
                        >
                          <option value="">Custom design</option>
                          {brandingPresets.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.header_style} · {p.font_style})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className={labelCls}>Accent Color</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={bizDraft.accent_color}
                            onChange={(e) => patchBiz({ accent_color: e.target.value })}
                            className="h-8 w-10 rounded border border-input bg-transparent cursor-pointer shrink-0"
                          />
                          <input
                            className={`${inputCls} font-mono text-xs`}
                            value={bizDraft.accent_color}
                            onChange={(e) => patchBiz({ accent_color: e.target.value })}
                          />
                        </div>
                      </div>
                      <div>
                        <label className={labelCls}>Header Style</label>
                        <select
                          className={inputCls}
                          value={bizDraft.header_style}
                          onChange={(e) => patchBiz({ header_style: e.target.value as HeaderStyle })}
                        >
                          <option value="bar">Top Accent Bar</option>
                          <option value="banner">Full Accent Banner</option>
                          <option value="minimal">Minimal Hairline</option>
                        </select>
                      </div>
                      <div>
                        <label className={labelCls}>Typography</label>
                        <select
                          className={inputCls}
                          value={bizDraft.font_style}
                          onChange={(e) => patchBiz({ font_style: e.target.value as FontStyle })}
                        >
                          <option value="sans">Modern Sans</option>
                          <option value="serif">Editorial Serif</option>
                          <option value="mono">Technical Mono</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>Logo URL / Data URI (optional)</label>
                      <input
                        className={inputCls}
                        placeholder="https://example.com/logo.svg"
                        value={bizDraft.logo_url}
                        onChange={(e) => patchBiz({ logo_url: e.target.value })}
                      />
                    </div>
                  </div>

                  {/* 3. Linked Payment Method */}
                  <div className="rounded-lg border border-border bg-secondary/30 p-3.5 space-y-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                      3 · Default Payment Method
                    </div>
                    <div>
                      <label className={labelCls}>Saved Payment Method</label>
                      <select
                        className={inputCls}
                        value={bizDraft.default_payment_method_id ?? ""}
                        onChange={(e) => {
                          const id = e.target.value ? Number(e.target.value) : null;
                          const pm = paymentMethods.find((m) => m.id === id);
                          patchBiz({
                            default_payment_method_id: id,
                            ...(pm ? { payment_details: pm.details } : {}),
                          });
                        }}
                      >
                        <option value="">Custom payment instructions</option>
                        {paymentMethods.map((pm) => (
                          <option key={pm.id} value={pm.id}>
                            {pm.label}
                            {pm.currency ? ` (${pm.currency})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={labelCls}>Payment Instructions</label>
                        <textarea
                          rows={3}
                          className={inputCls}
                          value={bizDraft.payment_details}
                          onChange={(e) => patchBiz({ payment_details: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Default Notes</label>
                        <textarea
                          rows={3}
                          className={inputCls}
                          value={bizDraft.default_notes}
                          onChange={(e) => patchBiz({ default_notes: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bizDraft.is_default}
                        onChange={(e) => patchBiz({ is_default: e.target.checked })}
                      />
                      Set as default preset
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setBizDraft(null)}
                        className="rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-accent cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={bizBusy || !bizDraft.name.trim() || !bizDraft.company_name.trim()}
                        className="rounded-md bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      >
                        {bizBusy ? "Saving…" : bizDraft.id === null ? "Create Preset" : "Save Preset"}
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* BRANDING PRESETS TAB */}
          {tab === "branding" && (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-foreground">Branding Presets</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {brandingPresets.map((preset) => {
                    const isActive =
                      preset.accent_color.toLowerCase() === draft.accent_color.toLowerCase() &&
                      preset.header_style === draft.header_style &&
                      preset.font_style === draft.font_style;
                    return (
                      <div
                        key={preset.id}
                        className={`group relative rounded-lg border p-2.5 transition-colors ${
                          isActive
                            ? "border-primary bg-primary/5"
                            : "border-border bg-background/60 hover:border-primary/50"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={async () => {
                            await onApplyPreset(preset.id);
                            patch({
                              accent_color: preset.accent_color,
                              header_style: preset.header_style,
                              font_style: preset.font_style,
                              ...(preset.logo_url ? { logo_url: preset.logo_url } : {}),
                            });
                          }}
                          className="w-full text-left space-y-2 cursor-pointer"
                        >
                          <div className="h-12 w-full rounded border border-black/10 bg-white overflow-hidden">
                            {preset.header_style === "banner" ? (
                              <div
                                className="h-5 w-full px-2 flex items-center justify-between"
                                style={{ backgroundColor: preset.accent_color }}
                              >
                                <span className="h-1.5 w-8 rounded-full bg-white/80" />
                                <span className="h-1.5 w-4 rounded-full bg-white/60" />
                              </div>
                            ) : preset.header_style === "bar" ? (
                              <div
                                className="h-1.5 w-full"
                                style={{ backgroundColor: preset.accent_color }}
                              />
                            ) : (
                              <div className="h-4 w-full border-b border-black/10 px-2 flex items-center">
                                <span
                                  className="h-1 w-6 rounded-full"
                                  style={{ backgroundColor: preset.accent_color }}
                                />
                              </div>
                            )}
                            <div className="p-2 space-y-1">
                              <div className="h-1 w-12 rounded bg-black/15" />
                              <div className="h-1 w-20 rounded bg-black/10" />
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-medium text-foreground truncate">
                              {preset.name}
                            </span>
                            {isActive && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                          </div>
                          <div className="text-[10px] text-muted-foreground capitalize">
                            {preset.header_style} · {preset.font_style}
                          </div>
                        </button>

                        {!preset.is_builtin && (
                          <button
                            type="button"
                            onClick={() => onDeletePreset(preset.id)}
                            title="Delete custom preset"
                            className="absolute top-1.5 right-1.5 p-1 rounded bg-card/90 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-lg border border-border bg-secondary/40 p-3.5 space-y-3">
                <div className="text-xs font-semibold text-foreground">Create Custom Design Preset</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className={labelCls}>Accent Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={draft.accent_color}
                        onChange={(e) => patch({ accent_color: e.target.value })}
                        className="h-8 w-10 rounded border border-input bg-transparent cursor-pointer shrink-0"
                      />
                      <input
                        className={`${inputCls} font-mono text-xs`}
                        value={draft.accent_color}
                        onChange={(e) => patch({ accent_color: e.target.value })}
                      />
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Header Style</label>
                    <select
                      className={inputCls}
                      value={draft.header_style}
                      onChange={(e) => patch({ header_style: e.target.value as HeaderStyle })}
                    >
                      <option value="bar">Top Accent Bar</option>
                      <option value="banner">Full Accent Banner</option>
                      <option value="minimal">Minimal Hairline</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Typography</label>
                    <select
                      className={inputCls}
                      value={draft.font_style}
                      onChange={(e) => patch({ font_style: e.target.value as FontStyle })}
                    >
                      <option value="sans">Modern Sans</option>
                      <option value="serif">Editorial Serif</option>
                      <option value="mono">Technical Mono</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Logo URL or Data URI (optional)</label>
                  <input
                    className={inputCls}
                    placeholder="https://example.com/logo.svg or data:image/svg+xml,..."
                    value={draft.logo_url}
                    onChange={(e) => patch({ logo_url: e.target.value })}
                  />
                </div>

                <form onSubmit={handleSaveCustomPreset} className="flex gap-2 pt-1">
                  <input
                    className={inputCls}
                    placeholder="New preset name (e.g. Q4 Brand)…"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                  />
                  <button
                    type="submit"
                    disabled={presetBusy || !presetName.trim()}
                    className="shrink-0 inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-accent disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Save Preset
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* SAVED PAYMENT METHODS TAB */}
          {tab === "payments" && (
            <div className="space-y-4">
              <form
                onSubmit={handleAddPaymentMethod}
                className="rounded-lg border border-border bg-secondary/40 p-3.5 space-y-2.5"
              >
                <div className="text-xs font-semibold text-foreground">Add Saved Payment Method</div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    required
                    className={`${inputCls} sm:col-span-2`}
                    placeholder="Label (e.g. US ACH - Mercury) *"
                    value={pmLabel}
                    onChange={(e) => setPmLabel(e.target.value)}
                  />
                  <select
                    className={inputCls}
                    value={pmType}
                    onChange={(e) => setPmType(e.target.value as PaymentMethodType)}
                  >
                    {METHOD_TYPES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <input
                    className={`${inputCls} uppercase`}
                    placeholder="Currency (USD)"
                    value={pmCurrency}
                    onChange={(e) => setPmCurrency(e.target.value.toUpperCase())}
                  />
                </div>
                <textarea
                  required
                  rows={3}
                  className={inputCls}
                  placeholder="Bank name, routing/account or IBAN, PayPal email, or payment link…"
                  value={pmDetails}
                  onChange={(e) => setPmDetails(e.target.value)}
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pmDefault}
                      onChange={(e) => setPmDefault(e.target.checked)}
                    />
                    Set as default payment method
                  </label>
                  <button
                    type="submit"
                    disabled={pmBusy || !pmLabel.trim() || !pmDetails.trim()}
                    className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Save Method
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {paymentMethods.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6">
                    No saved payment methods yet. Add bank accounts, SEPA IBANs, PayPal, or payment
                    links above to pair them with Presets or insert into invoices.
                  </p>
                ) : (
                  paymentMethods.map((pm) => (
                    <div
                      key={pm.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-border bg-background/60 p-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-foreground">{pm.label}</span>
                          <span className="px-1.5 py-0.5 rounded bg-secondary text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                            {pm.method_type}
                          </span>
                          {pm.currency && (
                            <span className="px-1.5 py-0.5 rounded bg-secondary text-[10px] font-mono text-muted-foreground">
                              {pm.currency}
                            </span>
                          )}
                          {pm.is_default === 1 && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-primary/15 text-primary text-[10px] font-semibold">
                              <Star className="h-2.5 w-2.5 fill-current" /> Default
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground whitespace-pre-line">
                          {pm.details}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {pm.is_default !== 1 && (
                          <button
                            type="button"
                            onClick={() => onSetDefaultPaymentMethod(pm.id)}
                            title="Set as default"
                            className="p-1.5 rounded text-muted-foreground hover:text-primary cursor-pointer"
                          >
                            <Star className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeletePaymentMethod(pm.id)}
                          title="Delete payment method"
                          className="p-1.5 rounded text-muted-foreground hover:text-destructive cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* CLIENTS TAB */}
          {tab === "clients" && (
            <div className="space-y-4">
              <form
                onSubmit={handleAddClient}
                className="rounded-lg border border-border bg-secondary/40 p-3.5 space-y-2.5"
              >
                <div className="text-xs font-semibold text-foreground">Add New Client</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    required
                    className={inputCls}
                    placeholder="Contact name *"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                  />
                  <input
                    className={inputCls}
                    placeholder="Company"
                    value={clientCompany}
                    onChange={(e) => setClientCompany(e.target.value)}
                  />
                  <input
                    type="email"
                    className={inputCls}
                    placeholder="Email"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                  />
                  <input
                    className={`${inputCls} sm:col-span-2`}
                    placeholder="Billing address"
                    value={clientAddress}
                    onChange={(e) => setClientAddress(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <input
                      className={inputCls}
                      placeholder="Tax ID"
                      value={clientTaxId}
                      onChange={(e) => setClientTaxId(e.target.value)}
                    />
                    <input
                      className="w-20 rounded-md border border-input bg-background px-2 py-1.5 text-sm uppercase"
                      value={clientCurrency}
                      onChange={(e) => setClientCurrency(e.target.value.toUpperCase())}
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={clientBusy || !clientName.trim()}
                    className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Client
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {clients.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6">
                    No clients saved yet. Add one above to reuse their billing info across invoices.
                  </p>
                ) : (
                  clients.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-border bg-background/60 p-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-foreground truncate">
                          {c.company || c.name}
                          {c.company && (
                            <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                              · {c.name}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {[c.email, c.tax_id].filter(Boolean).join(" · ") || "No email"}
                        </div>
                        {c.address && (
                          <div className="text-xs text-muted-foreground/80 mt-0.5 whitespace-pre-line">
                            {c.address}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right text-xs">
                          <div className="font-semibold tabular-nums">
                            {formatMoney(c.total_billed ?? 0, c.currency || "USD")}
                          </div>
                          <div className="text-muted-foreground">
                            {c.invoice_count ?? 0} invoice{(c.invoice_count ?? 0) === 1 ? "" : "s"}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteClient(c.id)}
                          title="Delete client"
                          className="p-1.5 rounded text-muted-foreground hover:text-destructive cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* AI AGENT TAB */}
          {tab === "agent" && (
            <div className="space-y-4 text-sm">
              <p className="text-muted-foreground">
                This bundle ships an optional AI billing assistant (<code>invoice-assistant</code>)
                wired to the <code>invoice-cli</code> tool so you can draft invoices and check
                receivables directly from ADI chat.
              </p>

              <div className="rounded-lg border border-border bg-secondary/50 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium">CLI Tool (`invoice-cli`)</span>
                  {supportingParts?.tool.installed ? (
                    <span className="inline-flex items-center gap-1 text-emerald-500 font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Installed
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <XCircle className="h-3.5 w-3.5" /> Not detected
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-medium">Agent (`invoice-assistant`)</span>
                  {supportingParts?.agent.installed ? (
                    <span className="inline-flex items-center gap-1 text-emerald-500 font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {supportingParts.agent.runnable ? "Ready" : "Installed (attach an LLM backend)"}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <XCircle className="h-3.5 w-3.5" /> Not detected
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-border bg-background p-3 text-xs space-y-1.5">
                <div className="font-semibold text-foreground">Attach an LLM backend</div>
                <pre className="overflow-x-auto font-mono text-[11px] text-muted-foreground">
                  adi-mono agents save invoice-assistant --llm &lt;your-backend-id&gt;
                </pre>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 px-5 py-3 border-t border-border bg-secondary/40">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-accent cursor-pointer"
          >
            Close
          </button>
          {tab === "branding" && (
            <button
              type="button"
              disabled={saving}
              onClick={() => onSaveProfile(draft)}
              className="rounded-md bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving…" : "Apply to Default"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
