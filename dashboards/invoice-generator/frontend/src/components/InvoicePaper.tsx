import type {
  BusinessProfile,
  DiscountType,
  FontStyle,
  HeaderStyle,
  InvoiceStatus,
  LineItemDraft,
} from "@/lib/types";
import { formatMoney, roundMoney } from "@/lib/utils";

export interface PreviewInvoiceData {
  invoice_number: string;
  status: InvoiceStatus;
  effective_status: InvoiceStatus;
  issue_date: string;
  due_date: string;
  currency: string;
  issuer_name: string;
  issuer_email: string;
  issuer_phone: string;
  issuer_address: string;
  issuer_tax_id: string;
  client_name: string;
  client_company: string;
  client_email: string;
  client_address: string;
  client_tax_id: string;
  discount_type: DiscountType;
  discount_value: number;
  tax_rate: number;
  shipping: number;
  notes: string;
  payment_details: string;
  accent_color?: string;
  header_style?: HeaderStyle | "";
  font_style?: FontStyle | "";
  logo_url?: string;
  items: LineItemDraft[];
}

export function computeLiveTotals(data: PreviewInvoiceData) {
  const items = data.items.map((it) => {
    const qty = Number.isFinite(it.quantity) ? Math.max(0, it.quantity) : 0;
    const price = Number.isFinite(it.unit_price) ? Math.max(0, it.unit_price) : 0;
    return { ...it, amount: roundMoney(qty * price) };
  });
  const subtotal = roundMoney(items.reduce((s, it) => s + it.amount, 0));
  const discVal = Number.isFinite(data.discount_value) ? Math.max(0, data.discount_value) : 0;
  const discountAmount =
    data.discount_type === "percent"
      ? roundMoney((subtotal * Math.min(100, discVal)) / 100)
      : roundMoney(Math.min(subtotal, discVal));
  const taxable = roundMoney(Math.max(0, subtotal - discountAmount));
  const taxRate = Number.isFinite(data.tax_rate) ? Math.max(0, Math.min(100, data.tax_rate)) : 0;
  const taxAmount = roundMoney((taxable * taxRate) / 100);
  const shipping = roundMoney(Number.isFinite(data.shipping) ? Math.max(0, data.shipping) : 0);
  const total = roundMoney(taxable + taxAmount + shipping);
  return { items, subtotal, discountAmount, taxAmount, shipping, total };
}

