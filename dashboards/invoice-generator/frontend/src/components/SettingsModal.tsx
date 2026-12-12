import { useState } from "react";
import { Bot, Building2, CheckCircle2, X, XCircle } from "lucide-react";
import type { BusinessProfile, SupportingPartsStatus } from "@/lib/types";

interface SettingsModalProps {
  profile: BusinessProfile;
  supportingParts: SupportingPartsStatus | null;
  saving: boolean;
  onSave: (patch: Partial<BusinessProfile>) => void;
  onClose: () => void;
}

const inputCls =
  "w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring";
const labelCls = "block text-[11px] font-medium uppercase tracking-wider text-muted-foreground mb-1";

export function SettingsModal({
  profile,
  supportingParts,
  saving,
  onSave,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<"profile" | "agent">("profile");
  const [draft, setDraft] = useState<BusinessProfile>(profile);

  const patch = (p: Partial<BusinessProfile>) => setDraft((cur) => ({ ...cur, ...p }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs no-print">
      <div className="w-full max-w-2xl rounded-xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border">
          <div className="flex items-center gap-4">
            <h2 className="text-sm font-semibold">Settings</h2>
            <div className="flex gap-1 rounded-md bg-secondary p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTab("profile")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded cursor-pointer transition-colors ${
                  tab === "profile"
                    ? "bg-card text-foreground shadow-xs font-medium"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Building2 className="h-3.5 w-3.5" /> Business Profile
              </button>
              <button
                type="button"
                onClick={() => setTab("agent")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded cursor-pointer transition-colors ${
                  tab === "agent"
                    ? "bg-card text-foreground shadow-xs font-medium"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Bot className="h-3.5 w-3.5" /> AI Assistant
              </button>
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
          {tab === "profile" ? (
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
                  <label className={labelCls}>Default Payment Instructions</label>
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

              <div className="flex items-center gap-3">
                <label className={`${labelCls} mb-0`}>Invoice Accent Color</label>
                <input
                  type="color"
                  value={draft.accent_color}
                  onChange={(e) => patch({ accent_color: e.target.value })}
                  className="h-7 w-10 rounded border border-input bg-transparent cursor-pointer"
                />
                <span className="text-xs font-mono text-muted-foreground">{draft.accent_color}</span>
              </div>
            </>
          ) : (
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
          {tab === "profile" && (
            <button
              type="button"
              disabled={saving}
              onClick={() => onSave(draft)}
              className="rounded-md bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving…" : "Save Profile"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
