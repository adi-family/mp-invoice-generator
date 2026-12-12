import { afterEach, describe, expect, test } from "bun:test";
import {
  computeInvoiceTotals,
  formatInvoiceNumber,
  resolveEffectiveStatus,
} from "../dashboards/invoice-generator/backend/src/lib/calc.ts";
import { InvoiceStore } from "../dashboards/invoice-generator/backend/src/lib/db.ts";
import {
  renderInvoiceHtml,
  renderInvoicesCsv,
} from "../dashboards/invoice-generator/backend/src/lib/html.ts";
import { createInvoiceRoutes } from "../dashboards/invoice-generator/backend/src/routes/invoices.ts";

describe("calc helpers", () => {
  test("computes subtotal, percent discount, tax, shipping, and total accurately", () => {
    const res = computeInvoiceTotals({
      items: [
        { description: "Consulting", quantity: 10, unit: "hrs", unit_price: 150 },
        { description: "Setup", quantity: 1, unit: "flat", unit_price: 500 },
      ],
      discount_type: "percent",
      discount_value: 10,
      tax_rate: 8.25,
      shipping: 25,
    });

    expect(res.subtotal).toBe(2000);
    expect(res.discount_amount).toBe(200);
    expect(res.taxable_amount).toBe(1800);
    expect(res.tax_amount).toBe(148.5);
    expect(res.shipping).toBe(25);
    expect(res.total).toBe(1973.5);
  });

  test("clamps fixed discount to subtotal", () => {
    const res = computeInvoiceTotals({
      items: [{ description: "Item", quantity: 1, unit_price: 50 }],
      discount_type: "fixed",
      discount_value: 120,
      tax_rate: 20,
    });
    expect(res.discount_amount).toBe(50);
    expect(res.taxable_amount).toBe(0);
    expect(res.tax_amount).toBe(0);
    expect(res.total).toBe(0);
  });

  test("resolves overdue status only for sent invoices past due_date", () => {
    expect(resolveEffectiveStatus("sent", "2026-01-01", "2026-01-10")).toBe("overdue");
    expect(resolveEffectiveStatus("sent", "2026-01-10", "2026-01-10")).toBe("sent");
    expect(resolveEffectiveStatus("paid", "2026-01-01", "2026-01-10")).toBe("paid");
    expect(resolveEffectiveStatus("draft", "2026-01-01", "2026-01-10")).toBe("draft");
  });

  test("formats invoice numbers with padded sequence", () => {
    expect(formatInvoiceNumber("INV-", 7, 2026)).toBe("INV-2026-007");
    expect(formatInvoiceNumber("BILL-", 1234, 2026)).toBe("BILL-2026-1234");
  });
});