export function InvoicePaper({
  invoice,
  profile,
  className = "",
}: {
  invoice: PreviewInvoiceData;
  profile?: BusinessProfile | null;
  className?: string;
}) {
  const rawAccent = invoice.accent_color || profile?.accent_color || "#E8532A";
  const accent = /^#[0-9a-fA-F]{3,8}$/.test(rawAccent) ? rawAccent : "#E8532A";
  const headerStyle = (invoice.header_style || profile?.header_style || "bar") as HeaderStyle;
  const fontStyle = (invoice.font_style || profile?.font_style || "sans") as FontStyle;
  const logoUrl = (invoice.logo_url ?? profile?.logo_url ?? "").trim();
  const fontFamily =
    fontStyle === "serif"
      ? 'Georgia, Cambria, "Times New Roman", Times, serif'
      : fontStyle === "mono"
        ? "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
        : '"Geist", system-ui, -apple-system, sans-serif';
  const totals = computeLiveTotals(invoice);
  const fmt = (n: number) => formatMoney(n, invoice.currency);
  const isBanner = headerStyle === "banner";

  return (
    <div
      className={`print-only-sheet bg-white text-[#17150F] rounded-lg shadow-lg border border-black/10 overflow-hidden ${className}`}
      style={{
        borderTop: headerStyle === "bar" ? `5px solid ${accent}` : undefined,
        fontFamily,
      }}
    >
      {/* Header */}
      <div
        className={`flex flex-wrap justify-between items-start gap-4 sm:gap-6 text-[13px] leading-relaxed ${
          isBanner
            ? "px-5 sm:px-10 py-6 sm:py-7 text-white"
            : headerStyle === "minimal"
              ? "px-5 sm:px-10 pt-6 sm:pt-8 pb-4 sm:pb-5 border-b border-[#EAE8E3]"
              : "px-5 sm:px-10 pt-6 sm:pt-10 pb-2"
        }`}
        style={isBanner ? { backgroundColor: accent } : undefined}
      >
        <div className="space-y-1 max-w-sm">
          {logoUrl && (
            <img
              src={logoUrl}
              alt=""
              className="max-h-10 max-w-[150px] object-contain mb-2 block"
            />
          )}
          <h2 className={`text-xl font-bold tracking-tight ${isBanner ? "text-white" : "text-[#17150F]"}`}>
            {invoice.issuer_name || profile?.company_name || "Your Business"}
          </h2>
          {invoice.issuer_address && (
            <p className={`whitespace-pre-line ${isBanner ? "text-white/80" : "text-[#66635C]"}`}>
              {invoice.issuer_address}
            </p>
          )}
          <div className={`space-y-0.5 ${isBanner ? "text-white/80" : "text-[#66635C]"}`}>
            {invoice.issuer_email && <div>{invoice.issuer_email}</div>}
            {invoice.issuer_phone && <div>{invoice.issuer_phone}</div>}
            {invoice.issuer_tax_id && <div>Tax ID: {invoice.issuer_tax_id}</div>}
          </div>
        </div>

        <div className="text-right space-y-1.5">
          <div
            className="text-[11px] font-bold uppercase tracking-[0.14em]"
            style={{ color: isBanner ? "rgba(255,255,255,0.85)" : accent }}
          >
            Invoice
          </div>
          <div className={`text-2xl font-bold tracking-tight ${isBanner ? "text-white" : "text-[#17150F]"}`}>
            {invoice.invoice_number || "DRAFT"}
          </div>
          {invoice.effective_status === "paid" && (
            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[#E6F7EE] text-[#15803D]">
              Paid
            </span>
          )}
          {invoice.effective_status === "overdue" && (
            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[#FDECEC] text-[#B91C1C]">
              Overdue
            </span>
          )}
          {invoice.effective_status === "void" && (
            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[#EFEFEF] text-[#525252]">
              Void
            </span>
          )}
          <div className="grid grid-cols-2 gap-x-5 gap-y-1 pt-2 text-xs text-right">
            <span className={isBanner ? "text-white/75" : "text-[#7A766E]"}>Issue date</span>
            <span className={`font-semibold ${isBanner ? "text-white" : "text-[#17150F]"}`}>
              {invoice.issue_date || "—"}
            </span>
            <span className={isBanner ? "text-white/75" : "text-[#7A766E]"}>Due date</span>
            <span className={`font-semibold ${isBanner ? "text-white" : "text-[#17150F]"}`}>
              {invoice.due_date || "—"}
            </span>
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-10 pt-5 sm:pt-6 space-y-6 sm:space-y-7 text-[13px] leading-relaxed">

        {/* Bill To + Amount Due */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-5 border-y border-[#EAE8E3]">
          <div className="space-y-1">
            <div className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#8A867E]">
              Bill To
            </div>
            <div className="font-semibold text-[#17150F] text-sm">
              {invoice.client_company || invoice.client_name || "Select or enter a client"}
            </div>
            {invoice.client_company && invoice.client_name && (
              <div className="text-[#17150F]">{invoice.client_name}</div>
            )}
            {invoice.client_address && (
              <p className="text-[#66635C] whitespace-pre-line">{invoice.client_address}</p>
            )}
            {invoice.client_email && <div className="text-[#66635C]">{invoice.client_email}</div>}
            {invoice.client_tax_id && (
              <div className="text-[#66635C]">Tax ID: {invoice.client_tax_id}</div>
            )}
          </div>

          <div className="sm:text-right flex flex-col sm:items-end justify-center">
            <div className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#8A867E]">
              Amount Due ({invoice.currency})
            </div>
            <div
              className="text-3xl font-bold tracking-tight mt-1 tabular-nums"
              style={{ color: accent }}
            >
              {fmt(totals.total)}
            </div>
          </div>
        </div>

        {/* Line Items Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b-2 border-[#17150F] text-[10.5px] font-semibold uppercase tracking-wider text-[#7A766E]">
                <th className="py-2.5 pr-3 text-left">Description</th>
                <th className="py-2.5 px-2 text-right whitespace-nowrap">Qty</th>
                <th className="py-2.5 px-2 text-right whitespace-nowrap">Rate</th>
                <th className="py-2.5 pl-2 text-right whitespace-nowrap">Amount</th>
              </tr>
            </thead>
            <tbody>
              {totals.items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-[#8A867E] italic">
                    No line items yet
                  </td>
                </tr>
              ) : (
                totals.items.map((it, idx) => (
                  <tr key={idx} className="border-b border-[#EFECE6]">
                    <td className="py-3 pr-3 align-top text-[#17150F]">
                      {it.description || <span className="text-[#9A968E] italic">Untitled item</span>}
                    </td>
                    <td className="py-3 px-2 align-top text-right whitespace-nowrap tabular-nums">
                      {it.quantity}
                      {it.unit ? <span className="text-[#8A867E] text-xs ml-1">{it.unit}</span> : null}
                    </td>
                    <td className="py-3 px-2 align-top text-right whitespace-nowrap tabular-nums">
                      {fmt(it.unit_price)}
                    </td>
                    <td className="py-3 pl-2 align-top text-right whitespace-nowrap font-semibold tabular-nums">
                      {fmt(it.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="ml-auto w-full max-w-[270px] space-y-1.5 text-[13px]">
          <div className="flex justify-between py-1">
            <span className="text-[#66635C]">Subtotal</span>
            <span className="tabular-nums">{fmt(totals.subtotal)}</span>
          </div>
          {totals.discountAmount > 0 && (
            <div className="flex justify-between py-1">
              <span className="text-[#66635C]">
                Discount{invoice.discount_type === "percent" ? ` (${invoice.discount_value}%)` : ""}
              </span>
              <span className="tabular-nums">-{fmt(totals.discountAmount)}</span>
            </div>
          )}
          {invoice.tax_rate > 0 && (
            <div className="flex justify-between py-1">
              <span className="text-[#66635C]">Tax ({invoice.tax_rate}%)</span>
              <span className="tabular-nums">{fmt(totals.taxAmount)}</span>
            </div>
          )}
          {totals.shipping > 0 && (
            <div className="flex justify-between py-1">
              <span className="text-[#66635C]">Shipping / Fees</span>
              <span className="tabular-nums">{fmt(totals.shipping)}</span>
            </div>
          )}
          <div className="flex justify-between pt-3 mt-2 border-t-2 border-[#17150F] text-base font-bold">
            <span>Total ({invoice.currency})</span>
            <span className="tabular-nums">{fmt(totals.total)}</span>
          </div>
        </div>

        {/* Payment & Notes */}
        {(invoice.payment_details || invoice.notes) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-5 border-t border-[#EAE8E3] text-xs">
            <div>
              {invoice.payment_details && (
                <>
                  <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#8A867E] mb-1.5">
                    Payment Instructions
                  </div>
                  <p className="text-[#66635C] whitespace-pre-line">{invoice.payment_details}</p>
                </>
              )}
            </div>
            <div>
              {invoice.notes && (
                <>
                  <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#8A867E] mb-1.5">
                    Notes
                  </div>
                  <p className="text-[#66635C] whitespace-pre-line">{invoice.notes}</p>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
