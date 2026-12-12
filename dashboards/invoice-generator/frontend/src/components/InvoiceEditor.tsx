import { Building2, CreditCard, Plus, Trash2 } from "lucide-react";
import type {
  BusinessRow,
  ClientRow,
  DiscountType,
  InvoiceStatus,
  LineItemDraft,
  PaymentMethodRow,
} from "@/lib/types";
import { formatMoney, roundMoney } from "@/lib/utils";
import { computeLiveTotals, type PreviewInvoiceData } from "./InvoicePaper";

const CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD", "CHF", "JPY", "UAH", "PLN"];

export interface InvoiceFormState extends PreviewInvoiceData {
  id: number | null;
  business_id: number | null;
  client_id: number | null;
}

interface InvoiceEditorProps {
  form: InvoiceFormState;
  businesses: BusinessRow[];
  clients: ClientRow[];
  paymentMethods: PaymentMethodRow[];
  onManageBusinesses?: () => void;
  onManagePaymentMethods?: () => void;
  onChange: (next: InvoiceFormState) => void;
}

const inputCls =
  "w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring";
const labelCls = "block text-[11px] font-medium uppercase tracking-wider text-muted-foreground mb-1";

export function InvoiceEditor({
  form,
  businesses,
  clients,
  paymentMethods,
  onManageBusinesses,
  onManagePaymentMethods,
  onChange,
}: InvoiceEditorProps) {
  const totals = computeLiveTotals(form);
  const fmt = (n: number) => formatMoney(n, form.currency);

  const patch = (partial: Partial<InvoiceFormState>) => {
    onChange({ ...form, ...partial });
  };

  const handleSelectBusiness = (bizIdRaw: string) => {
    if (!bizIdRaw) {
      patch({ business_id: null });
      return;
    }
    const id = Number(bizIdRaw);
    const biz = businesses.find((b) => b.id === id);
    if (!biz) return;
    const linkedPm = biz.default_payment_method_id
      ? paymentMethods.find((m) => m.id === biz.default_payment_method_id)
      : null;
    patch({
      business_id: biz.id,
      issuer_name: biz.company_name,
      issuer_email: biz.email,
      issuer_phone: biz.phone,
      issuer_address: biz.address,
      issuer_tax_id: biz.tax_id,
      currency: biz.default_currency || form.currency,
      tax_rate: biz.default_tax_rate,
      notes: biz.default_notes || form.notes,
      payment_details: linkedPm?.details || biz.payment_details || form.payment_details,
      accent_color: biz.accent_color,
      header_style: biz.header_style,
      font_style: biz.font_style,
      logo_url: biz.logo_url,
    });
  };

  const handleSelectClient = (clientIdRaw: string) => {
    if (!clientIdRaw) {
      patch({ client_id: null });
      return;
    }
    const id = Number(clientIdRaw);
    const client = clients.find((c) => c.id === id);
    if (!client) return;
    patch({
      client_id: client.id,
      client_name: client.name,
      client_company: client.company,
      client_email: client.email,
      client_address: client.address,
      client_tax_id: client.tax_id,
      currency: client.currency || form.currency,
    });
  };

  const updateItem = (idx: number, partial: Partial<LineItemDraft>) => {
    const next = form.items.map((it, i) => (i === idx ? { ...it, ...partial } : it));
    patch({ items: next });
  };

  const addItem = () => {
    patch({
      items: [...form.items, { description: "", quantity: 1, unit: "hrs", unit_price: 0 }],
    });
  };

  const removeItem = (idx: number) => {
    if (form.items.length <= 1) return;
    patch({ items: form.items.filter((_, i) => i !== idx) });
  };

  const selectedBusiness = businesses.find((b) => b.id === form.business_id) ?? null;

  return (
    <div className="space-y-5">
      {/* Business + Design + Payment Combo Selector */}
      <section className="rounded-lg border border-border bg-card p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5 text-primary" /> Business Combo (Issuer · Design · Payment)
          </h3>
          {onManageBusinesses && (
            <button
              type="button"
              onClick={onManageBusinesses}
              className="text-[11px] text-primary hover:underline cursor-pointer"
            >
              Manage combos
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {businesses.map((biz) => {
            const active = biz.id === form.business_id;
            return (
              <button
                key={biz.id}
                type="button"
                onClick={() => handleSelectBusiness(String(biz.id))}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                  active
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border bg-background/60 text-muted-foreground hover:text-foreground hover:border-primary/40"
                }`}
              >
                <span
                  className="h-3 w-3 rounded-full shrink-0 border border-black/15"
                  style={{ backgroundColor: biz.accent_color }}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-foreground leading-tight truncate">
                    {biz.name}
                  </div>
                  <div className="text-[10px] text-muted-foreground truncate">
                    {[
                      biz.branding_preset_name || biz.header_style,
                      biz.payment_method_label || biz.default_currency,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {selectedBusiness && (
          <div className="text-[11px] text-muted-foreground pt-0.5">
            Issuing as <strong className="text-foreground">{form.issuer_name}</strong>
            {form.issuer_tax_id ? ` · ${form.issuer_tax_id}` : ""}
          </div>
        )}
      </section>

      {/* Basics */}
      <section className="rounded-lg border border-border bg-card p-4 space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Invoice Details
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className={labelCls}>Invoice #</label>
            <input
              type="text"
              className={inputCls}
              value={form.invoice_number}
              placeholder="Auto-generated"
              onChange={(e) => patch({ invoice_number: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Status</label>
            <select
              className={inputCls}
              value={form.status}
              onChange={(e) =>
                patch({
                  status: e.target.value as InvoiceStatus,
                  effective_status: e.target.value as InvoiceStatus,
                })
              }
            >
              <option value="draft">Draft</option>
              <option value="sent">Sent</option>
              <option value="paid">Paid</option>
              <option value="void">Void</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Issue Date</label>
            <input
              type="date"
              className={inputCls}
              value={form.issue_date}
              onChange={(e) => patch({ issue_date: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Due Date</label>
            <input
              type="date"
              className={inputCls}
              value={form.due_date}
              onChange={(e) => patch({ due_date: e.target.value })}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div className="sm:col-span-2">
            <label className={labelCls}>Saved Client</label>
            <select
              className={inputCls}
              value={form.client_id ?? ""}
              onChange={(e) => handleSelectClient(e.target.value)}
            >
              <option value="">— Custom / One-off Client —</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company ? `${c.company} (${c.name})` : c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Currency</label>
            <select
              className={inputCls}
              value={form.currency}
              onChange={(e) => patch({ currency: e.target.value })}
            >
              {CURRENCIES.map((cur) => (
                <option key={cur} value={cur}>
                  {cur}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Bill To & From */}
      <section className="rounded-lg border border-border bg-card p-4 space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Bill To
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>Client Company</label>
            <input
              type="text"
              className={inputCls}
              placeholder="Acme Corp"
              value={form.client_company}
              onChange={(e) => patch({ client_company: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Contact Name</label>
            <input
              type="text"
              className={inputCls}
              placeholder="Jane Doe"
              value={form.client_name}
              onChange={(e) => patch({ client_name: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Client Email</label>
            <input
              type="email"
              className={inputCls}
              placeholder="ap@acme.example"
              value={form.client_email}
              onChange={(e) => patch({ client_email: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Client Tax / VAT ID</label>
            <input
              type="text"
              className={inputCls}
              placeholder="Optional"
              value={form.client_tax_id}
              onChange={(e) => patch({ client_tax_id: e.target.value })}
            />
          </div>
        </div>
        <div>
          <label className={labelCls}>Client Address</label>
          <textarea
            rows={2}
            className={inputCls}
            placeholder="Street, City, Postal Code, Country"
            value={form.client_address}
            onChange={(e) => patch({ client_address: e.target.value })}
          />
        </div>
      </section>

      {/* Line Items */}
      <section className="rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Line Items
          </h3>
          <button
            type="button"
            onClick={addItem}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary px-2.5 py-1 text-xs font-medium text-foreground hover:bg-accent transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Add Item
          </button>
        </div>

        <div className="space-y-2">
          {form.items.map((item, idx) => {
            const lineAmt = roundMoney(
              Math.max(0, item.quantity || 0) * Math.max(0, item.unit_price || 0),
            );
            return (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 items-center rounded-md border border-border/70 bg-background/50 p-2"
              >
                <div className="col-span-12 sm:col-span-5">
                  <input
                    type="text"
                    className={inputCls}
                    placeholder="Service or product description"
                    value={item.description}
                    onChange={(e) => updateItem(idx, { description: e.target.value })}
                  />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className={`${inputCls} text-right tabular-nums`}
                    placeholder="Qty"
                    value={item.quantity}
                    onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                  />
                </div>
                <div className="col-span-3 sm:col-span-1">
                  <input
                    type="text"
                    className={inputCls}
                    placeholder="unit"
                    value={item.unit}
                    onChange={(e) => updateItem(idx, { unit: e.target.value })}
                  />
                </div>
                <div className="col-span-5 sm:col-span-2">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className={`${inputCls} text-right tabular-nums`}
                    placeholder="Rate"
                    value={item.unit_price}
                    onChange={(e) => updateItem(idx, { unit_price: Number(e.target.value) })}
                  />
                </div>
                <div className="col-span-10 sm:col-span-1 text-right text-xs font-semibold tabular-nums text-foreground">
                  {fmt(lineAmt)}
                </div>
                <div className="col-span-2 sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={form.items.length <= 1}
                    onClick={() => removeItem(idx)}
                    title="Remove line item"
                    className="p-1.5 rounded text-muted-foreground hover:text-destructive disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Adjustments & Totals */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-border">
          <div>
            <label className={labelCls}>Discount</label>
            <div className="flex gap-1.5">
              <input
                type="number"
                min="0"
                step="0.01"
                className={`${inputCls} text-right tabular-nums`}
                value={form.discount_value}
                onChange={(e) => patch({ discount_value: Number(e.target.value) })}
              />
              <select
                className="rounded-md border border-input bg-background px-2 py-1.5 text-sm text-foreground"
                value={form.discount_type}
                onChange={(e) => patch({ discount_type: e.target.value as DiscountType })}
              >
                <option value="percent">%</option>
                <option value="fixed">{form.currency}</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Tax Rate (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.1"
              className={`${inputCls} text-right tabular-nums`}
              value={form.tax_rate}
              onChange={(e) => patch({ tax_rate: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className={labelCls}>Shipping / Extra Fee</label>
            <input
              type="number"
              min="0"
              step="0.01"
              className={`${inputCls} text-right tabular-nums`}
              value={form.shipping}
              onChange={(e) => patch({ shipping: Number(e.target.value) })}
            />
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-x-6 gap-y-1 pt-2 text-xs text-muted-foreground">
          <span>
            Subtotal: <strong className="text-foreground tabular-nums">{fmt(totals.subtotal)}</strong>
          </span>
          {totals.discountAmount > 0 && (
            <span>
              Discount: <strong className="text-foreground tabular-nums">-{fmt(totals.discountAmount)}</strong>
            </span>
          )}
          {totals.taxAmount > 0 && (
            <span>
              Tax: <strong className="text-foreground tabular-nums">{fmt(totals.taxAmount)}</strong>
            </span>
          )}
          <span className="text-sm">
            Total:{" "}
            <strong className="text-primary font-bold tabular-nums">{fmt(totals.total)}</strong>
          </span>
        </div>
      </section>

      {/* Payment & Notes */}
      <section className="rounded-lg border border-border bg-card p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className={`${labelCls} mb-0`}>Payment Instructions</label>
            {onManagePaymentMethods && (
              <button
                type="button"
                onClick={onManagePaymentMethods}
                className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline cursor-pointer"
              >
                <CreditCard className="h-3 w-3" /> Manage saved
              </button>
            )}
          </div>
          {paymentMethods.length > 0 && (
            <select
              className={inputCls}
              value=""
              onChange={(e) => {
                const pm = paymentMethods.find((m) => m.id === Number(e.target.value));
                if (pm) patch({ payment_details: pm.details });
              }}
            >
              <option value="">Insert saved payment method…</option>
              {paymentMethods.map((pm) => (
                <option key={pm.id} value={pm.id}>
                  {pm.label}
                  {pm.currency ? ` (${pm.currency})` : ""}
                  {pm.is_default ? " ★" : ""}
                </option>
              ))}
            </select>
          )}
          <textarea
            rows={3}
            className={inputCls}
            placeholder="Bank details, IBAN, wire instructions..."
            value={form.payment_details}
            onChange={(e) => patch({ payment_details: e.target.value })}
          />
        </div>
        <div>
          <label className={labelCls}>Notes / Terms</label>
          <textarea
            rows={paymentMethods.length > 0 ? 5 : 3}
            className={inputCls}
            placeholder="Thank you for your business!"
            value={form.notes}
            onChange={(e) => patch({ notes: e.target.value })}
          />
        </div>
      </section>
    </div>
  );
}
