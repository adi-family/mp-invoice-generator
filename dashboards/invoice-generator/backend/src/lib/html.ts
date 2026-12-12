// Standalone print-ready HTML invoice renderer and CSV ledger exporter.

import { formatMoney } from "./calc.ts";
import type { BusinessProfile, BusinessRow, HeaderStyle, FontStyle, InvoiceDetail, InvoiceRow } from "./db.ts";

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function nl2br(text: string): string {
  return escapeHtml(text).replaceAll("\n", "<br />");
}

function safeAccent(color: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : "#E8532A";
}

function safeLogoUrl(url: string | undefined): string {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://") || trimmed.startsWith("data:image/")) {
    return trimmed;
  }
  return "";
}

function fontStack(fontStyle: BusinessProfile["font_style"] | undefined): string {
  if (fontStyle === "serif") {
    return 'Georgia, Cambria, "Times New Roman", Times, serif';
  }
  if (fontStyle === "mono") {
    return 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  }
  return '-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif';
}

export function renderInvoiceHtml(
  invoice: InvoiceDetail,
  profile: BusinessProfile,
  business?: BusinessRow | null,
): string {
  const accent = safeAccent(invoice.accent_color || business?.accent_color || profile.accent_color);
  const headerStyle = (invoice.header_style || business?.header_style || profile.header_style || "bar") as HeaderStyle;
  const fontStyle = (invoice.font_style || business?.font_style || profile.font_style || "sans") as FontStyle;
  const family = fontStack(fontStyle);
  const logoUrl = safeLogoUrl(invoice.logo_url || business?.logo_url || profile.logo_url);
  const fmt = (n: number) => formatMoney(n, invoice.currency);

  const itemRows = invoice.items
    .map(
      (it) => `
      <tr>
        <td class="desc">${escapeHtml(it.description)}</td>
        <td class="num">${it.quantity}${it.unit ? ` <span class="unit">${escapeHtml(it.unit)}</span>` : ""}</td>
        <td class="num">${escapeHtml(fmt(it.unit_price))}</td>
        <td class="num amount">${escapeHtml(fmt(it.amount))}</td>
      </tr>`,
    )
    .join("");

  const statusBadge =
    invoice.effective_status === "paid"
      ? `<span class="badge paid">PAID</span>`
      : invoice.effective_status === "overdue"
        ? `<span class="badge overdue">OVERDUE</span>`
        : invoice.effective_status === "void"
          ? `<span class="badge void">VOID</span>`
          : "";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Invoice ${escapeHtml(invoice.invoice_number)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 36px 24px;
      background: #F4F3F0;
      color: #17150F;
      font-family: ${family};
      font-size: 13.5px;
      line-height: 1.55;
      -webkit-font-smoothing: antialiased;
    }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
      background: #FFFFFF;
      border-radius: 10px;
      box-shadow: 0 12px 36px rgba(0, 0, 0, 0.08);
      overflow: hidden;
      ${headerStyle === "bar" ? `border-top: 5px solid ${accent};` : ""}
    }
    .body-pad {
      padding: 40px 52px 48px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 24px;
      ${
        headerStyle === "banner"
          ? `background: ${accent}; color: #FFFFFF; padding: 36px 52px; margin-bottom: 0;`
          : headerStyle === "minimal"
            ? `padding: 40px 52px 24px; border-bottom: 1px solid #EAE8E3;`
            : `padding: 44px 52px 12px;`
      }
    }
    .header .muted { color: ${headerStyle === "banner" ? "rgba(255,255,255,0.82)" : "#66635C"}; }
    .header .inv-label { color: ${headerStyle === "banner" ? "rgba(255,255,255,0.85)" : accent}; }
    .logo { max-height: 44px; max-width: 160px; object-fit: contain; margin-bottom: 10px; display: block; }
    .brand h1 {
      margin: 0 0 6px;
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -0.02em;
    }
    .muted { color: #66635C; }
    .meta { text-align: right; }
    .inv-label {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: ${accent};
    }
    .inv-number {
      font-size: 24px;
      font-weight: 700;
      margin: 2px 0 8px;
      letter-spacing: -0.02em;
    }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
    }
    .badge.paid { background: #E6F7EE; color: #15803D; }
    .badge.overdue { background: #FDECEC; color: #B91C1C; }
    .badge.void { background: #EFEFEF; color: #525252; }
    .parties {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 32px;
      padding: 20px 0;
      border-top: 1px solid #EAE8E3;
      border-bottom: 1px solid #EAE8E3;
      margin-bottom: 28px;
    }
    .section-title {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #8A867E;
      margin-bottom: 6px;
    }
    .dates {
      display: grid;
      grid-template-columns: repeat(2, auto);
      gap: 6px 24px;
      justify-content: end;
      margin-top: 8px;
      font-size: 13px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 24px;
    }
    thead th {
      text-align: left;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #7A766E;
      padding: 10px 8px;
      border-bottom: 1.5px solid #17150F;
    }
    thead th.num, tbody td.num { text-align: right; white-space: nowrap; }
    tbody td {
      padding: 12px 8px;
      border-bottom: 1px solid #EFECE6;
      vertical-align: top;
    }
    tbody td.amount { font-weight: 600; }
    .unit { color: #8A867E; font-size: 12px; }
    .totals {
      width: 280px;
      margin-left: auto;
      margin-bottom: 32px;
    }
    .totals-row {
      display: flex;
      justify-content: space-between;
      padding: 6px 0;
      font-size: 13.5px;
    }
    .totals-row.grand {
      margin-top: 8px;
      padding-top: 12px;
      border-top: 2px solid #17150F;
      font-size: 17px;
      font-weight: 700;
    }
    .footer-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 28px;
      padding-top: 20px;
      border-top: 1px solid #EAE8E3;
      font-size: 12.5px;
    }
    @media print {
      body { background: #FFFFFF; padding: 0; }
      .sheet { box-shadow: none; border-radius: 0; max-width: none; }
      .body-pad { padding: 24px 28px; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div class="brand">
        ${logoUrl ? `<img class="logo" src="${escapeHtml(logoUrl)}" alt="" />` : ""}
        <h1>${escapeHtml(invoice.issuer_name || profile.company_name || "Invoice")}</h1>
        <div class="muted">
          ${invoice.issuer_address ? `<div>${nl2br(invoice.issuer_address)}</div>` : ""}
          ${invoice.issuer_email ? `<div>${escapeHtml(invoice.issuer_email)}</div>` : ""}
          ${invoice.issuer_phone ? `<div>${escapeHtml(invoice.issuer_phone)}</div>` : ""}
          ${invoice.issuer_tax_id ? `<div>Tax ID: ${escapeHtml(invoice.issuer_tax_id)}</div>` : ""}
        </div>
      </div>
      <div class="meta">
        <div class="inv-label">Invoice</div>
        <div class="inv-number">${escapeHtml(invoice.invoice_number)}</div>
        ${statusBadge}
        <div class="dates">
          <span class="muted">Issue date</span><strong>${escapeHtml(invoice.issue_date)}</strong>
          <span class="muted">Due date</span><strong>${escapeHtml(invoice.due_date)}</strong>
        </div>
      </div>
    </div>

    <div class="body-pad">
    <div class="parties">
      <div>
        <div class="section-title">Bill To</div>
        <strong>${escapeHtml(invoice.client_company || invoice.client_name || "—")}</strong>
        ${invoice.client_company && invoice.client_name ? `<div>${escapeHtml(invoice.client_name)}</div>` : ""}
        <div class="muted">
          ${invoice.client_address ? `<div>${nl2br(invoice.client_address)}</div>` : ""}
          ${invoice.client_email ? `<div>${escapeHtml(invoice.client_email)}</div>` : ""}
          ${invoice.client_tax_id ? `<div>Tax ID: ${escapeHtml(invoice.client_tax_id)}</div>` : ""}
        </div>
      </div>
      <div style="text-align:right">
        <div class="section-title">Amount Due (${escapeHtml(invoice.currency)})</div>
        <div style="font-size:28px;font-weight:700;letter-spacing:-0.02em;color:${accent};">
          ${escapeHtml(fmt(invoice.total))}
        </div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th class="num">Qty</th>
          <th class="num">Rate</th>
          <th class="num">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${itemRows}
      </tbody>
    </table>

    <div class="totals">
      <div class="totals-row"><span class="muted">Subtotal</span><span>${escapeHtml(fmt(invoice.subtotal))}</span></div>
      ${
        invoice.discount_amount > 0
          ? `<div class="totals-row"><span class="muted">Discount${
              invoice.discount_type === "percent" ? ` (${invoice.discount_value}%)` : ""
            }</span><span>-${escapeHtml(fmt(invoice.discount_amount))}</span></div>`
          : ""
      }
      ${
        invoice.tax_rate > 0
          ? `<div class="totals-row"><span class="muted">Tax (${invoice.tax_rate}%)</span><span>${escapeHtml(fmt(invoice.tax_amount))}</span></div>`
          : ""
      }
      ${
        invoice.shipping > 0
          ? `<div class="totals-row"><span class="muted">Shipping / Fees</span><span>${escapeHtml(fmt(invoice.shipping))}</span></div>`
          : ""
      }
      <div class="totals-row grand"><span>Total (${escapeHtml(invoice.currency)})</span><span>${escapeHtml(fmt(invoice.total))}</span></div>
    </div>

    <div class="footer-grid">
      <div>
        ${
          invoice.payment_details
            ? `<div class="section-title">Payment Instructions</div><div class="muted">${nl2br(invoice.payment_details)}</div>`
            : ""
        }
      </div>
      <div>
        ${
          invoice.notes
            ? `<div class="section-title">Notes</div><div class="muted">${nl2br(invoice.notes)}</div>`
            : ""
        }
      </div>
    </div>
    </div>
  </div>
</body>
</html>`;
}

function csvCell(value: string | number | null | undefined): string {
  const s = value == null ? "" : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

export function renderInvoicesCsv(invoices: InvoiceRow[]): string {
  const header = [
    "invoice_number",
    "status",
    "issue_date",
    "due_date",
    "client_company",
    "client_name",
    "client_email",
    "currency",
    "subtotal",
    "discount_amount",
    "tax_rate",
    "tax_amount",
    "shipping",
    "total",
  ];
  const lines = [header.join(",")];
  for (const inv of invoices) {
    lines.push(
      [
        inv.invoice_number,
        inv.effective_status,
        inv.issue_date,
        inv.due_date,
        inv.client_company,
        inv.client_name,
        inv.client_email,
        inv.currency,
        inv.subtotal.toFixed(2),
        inv.discount_amount.toFixed(2),
        inv.tax_rate,
        inv.tax_amount.toFixed(2),
        inv.shipping.toFixed(2),
        inv.total.toFixed(2),
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}
