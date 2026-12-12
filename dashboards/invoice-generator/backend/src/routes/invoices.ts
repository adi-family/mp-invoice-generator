import { Hono } from "hono";
import { z } from "zod";
import {
  attachAgentBackend,
  checkSupportingParts,
  peekAssistantRun,
  runAssistantPrompt,
  stopAssistantRun,
} from "../lib/adi.ts";
import { getStore, type InvoiceStore } from "../lib/db.ts";
import { renderInvoiceHtml, renderInvoicesCsv } from "../lib/html.ts";

const lineItemSchema = z.object({
  description: z.string().trim().min(1, "Item description is required"),
  quantity: z.coerce.number().min(0),
  unit: z.string().optional().default(""),
  unit_price: z.coerce.number().min(0),
});

const statusEnum = z.enum(["draft", "sent", "paid", "overdue", "void"]);
const discountTypeEnum = z.enum(["percent", "fixed"]);

const createInvoiceSchema = z.object({
  invoice_number: z.string().trim().optional(),
  status: statusEnum.optional(),
  business_id: z.number().int().positive().nullable().optional(),
  client_id: z.number().int().positive().nullable().optional(),
  issue_date: z.string().trim().optional(),
  due_date: z.string().trim().optional(),
  currency: z.string().trim().min(3).max(6).optional(),
  issuer_name: z.string().optional(),
  issuer_email: z.string().optional(),
  issuer_phone: z.string().optional(),
  issuer_address: z.string().optional(),
  issuer_tax_id: z.string().optional(),
  client_name: z.string().optional(),
  client_company: z.string().optional(),
  client_email: z.string().optional(),
  client_address: z.string().optional(),
  client_tax_id: z.string().optional(),
  discount_type: discountTypeEnum.optional(),
  discount_value: z.coerce.number().min(0).optional(),
  tax_rate: z.coerce.number().min(0).max(100).optional(),
  shipping: z.coerce.number().min(0).optional(),
  notes: z.string().optional(),
  payment_details: z.string().optional(),
  accent_color: z.string().optional(),
  header_style: z.union([z.enum(["bar", "banner", "minimal"]), z.literal("")]).optional(),
  font_style: z.union([z.enum(["sans", "serif", "mono"]), z.literal("")]).optional(),
  logo_url: z.string().optional(),
  items: z.array(lineItemSchema).min(1, "At least one line item is required"),
});

const updateInvoiceSchema = createInvoiceSchema.partial();

const headerStyleEnum = z.enum(["bar", "banner", "minimal"]);
const fontStyleEnum = z.enum(["sans", "serif", "mono"]);
const paymentMethodTypeEnum = z.enum(["bank", "sepa", "paypal", "card", "crypto", "other"]);

