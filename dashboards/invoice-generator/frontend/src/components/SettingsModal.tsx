import { useState } from "react";
import {
  Bot,
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  Palette,
  Plus,
  Star,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import type {
  BrandingPresetRow,
  BusinessProfile,
  FontStyle,
  HeaderStyle,
  PaymentMethodRow,
  PaymentMethodType,
  SupportingPartsStatus,
} from "@/lib/types";

export type SettingsTab = "profile" | "branding" | "payments" | "agent";

interface SettingsModalProps {
  initialTab?: SettingsTab;
  profile: BusinessProfile;
  brandingPresets: BrandingPresetRow[];
  paymentMethods: PaymentMethodRow[];
  supportingParts: SupportingPartsStatus | null;
  saving: boolean;
  onSaveProfile: (patch: Partial<BusinessProfile>) => void;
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

export function SettingsModal({
  initialTab = "profile",
  profile,
  brandingPresets,
  paymentMethods,
  supportingParts,
  saving,
  onSaveProfile,
  onApplyPreset,
  onCreatePreset,
  onDeletePreset,
  onCreatePaymentMethod,
  onSetDefaultPaymentMethod,
  onDeletePaymentMethod,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [draft, setDraft] = useState<BusinessProfile>(profile);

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

  const patch = (p: Partial<BusinessProfile>) => setDraft((cur) => ({ ...cur, ...p }));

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

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: "profile", label: "Business", icon: <Building2 className="h-3.5 w-3.5" /> },
    { id: "branding", label: "Branding", icon: <Palette className="h-3.5 w-3.5" /> },
    { id: "payments", label: "Payments", icon: <CreditCard className="h-3.5 w-3.5" /> },
    { id: "agent", label: "AI Agent", icon: <Bot className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs no-print">
      <div className="w-full max-w-2xl rounded-xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-border">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-semibold">Settings</h2>
            <div className="flex gap-1 rounded-md bg-secondary p-0.5 text-xs">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded cursor-pointer transition-colors ${
                    tab === t.id
                      ? "bg-card text-foreground shadow-xs font-medium"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t.icon} {t.label}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {tab === "profile" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Company / Studio Name</label>
                  <input
                    className={inputCls}
                    value={draft.company_name}
                    onChange={(e) => patch({ company_name: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Billing Email</label>
                  <input
                    className={inputCls}
                    value={draft.email}
                    onChange={(e) => patch({ email: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Phone</label>
                  <input
                    className={inputCls}
                    value={draft.phone}
                    onChange={(e) => patch({ phone: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Tax / VAT / EIN ID</label>
                  <input
                    className={inputCls}
                    value={draft.tax_id}
                    onChange={(e) => patch({ tax_id: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>Business Address</label>
                <textarea
                  rows={2}
                  className={inputCls}
                  value={draft.address}
                  onChange={(e) => patch({ address: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className={labelCls}>Prefix</label>
                  <input
                    className={inputCls}
                    value={draft.invoice_prefix}
                    onChange={(e) => patch({ invoice_prefix: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Next #</label>
                  <input
                    type="number"
                    min={1}
                    className={inputCls}
                    value={draft.next_number}
                    onChange={(e) => patch({ next_number: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Currency</label>
                  <input
                    className={inputCls}
                    value={draft.default_currency}
                    onChange={(e) => patch({ default_currency: e.target.value.toUpperCase() })}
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
                    value={draft.default_tax_rate}
                    onChange={(e) => patch({ default_tax_rate: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Due Days</label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    className={inputCls}
                    value={draft.default_due_days}
                    onChange={(e) => patch({ default_due_days: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Fallback Payment Instructions</label>
                  <textarea
                    rows={3}
                    className={inputCls}
                    value={draft.payment_details}
                    onChange={(e) => patch({ payment_details: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Default Invoice Notes</label>
                  <textarea
                    rows={3}
                    className={inputCls}
                    value={draft.default_notes}
                    onChange={(e) => patch({ default_notes: e.target.value })}
                  />
                </div>
              </div>
            </>
          )}

          {tab === "branding" && (
            <div className="space-y-5">
              {/* Preset Gallery */}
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
                          {/* Mini Invoice Thumbnail */}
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

              {/* Active Branding Customizer */}
              <div className="rounded-lg border border-border bg-secondary/40 p-3.5 space-y-3">
                <div className="text-xs font-semibold text-foreground">Customize Active Style</div>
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
                    placeholder="Save current style as preset (e.g. Q4 Brand)…"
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
                    Set as default for new invoices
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
                    links above to insert them into invoices in one click.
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
          {(tab === "profile" || tab === "branding") && (
            <button
              type="button"
              disabled={saving}
              onClick={() => onSaveProfile(draft)}
              className="rounded-md bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving…" : tab === "branding" ? "Save Branding" : "Save Profile"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
