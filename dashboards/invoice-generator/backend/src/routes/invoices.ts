import { Hono } from "hono";
import { z } from "zod";
import { checkSupportingParts } from "../lib/adi.ts";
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
  items: z.array(lineItemSchema).min(1, "At least one line item is required"),
});

const updateInvoiceSchema = createInvoiceSchema.partial();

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
      const store = storeProvider();
      return c.json({
        invoices: store.listInvoices({ status, search, clientId }),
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
      const html = renderInvoiceHtml(invoice, store.getProfile());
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