describe("InvoiceStore & HTTP API", () => {
  let store: InvoiceStore | null = null;

  afterEach(() => {
    store?.close();
    store = null;
  });

  test("creates clients, auto-numbers invoices, duplicates, and computes summary", async () => {
    store = new InvoiceStore(":memory:");
    const app = createInvoiceRoutes(() => store!);

    const health = await app.request("/health");
    expect(health.status).toBe(200);

    // Create a client
    const clientRes = await app.request("/clients", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Ada Lovelace",
        company: "Analytical Engines Ltd",
        email: "ada@engines.example",
        currency: "GBP",
      }),
    });
    expect(clientRes.status).toBe(201);
    const { client } = (await clientRes.json()) as { client: { id: number } };

    // Create invoice using client_id
    const invRes = await app.request("/invoices", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_id: client.id,
        tax_rate: 20,
        items: [
          { description: "Algorithm Design", quantity: 5, unit: "hrs", unit_price: 200 },
        ],
      }),
    });
    expect(invRes.status).toBe(201);
    const { invoice } = (await invRes.json()) as {
      invoice: { id: number; invoice_number: string; currency: string; total: number; client_company: string };
    };
    expect(invoice.invoice_number).toMatch(/^INV-\d{4}-001$/);
    expect(invoice.currency).toBe("GBP");
    expect(invoice.client_company).toBe("Analytical Engines Ltd");
    expect(invoice.total).toBe(1200);

    // Duplicate invoice -> gets next sequence number
    const dupRes = await app.request(`/invoices/${invoice.id}/duplicate`, { method: "POST" });
    expect(dupRes.status).toBe(201);
    const { invoice: dup } = (await dupRes.json()) as { invoice: { id: number; invoice_number: string } };
    expect(dup.invoice_number).toMatch(/^INV-\d{4}-002$/);

    // Mark original paid
    const paidRes = await app.request(`/invoices/${invoice.id}/status`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "paid" }),
    });
    expect(paidRes.status).toBe(200);
    const { summary } = (await paidRes.json()) as {
      summary: { counts: { paid: number; draft: number }; totals_by_currency: Record<string, { paid: number }> };
    };
    expect(summary.counts.paid).toBe(1);
    expect(summary.counts.draft).toBe(1);
    expect(summary.totals_by_currency.GBP?.paid).toBe(1200);

    // Reject duplicate invoice number with 409
    const conflictRes = await app.request("/invoices", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        invoice_number: invoice.invoice_number,
        items: [{ description: "Dup", quantity: 1, unit_price: 10 }],
      }),
    });
    expect(conflictRes.status).toBe(409);

    // Standalone HTML and CSV export
    const htmlRes = await app.request(`/invoices/${invoice.id}/html`);
    expect(htmlRes.status).toBe(200);
    const htmlText = await htmlRes.text();
    expect(htmlText).toContain(invoice.invoice_number);
    expect(htmlText).toContain("Analytical Engines Ltd");

    const csvRes = await app.request("/invoices/export/csv");
    expect(csvRes.status).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText).toContain("invoice_number,status,issue_date");
    expect(csvText).toContain(invoice.invoice_number);
  });

  test("escapes HTML in standalone invoice renderer and formats CSV safely", () => {
    store = new InvoiceStore(":memory:");
    const inv = store.createInvoice({
      client_name: '<script>alert("xss")</script>',
      client_company: 'Acme, "Inc."',
      items: [{ description: "<b>Bold</b>", quantity: 1, unit_price: 100 }],
    });
    const html = renderInvoiceHtml(inv, store.getProfile());
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");

    const csv = renderInvoicesCsv([inv]);
    expect(csv).toContain('"Acme, ""Inc."""');
  });

  test("seedSampleData creates clients, payment methods, and invoices", () => {
    store = new InvoiceStore(":memory:");
    const res = store.seedSampleData();
    expect(res.clientsCreated).toBe(3);
    expect(res.invoicesCreated).toBe(4);
    expect(store.listInvoices().length).toBe(4);
    expect(store.listPaymentMethods().length).toBe(2);
  });

  test("supports branding presets CRUD and apply, plus saved payment methods CRUD and default selection", async () => {
    store = new InvoiceStore(":memory:");
    const app = createInvoiceRoutes(() => store!);

    // Built-in branding presets are seeded automatically
    const presetsRes = await app.request("/branding-presets");
    expect(presetsRes.status).toBe(200);
    const { presets } = (await presetsRes.json()) as {
      presets: Array<{ id: number; name: string; accent_color: string }>;
    };
    expect(presets.length).toBeGreaterThanOrEqual(6);

    // Create custom branding preset and apply it
    const createPresetRes = await app.request("/branding-presets", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Custom Midnight",
        accent_color: "#0F172A",
        header_style: "banner",
        font_style: "serif",
        logo_url: "https://example.com/logo.svg",
      }),
    });
    expect(createPresetRes.status).toBe(201);
    const { preset } = (await createPresetRes.json()) as { preset: { id: number } };

    const applyRes = await app.request(`/branding-presets/${preset.id}/apply`, { method: "POST" });
    expect(applyRes.status).toBe(200);
    const { profile } = (await applyRes.json()) as {
      profile: { accent_color: string; header_style: string; font_style: string; logo_url: string };
    };
    expect(profile.accent_color).toBe("#0F172A");
    expect(profile.header_style).toBe("banner");
    expect(profile.font_style).toBe("serif");
    expect(profile.logo_url).toBe("https://example.com/logo.svg");

    // Saved payment methods: create two, second becomes default, new invoice inherits default
    const pm1Res = await app.request("/payment-methods", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        label: "US ACH",
        method_type: "bank",
        currency: "USD",
        details: "Routing 111 · Account 222",
        is_default: true,
      }),
    });
    expect(pm1Res.status).toBe(201);

    const pm2Res = await app.request("/payment-methods", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        label: "EU SEPA",
        method_type: "sepa",
        currency: "EUR",
        details: "IBAN DE89 3704 0044 0532 0130 00",
        is_default: true,
      }),
    });
    expect(pm2Res.status).toBe(201);

    const pmList = store.listPaymentMethods();
    expect(pmList.filter((m) => m.is_default === 1).length).toBe(1);
    expect(store.getDefaultPaymentMethod()?.label).toBe("EU SEPA");

    const inv = store.createInvoice({
      items: [{ description: "Retainer", quantity: 1, unit_price: 500 }],
    });
    expect(inv.payment_details).toBe("IBAN DE89 3704 0044 0532 0130 00");

    // HTML export reflects banner + serif + logo
    const html = renderInvoiceHtml(inv, store.getProfile());
    expect(html).toContain("#0F172A");
    expect(html).toContain("Georgia");
    expect(html).toContain("https://example.com/logo.svg");
  });

  test("supports multiple Business + Design + Payment combos with per-business numbering and filtering", async () => {
    store = new InvoiceStore(":memory:");
    const app = createInvoiceRoutes(() => store!);

    const presets = store.listBrandingPresets();
    const slate = presets.find((p) => p.name === "Executive Slate")!;
    const euPm = store.createPaymentMethod({
      label: "EU SEPA",
      method_type: "sepa",
      currency: "EUR",
      details: "IBAN EE1234567890",
    });

    // Create a second Business Combo
    const createBizRes = await app.request("/businesses", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Europe OÜ",
        company_name: "Acme Europe OÜ",
        email: "eu@acme.example",
        tax_id: "EE102489120",
        default_currency: "EUR",
        invoice_prefix: "EU-",
        branding_preset_id: slate.id,
        default_payment_method_id: euPm.id,
      }),
    });
    expect(createBizRes.status).toBe(201);
    const { business: euBiz } = (await createBizRes.json()) as {
      business: { id: number; accent_color: string; header_style: string; payment_details: string };
    };
    expect(euBiz.accent_color).toBe(slate.accent_color);
    expect(euBiz.header_style).toBe("banner");
    expect(euBiz.payment_details).toBe("IBAN EE1234567890");

    // Create an invoice under the EU business combo
    const invRes = await app.request("/invoices", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        business_id: euBiz.id,
        items: [{ description: "EU Retainer", quantity: 1, unit_price: 2500 }],
      }),
    });
    expect(invRes.status).toBe(201);
    const { invoice: euInv } = (await invRes.json()) as {
      invoice: {
        invoice_number: string;
        currency: string;
        issuer_name: string;
        accent_color: string;
        header_style: string;
        payment_details: string;
      };
    };
    expect(euInv.invoice_number).toMatch(/^EU-\d{4}-001$/);
    expect(euInv.currency).toBe("EUR");
    expect(euInv.issuer_name).toBe("Acme Europe OÜ");
    expect(euInv.accent_color).toBe(slate.accent_color);
    expect(euInv.header_style).toBe("banner");
    expect(euInv.payment_details).toBe("IBAN EE1234567890");

    // Filter invoices by business_id
    const filteredRes = await app.request(`/invoices?business_id=${euBiz.id}`);
    const { invoices } = (await filteredRes.json()) as { invoices: Array<{ id: number }> };
    expect(invoices.length).toBe(1);

    // Deleting the EU business succeeds, deleting the last remaining business fails
    const delEu = await app.request(`/businesses/${euBiz.id}`, { method: "DELETE" });
    expect(delEu.status).toBe(200);
    const remaining = store.listBusinesses();
    expect(remaining.length).toBe(1);
    const delLast = await app.request(`/businesses/${remaining[0]!.id}`, { method: "DELETE" });
    expect(delLast.status).toBe(400);
  });
});
