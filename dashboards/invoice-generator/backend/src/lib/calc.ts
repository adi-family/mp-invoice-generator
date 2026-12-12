// Pure invoice calculation and formatting helpers — zero I/O, easily unit-tested.

export type DiscountType = "percent" | "fixed";
export type InvoiceStatus = "draft" | "sent" | "paid" | "overdue" | "void";

export interface LineItemInput {
  description: string;
  quantity: number;
  unit?: string;
  unit_price: number;
}

export interface ComputedLineItem extends LineItemInput {
  unit: string;
  amount: number;
}

export interface InvoiceTotalsInput {
  items: LineItemInput[];
  discount_type: DiscountType;
  discount_value: number;
  tax_rate: number;
  shipping?: number;
}

export interface InvoiceTotals {
  items: ComputedLineItem[];
  subtotal: number;
  discount_amount: number;
  taxable_amount: number;
  tax_amount: number;
  shipping: number;
  total: number;
}

export function roundMoney(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function computeInvoiceTotals(input: InvoiceTotalsInput): InvoiceTotals {
  const items: ComputedLineItem[] = input.items.map((it) => {
    const qty = Number.isFinite(it.quantity) ? Math.max(0, it.quantity) : 0;
    const price = Number.isFinite(it.unit_price) ? Math.max(0, it.unit_price) : 0;
    return {
      description: it.description,
      quantity: qty,
      unit: (it.unit ?? "").trim(),
      unit_price: roundMoney(price),
      amount: roundMoney(qty * price),
    };
  });

  const subtotal = roundMoney(items.reduce((acc, it) => acc + it.amount, 0));

  const rawDiscount = Number.isFinite(input.discount_value) ? Math.max(0, input.discount_value) : 0;
  let discountAmount = 0;
  if (input.discount_type === "percent") {
    const clampedPct = Math.min(100, rawDiscount);
    discountAmount = roundMoney((subtotal * clampedPct) / 100);
  } else {
    discountAmount = roundMoney(Math.min(subtotal, rawDiscount));
  }

  const taxableAmount = roundMoney(Math.max(0, subtotal - discountAmount));
  const rawTaxRate = Number.isFinite(input.tax_rate) ? Math.max(0, Math.min(100, input.tax_rate)) : 0;
  const taxAmount = roundMoney((taxableAmount * rawTaxRate) / 100);
  const shipping = roundMoney(Number.isFinite(input.shipping ?? 0) ? Math.max(0, input.shipping ?? 0) : 0);
  const total = roundMoney(taxableAmount + taxAmount + shipping);

  return {
    items,
    subtotal,
    discount_amount: discountAmount,
    taxable_amount: taxableAmount,
    tax_amount: taxAmount,
    shipping,
    total,
  };
}

export function formatInvoiceNumber(prefix: string, seq: number, year = new Date().getUTCFullYear()): string {
  const cleanPrefix = prefix.trim() || "INV-";
  const padded = String(Math.max(1, Math.floor(seq))).padStart(3, "0");
  return `${cleanPrefix}${year}-${padded}`;
}

export function formatIsoDate(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function addDaysIso(isoDate: string, days: number): string {
  const base = Date.parse(`${isoDate}T00:00:00.000Z`);
  if (!Number.isFinite(base)) {
    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + days);
    return formatIsoDate(fallback);
  }
  const next = new Date(base + days * 86_400_000);
  return formatIsoDate(next);
}

/**
 * Returns the effective display status: a `sent` invoice whose due_date is strictly before `todayIso`
 * is surfaced as `overdue`.
 */
export function resolveEffectiveStatus(
  status: InvoiceStatus,
  dueDate: string,
  todayIso: string = formatIsoDate(),
): InvoiceStatus {
  if (status === "sent" && dueDate && /^\d{4}-\d{2}-\d{2}$/.test(dueDate) && dueDate < todayIso) {
    return "overdue";
  }
  return status;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  CAD: "CA$",
  AUD: "A$",
  CHF: "CHF ",
  JPY: "¥",
  UAH: "₴",
  PLN: "zł",
};

export function formatMoney(amount: number, currency = "USD"): string {
  const code = (currency || "USD").toUpperCase();
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: code === "JPY" ? 0 : 2,
      maximumFractionDigits: code === "JPY" ? 0 : 2,
    }).format(Number.isFinite(amount) ? amount : 0);
  } catch {
    const sym = CURRENCY_SYMBOLS[code] ?? `${code} `;
    return `${sym}${roundMoney(amount).toFixed(2)}`;
  }
}