const profileSchema = z.object({
  company_name: z.string().trim().min(1).optional(),
  contact_name: z.string().optional(),
  email: z.string().optional(),
  phone: z.string().optional(),
  website: z.string().optional(),
  address: z.string().optional(),
  tax_id: z.string().optional(),
  payment_details: z.string().optional(),
  default_notes: z.string().optional(),
  default_currency: z.string().trim().min(3).max(6).optional(),
  default_tax_rate: z.coerce.number().min(0).max(100).optional(),
  default_due_days: z.coerce.number().int().min(0).max(365).optional(),
  invoice_prefix: z.string().trim().min(1).max(20).optional(),
  next_number: z.coerce.number().int().min(1).optional(),
  accent_color: z.string().regex(/^#[0-9a-fA-F]{3,8}$/).optional(),
  header_style: headerStyleEnum.optional(),
  font_style: fontStyleEnum.optional(),
  logo_url: z.string().optional(),
});

const brandingPresetSchema = z.object({
  name: z.string().trim().min(1, "Preset name is required"),
  accent_color: z.string().regex(/^#[0-9a-fA-F]{3,8}$/, "Accent color must be a hex color"),
  header_style: headerStyleEnum.optional(),
  font_style: fontStyleEnum.optional(),
  logo_url: z.string().optional(),
});

const paymentMethodSchema = z.object({
  label: z.string().trim().min(1, "Label is required"),
  method_type: paymentMethodTypeEnum.optional(),
  details: z.string().trim().min(1, "Payment details are required"),
  currency: z.string().optional(),
  is_default: z.boolean().optional(),
});

const businessSchema = z.object({
  name: z.string().trim().min(1, "Business combo name is required"),
  company_name: z.string().trim().min(1, "Company name is required"),
  contact_name: z.string().optional(),
  email: z.string().optional(),
  phone: z.string().optional(),
  website: z.string().optional(),
  address: z.string().optional(),
  tax_id: z.string().optional(),
  default_currency: z.string().trim().min(3).max(6).optional(),
  default_tax_rate: z.coerce.number().min(0).max(100).optional(),
  default_due_days: z.coerce.number().int().min(0).max(365).optional(),
  invoice_prefix: z.string().trim().min(1).max(20).optional(),
  next_number: z.coerce.number().int().min(1).optional(),
  default_notes: z.string().optional(),
  branding_preset_id: z.number().int().positive().nullable().optional(),
  accent_color: z.string().regex(/^#[0-9a-fA-F]{3,8}$/).optional(),
  header_style: headerStyleEnum.optional(),
  font_style: fontStyleEnum.optional(),
  logo_url: z.string().optional(),
  default_payment_method_id: z.number().int().positive().nullable().optional(),
  payment_details: z.string().optional(),
  is_default: z.boolean().optional(),
});

const clientSchema = z.object({
  name: z.string().trim().min(1, "Client name is required"),
  company: z.string().optional(),
  email: z.string().optional(),
  address: z.string().optional(),
  tax_id: z.string().optional(),
  currency: z.string().optional(),
  notes: z.string().optional(),
});

function parseId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function createInvoiceRoutes(storeProvider: () => InvoiceStore = getStore) {
  return new Hono()
    .get("/health", (c) => c.json({ ok: true, service: "invoice-generator" }))

    .get("/supporting-parts", async (c) => {
      const status = await checkSupportingParts();
      return c.json(status);
    })

    // ---- Helper Agent (invoice-assistant) ----
    .post("/assistant/attach-backend", async (c) => {
      const body = await c.req.json().catch(() => null);
      const parsed = z.object({ backendId: z.string().trim().min(1) }).safeParse(body);
      if (!parsed.success) {
        return c.json({ error: "backendId is required" }, 400);
      }
      const res = await attachAgentBackend(parsed.data.backendId);
      if (!res.ok) {
        return c.json({ error: res.error ?? "Failed to attach backend" }, 500);
      }
      return c.json({ ok: true, status: res.status });
    })

    .post("/assistant/run", async (c) => {
      const body = await c.req.json().catch(() => null);
      const parsed = z
        .object({
          message: z.string().trim().min(1, "Message is required"),
          invoiceId: z.number().int().positive().nullable().optional(),
        })
        .safeParse(body);
      if (!parsed.success) {
        return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid prompt" }, 400);
      }

      let prompt = parsed.data.message;
      if (parsed.data.invoiceId) {
        const inv = storeProvider().getInvoice(parsed.data.invoiceId);
        if (inv) {
          prompt = [
            `Context: The user currently has invoice #${inv.id} (${inv.invoice_number}, status: ${inv.effective_status}, client: ${inv.client_company || inv.client_name || "none"}, total: ${inv.total} ${inv.currency}) open in the UI.`,
            "",
            parsed.data.message,
          ].join("\n");
        }
      }

      const res = await runAssistantPrompt(prompt);
      if (!res.ok) {
        return c.json({ error: res.error ?? "Failed to start assistant" }, 400);
      }
      return c.json(res, 201);
    })

    .get("/assistant/runs/:runId", async (c) => {
      const runId = c.req.param("runId");
      if (!runId) return c.json({ error: "Missing runId" }, 400);
      try {
        const agentName = c.req.query("agent") || undefined;
        const snapshot = await peekAssistantRun(runId, { agentName });
        return c.json(snapshot);
      } catch (err) {
        return c.json({ error: err instanceof Error ? err.message : String(err) }, 502);
      }
    })

    .post("/assistant/stop", async (c) => {
      try {
        const body = (await c.req.json().catch(() => ({}))) as { agent?: string };
        await stopAssistantRun({ agentName: body.agent });
        return c.json({ ok: true });
      } catch (err) {
        return c.json({ error: err instanceof Error ? err.message : String(err) }, 502);
      }
    })

    // ---- Profile ----
    .get("/profile", (c) => {
      return c.json({ profile: storeProvider().getProfile() });
    })

    .put("/profile", async (c) => {
      const body = await c.req.json().catch(() => null);
      const parsed = profileSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid profile" }, 400);
      }
      const profile = storeProvider().updateProfile(parsed.data);
      return c.json({ profile });
    })

    // ---- Branding Presets ----
    .get("/branding-presets", (c) => {
      return c.json({ presets: storeProvider().listBrandingPresets() });
    })

    .post("/branding-presets", async (c) => {
      const body = await c.req.json().catch(() => null);
      const parsed = brandingPresetSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid branding preset" }, 400);
      }
      const preset = storeProvider().createBrandingPreset(parsed.data);
      return c.json({ preset }, 201);
    })

    .put("/branding-presets/:id", async (c) => {
      const id = parseId(c.req.param("id"));
      if (!id) return c.json({ error: "Invalid preset id" }, 400);
      const body = await c.req.json().catch(() => null);
      const parsed = brandingPresetSchema.partial().safeParse(body);
      if (!parsed.success) {
        return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid branding preset" }, 400);
      }
      const preset = storeProvider().updateBrandingPreset(id, parsed.data);
      if (!preset) return c.json({ error: "Branding preset not found" }, 404);
      return c.json({ preset });
    })

    .post("/branding-presets/:id/apply", (c) => {
      const id = parseId(c.req.param("id"));
      if (!id) return c.json({ error: "Invalid preset id" }, 400);
      const applied = storeProvider().applyBrandingPreset(id);
      if (!applied) return c.json({ error: "Branding preset not found" }, 404);
      return c.json(applied);
    })

    .delete("/branding-presets/:id", (c) => {
      const id = parseId(c.req.param("id"));
      if (!id) return c.json({ error: "Invalid preset id" }, 400);
      const deleted = storeProvider().deleteBrandingPreset(id);
      if (!deleted) return c.json({ error: "Branding preset not found" }, 404);
      return c.json({ ok: true });
    })

    // ---- Saved Payment Methods ----
    .get("/payment-methods", (c) => {
      return c.json({ payment_methods: storeProvider().listPaymentMethods() });
    })

    .post("/payment-methods", async (c) => {
      const body = await c.req.json().catch(() => null);
      const parsed = paymentMethodSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid payment method" }, 400);
      }
      const payment_method = storeProvider().createPaymentMethod(parsed.data);
      return c.json({ payment_method }, 201);
    })

    .put("/payment-methods/:id", async (c) => {
      const id = parseId(c.req.param("id"));
      if (!id) return c.json({ error: "Invalid payment method id" }, 400);
      const body = await c.req.json().catch(() => null);
      const parsed = paymentMethodSchema.partial().safeParse(body);
      if (!parsed.success) {
        return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid payment method" }, 400);
      }
      const payment_method = storeProvider().updatePaymentMethod(id, parsed.data);
      if (!payment_method) return c.json({ error: "Payment method not found" }, 404);
      return c.json({ payment_method });
    })

    .delete("/payment-methods/:id", (c) => {
      const id = parseId(c.req.param("id"));
      if (!id) return c.json({ error: "Invalid payment method id" }, 400);
      const deleted = storeProvider().deletePaymentMethod(id);
      if (!deleted) return c.json({ error: "Payment method not found" }, 404);
      return c.json({ ok: true });
    })

    // ---- Businesses (Business + Design + Payment Combos) ----
    .get("/businesses", (c) => {
      return c.json({ businesses: storeProvider().listBusinesses() });
    })

    .post("/businesses", async (c) => {
      const body = await c.req.json().catch(() => null);
      const parsed = businessSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid business combo" }, 400);
      }
      const business = storeProvider().createBusiness(parsed.data);
      return c.json({ business }, 201);
    })

    .put("/businesses/:id", async (c) => {
      const id = parseId(c.req.param("id"));
      if (!id) return c.json({ error: "Invalid business id" }, 400);
      const body = await c.req.json().catch(() => null);
      const parsed = businessSchema.partial().safeParse(body);
      if (!parsed.success) {
        return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid business combo" }, 400);
      }
      const business = storeProvider().updateBusiness(id, parsed.data);
      if (!business) return c.json({ error: "Business not found" }, 404);
      return c.json({ business });
    })

    .delete("/businesses/:id", (c) => {
      const id = parseId(c.req.param("id"));
      if (!id) return c.json({ error: "Invalid business id" }, 400);
      const res = storeProvider().deleteBusiness(id);
      if (!res.ok) {
        return c.json({ error: res.error ?? "Unable to delete business" }, 400);
      }
      return c.json({ ok: true });
    })

    // ---- Clients ----
    .get("/clients", (c) => {
      return c.json({ clients: storeProvider().listClients() });
    })

    .post("/clients", async (c) => {
      const body = await c.req.json().catch(() => null);
      const parsed = clientSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid client" }, 400);
      }
      const client = storeProvider().createClient(parsed.data);
      return c.json({ client }, 201);
    })

    .put("/clients/:id", async (c) => {
      const id = parseId(c.req.param("id"));
      if (!id) return c.json({ error: "Invalid client id" }, 400);
      const body = await c.req.json().catch(() => null);
      const parsed = clientSchema.partial().safeParse(body);
      if (!parsed.success) {
        return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid client" }, 400);
      }
      const client = storeProvider().updateClient(id, parsed.data);
      if (!client) return c.json({ error: "Client not found" }, 404);
      return c.json({ client });
    })

    .delete("/clients/:id", (c) => {
      const id = parseId(c.req.param("id"));
      if (!id) return c.json({ error: "Invalid client id" }, 400);
      const deleted = storeProvider().deleteClient(id);
      if (!deleted) return c.json({ error: "Client not found" }, 404);
      return c.json({ ok: true });
    })

    // ---- Invoices ----
    .get("/summary", (c) => {
      return c.json(storeProvider().getSummary());
    })

    .get("/invoices/export/csv", (c) => {
      const status = c.req.query("status");
      const search = c.req.query("search");
      const invoices = storeProvider().listInvoices({ status, search });
      const csv = renderInvoicesCsv(invoices);
      return new Response(csv, {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="invoices.csv"`,
        },
      });
    })

    .get("/invoices", (c) => {
      const status = c.req.query("status");
      const search = c.req.query("search");
      const clientIdRaw = c.req.query("client_id");
      const clientId = clientIdRaw ? parseId(clientIdRaw) ?? undefined : undefined;
      const businessIdRaw = c.req.query("business_id");
      const businessId = businessIdRaw ? parseId(businessIdRaw) ?? undefined : undefined;
      const store = storeProvider();
      return c.json({
        invoices: store.listInvoices({ status, search, clientId, businessId }),
        summary: store.getSummary(),
      });
    })

    .post("/invoices", async (c) => {
      const body = await c.req.json().catch(() => null);
      const parsed = createInvoiceSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid invoice payload" }, 400);
      }
      try {
        const store = storeProvider();
        const invoice = store.createInvoice(parsed.data);
        return c.json({ invoice, summary: store.getSummary() }, 201);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("UNIQUE")) {
          return c.json({ error: "An invoice with that invoice number already exists" }, 409);
        }
        return c.json({ error: msg }, 500);
      }
    })

    .get("/invoices/:id", (c) => {
      const id = parseId(c.req.param("id"));
      if (!id) return c.json({ error: "Invalid invoice id" }, 400);
      const invoice = storeProvider().getInvoice(id);
      if (!invoice) return c.json({ error: "Invoice not found" }, 404);
      return c.json({ invoice });
    })

    .put("/invoices/:id", async (c) => {
      const id = parseId(c.req.param("id"));
      if (!id) return c.json({ error: "Invalid invoice id" }, 400);
      const body = await c.req.json().catch(() => null);
      const parsed = updateInvoiceSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid invoice payload" }, 400);
      }
      try {
        const store = storeProvider();
        const invoice = store.updateInvoice(id, parsed.data);
        if (!invoice) return c.json({ error: "Invoice not found" }, 404);
        return c.json({ invoice, summary: store.getSummary() });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("UNIQUE")) {
          return c.json({ error: "An invoice with that invoice number already exists" }, 409);
        }
        return c.json({ error: msg }, 500);
      }
    })

    .post("/invoices/:id/status", async (c) => {
      const id = parseId(c.req.param("id"));
      if (!id) return c.json({ error: "Invalid invoice id" }, 400);
      const body = await c.req.json().catch(() => null);
      const parsed = z.object({ status: statusEnum }).safeParse(body);
      if (!parsed.success) {
        return c.json({ error: "Invalid status; expected draft, sent, paid, overdue, or void" }, 400);
      }
      const store = storeProvider();
      const invoice = store.setInvoiceStatus(id, parsed.data.status);
      if (!invoice) return c.json({ error: "Invoice not found" }, 404);
      return c.json({ invoice, summary: store.getSummary() });
    })

    .post("/invoices/:id/duplicate", (c) => {
      const id = parseId(c.req.param("id"));
      if (!id) return c.json({ error: "Invalid invoice id" }, 400);
      const store = storeProvider();
      const invoice = store.duplicateInvoice(id);
      if (!invoice) return c.json({ error: "Invoice not found" }, 404);
      return c.json({ invoice, summary: store.getSummary() }, 201);
    })

    .get("/invoices/:id/html", (c) => {
      const id = parseId(c.req.param("id"));
      if (!id) return c.json({ error: "Invalid invoice id" }, 400);
      const store = storeProvider();
      const invoice = store.getInvoice(id);
      if (!invoice) return c.json({ error: "Invoice not found" }, 404);
      const biz = invoice.business_id ? store.getBusiness(invoice.business_id) : null;
      const html = renderInvoiceHtml(invoice, store.getProfile(), biz);
      const download = c.req.query("download") === "1";
      const safeName = invoice.invoice_number.replace(/[^A-Za-z0-9._-]/g, "_");
      return new Response(html, {
        headers: {
          "content-type": "text/html; charset=utf-8",
          ...(download ? { "content-disposition": `attachment; filename="${safeName}.html"` } : {}),
        },
      });
    })

    .delete("/invoices/:id", (c) => {
      const id = parseId(c.req.param("id"));
      if (!id) return c.json({ error: "Invalid invoice id" }, 400);
      const store = storeProvider();
      const deleted = store.deleteInvoice(id);
      if (!deleted) return c.json({ error: "Invoice not found" }, 404);
      return c.json({ ok: true, summary: store.getSummary() });
    })

    .post("/seed", (c) => {
      const store = storeProvider();
      const seeded = store.seedSampleData();
      return c.json({ ...seeded, summary: store.getSummary() }, 201);
    });
}

export const invoiceRoutes = createInvoiceRoutes();
