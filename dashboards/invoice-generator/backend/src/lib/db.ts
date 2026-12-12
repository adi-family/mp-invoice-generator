// SQLite persistence for Invoice Generator using Bun's built-in `bun:sqlite`.
// Database lives in `<dashboard>/data/invoices.sqlite` (gitignored) unless `INVOICE_DB_PATH` is set.

import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  addDaysIso,
  computeInvoiceTotals,
  formatInvoiceNumber,
  formatIsoDate,
  resolveEffectiveStatus,
  type DiscountType,
  type InvoiceStatus,
  type LineItemInput,
} from "./calc.ts";

export type HeaderStyle = "bar" | "banner" | "minimal";
export type FontStyle = "sans" | "serif" | "mono";
export type PaymentMethodType = "bank" | "sepa" | "paypal" | "card" | "crypto" | "other";

export interface BusinessProfile {
  company_name: string;
  contact_name: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  tax_id: string;
  payment_details: string;
  default_notes: string;
  default_currency: string;
  default_tax_rate: number;
  default_due_days: number;
  invoice_prefix: string;
  next_number: number;
  accent_color: string;
  header_style: HeaderStyle;
  font_style: FontStyle;
  logo_url: string;
  updated_at: number;
}

export interface BrandingPresetRow {
  id: number;
  name: string;
  accent_color: string;
  header_style: HeaderStyle;
  font_style: FontStyle;
  logo_url: string;
  is_builtin: number;
  created_at: number;
  updated_at: number;
}

export interface BrandingPresetInput {
  name: string;
  accent_color: string;
  header_style?: HeaderStyle;
  font_style?: FontStyle;
  logo_url?: string;
}

export interface PaymentMethodRow {
  id: number;
  label: string;
  method_type: PaymentMethodType;
  details: string;
  currency: string;
  is_default: number;
  created_at: number;
  updated_at: number;
}

export interface PaymentMethodInput {
  label: string;
  method_type?: PaymentMethodType;
  details: string;
  currency?: string;
  is_default?: boolean;
}

export interface BusinessRow {
  id: number;
  name: string;
  company_name: string;
  contact_name: string;
  email: string;
  phone: string;
  website: string;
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
  is_default: number;
  created_at: number;
  updated_at: number;
  branding_preset_name?: string | null;
  payment_method_label?: string | null;
  invoice_count?: number;
}

export interface BusinessInput {
  name: string;
  company_name: string;
  contact_name?: string;
  email?: string;
  phone?: string;
  website?: string;
  address?: string;
  tax_id?: string;
  default_currency?: string;
  default_tax_rate?: number;
  default_due_days?: number;
  invoice_prefix?: string;
  next_number?: number;
  default_notes?: string;
  branding_preset_id?: number | null;
  accent_color?: string;
  header_style?: HeaderStyle;
  font_style?: FontStyle;
  logo_url?: string;
  default_payment_method_id?: number | null;
  payment_details?: string;
  is_default?: boolean;
}

export interface ClientRow {
  id: number;
  name: string;
  company: string;
  email: string;
  address: string;
  tax_id: string;
  currency: string;
  notes: string;
  created_at: number;
  updated_at: number;
  invoice_count?: number;
  total_billed?: number;
}

export interface InvoiceItemRow {
  id: number;
  invoice_id: number;
  position: number;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  amount: number;
}

export interface InvoiceRow {
  id: number;
  invoice_number: string;
  status: InvoiceStatus;
  effective_status: InvoiceStatus;
  business_id: number | null;
  client_id: number | null;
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
  subtotal: number;
  discount_type: DiscountType;
  discount_value: number;
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  shipping: number;
  total: number;
  notes: string;
  payment_details: string;
  accent_color: string;
  header_style: string;
  font_style: string;
  logo_url: string;
  paid_at: number | null;
  created_at: number;
  updated_at: number;
}

export interface InvoiceDetail extends InvoiceRow {
  items: InvoiceItemRow[];
}

export interface InvoiceSummaryStats {
  counts: {
    all: number;
    draft: number;
    sent: number;
    paid: number;
    overdue: number;
    void: number;
  };
  totals_by_currency: Record<
    string,
    {
      paid: number;
      outstanding: number;
      draft: number;
      overdue: number;
    }
  >;
}

export interface CreateInvoiceInput {
  invoice_number?: string;
  status?: InvoiceStatus;
  business_id?: number | null;
  client_id?: number | null;
  issue_date?: string;
  due_date?: string;
  currency?: string;
  issuer_name?: string;
  issuer_email?: string;
  issuer_phone?: string;
  issuer_address?: string;
  issuer_tax_id?: string;
  client_name?: string;
  client_company?: string;
  client_email?: string;
  client_address?: string;
  client_tax_id?: string;
  discount_type?: DiscountType;
  discount_value?: number;
  tax_rate?: number;
  shipping?: number;
  notes?: string;
  payment_details?: string;
  accent_color?: string;
  header_style?: HeaderStyle | "";
  font_style?: FontStyle | "";
  logo_url?: string;
  items: LineItemInput[];
}

export interface UpdateInvoiceInput extends Partial<CreateInvoiceInput> {}

export interface ClientInput {
  name: string;
  company?: string;
  email?: string;
  address?: string;
  tax_id?: string;
  currency?: string;
  notes?: string;
}

export function defaultDbPath(): string {
  if (process.env.INVOICE_DB_PATH) return process.env.INVOICE_DB_PATH;
  return join(import.meta.dir, "..", "..", "..", "data", "invoices.sqlite");
}

const DEFAULT_PROFILE: Omit<BusinessProfile, "updated_at"> = {
  company_name: "Your Studio LLC",
  contact_name: "",
  email: "billing@example.com",
  phone: "",
  website: "",
  address: "123 Market Street, Suite 400\nSan Francisco, CA 94105",
  tax_id: "",
  payment_details: "Bank Transfer (ACH / Wire)\nAccount Name: Your Studio LLC\nIBAN / Account: —",
  default_notes: "Thank you for your business. Please include the invoice number on your transfer.",
  default_currency: "USD",
  default_tax_rate: 0,
  default_due_days: 14,
  invoice_prefix: "INV-",
  next_number: 1,
  accent_color: "#E8532A",
  header_style: "bar",
  font_style: "sans",
  logo_url: "",
};

const BUILTIN_BRANDING_PRESETS: Array<{
  name: string;
  accent_color: string;
  header_style: HeaderStyle;
  font_style: FontStyle;
}> = [
  { name: "Terracotta Studio", accent_color: "#E8532A", header_style: "bar", font_style: "sans" },
  { name: "Executive Slate", accent_color: "#1E293B", header_style: "banner", font_style: "serif" },
  { name: "Emerald Modern", accent_color: "#0F766E", header_style: "bar", font_style: "sans" },
  { name: "Minimal Monochrome", accent_color: "#17150F", header_style: "minimal", font_style: "sans" },
  { name: "Royal Indigo", accent_color: "#4338CA", header_style: "banner", font_style: "sans" },
  { name: "Technical Mono", accent_color: "#D97706", header_style: "minimal", font_style: "mono" },
];

export class InvoiceStore {
  readonly db: Database;

  constructor(dbPath = defaultDbPath()) {
    if (dbPath !== ":memory:") {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    this.db = new Database(dbPath, { create: true });
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.init();
  }

  private init() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS business_profile (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        company_name TEXT NOT NULL,
        contact_name TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        website TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        tax_id TEXT NOT NULL DEFAULT '',
        payment_details TEXT NOT NULL DEFAULT '',
        default_notes TEXT NOT NULL DEFAULT '',
        default_currency TEXT NOT NULL DEFAULT 'USD',
        default_tax_rate REAL NOT NULL DEFAULT 0,
        default_due_days INTEGER NOT NULL DEFAULT 14,
        invoice_prefix TEXT NOT NULL DEFAULT 'INV-',
        next_number INTEGER NOT NULL DEFAULT 1,
        accent_color TEXT NOT NULL DEFAULT '#E8532A',
        header_style TEXT NOT NULL DEFAULT 'bar',
        font_style TEXT NOT NULL DEFAULT 'sans',
        logo_url TEXT NOT NULL DEFAULT '',
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS branding_presets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        accent_color TEXT NOT NULL DEFAULT '#E8532A',
        header_style TEXT NOT NULL DEFAULT 'bar',
        font_style TEXT NOT NULL DEFAULT 'sans',
        logo_url TEXT NOT NULL DEFAULT '',
        is_builtin INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS payment_methods (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        label TEXT NOT NULL,
        method_type TEXT NOT NULL DEFAULT 'bank',
        details TEXT NOT NULL DEFAULT '',
        currency TEXT NOT NULL DEFAULT '',
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS businesses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        company_name TEXT NOT NULL,
        contact_name TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        website TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        tax_id TEXT NOT NULL DEFAULT '',
        default_currency TEXT NOT NULL DEFAULT 'USD',
        default_tax_rate REAL NOT NULL DEFAULT 0,
        default_due_days INTEGER NOT NULL DEFAULT 14,
        invoice_prefix TEXT NOT NULL DEFAULT 'INV-',
        next_number INTEGER NOT NULL DEFAULT 1,
        default_notes TEXT NOT NULL DEFAULT '',
        branding_preset_id INTEGER REFERENCES branding_presets(id) ON DELETE SET NULL,
        accent_color TEXT NOT NULL DEFAULT '#E8532A',
        header_style TEXT NOT NULL DEFAULT 'bar',
        font_style TEXT NOT NULL DEFAULT 'sans',
        logo_url TEXT NOT NULL DEFAULT '',
        default_payment_method_id INTEGER REFERENCES payment_methods(id) ON DELETE SET NULL,
        payment_details TEXT NOT NULL DEFAULT '',
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS clients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        company TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        tax_id TEXT NOT NULL DEFAULT '',
        currency TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS invoices (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        invoice_number TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL DEFAULT 'draft',
        client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
        issue_date TEXT NOT NULL,
        due_date TEXT NOT NULL,
        currency TEXT NOT NULL DEFAULT 'USD',
        issuer_name TEXT NOT NULL DEFAULT '',
        issuer_email TEXT NOT NULL DEFAULT '',
        issuer_phone TEXT NOT NULL DEFAULT '',
        issuer_address TEXT NOT NULL DEFAULT '',
        issuer_tax_id TEXT NOT NULL DEFAULT '',
        client_name TEXT NOT NULL DEFAULT '',
        client_company TEXT NOT NULL DEFAULT '',
        client_email TEXT NOT NULL DEFAULT '',
        client_address TEXT NOT NULL DEFAULT '',
        client_tax_id TEXT NOT NULL DEFAULT '',
        subtotal REAL NOT NULL DEFAULT 0,
        discount_type TEXT NOT NULL DEFAULT 'percent',
        discount_value REAL NOT NULL DEFAULT 0,
        discount_amount REAL NOT NULL DEFAULT 0,
        tax_rate REAL NOT NULL DEFAULT 0,
        tax_amount REAL NOT NULL DEFAULT 0,
        shipping REAL NOT NULL DEFAULT 0,
        total REAL NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        payment_details TEXT NOT NULL DEFAULT '',
        paid_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS invoice_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
        position INTEGER NOT NULL DEFAULT 0,
        description TEXT NOT NULL,
        quantity REAL NOT NULL DEFAULT 1,
        unit TEXT NOT NULL DEFAULT '',
        unit_price REAL NOT NULL DEFAULT 0,
        amount REAL NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
      CREATE INDEX IF NOT EXISTS idx_invoices_issue_date ON invoices(issue_date DESC);
      CREATE INDEX IF NOT EXISTS idx_invoices_client_id ON invoices(client_id);
      CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice_id ON invoice_items(invoice_id, position);
    `);

    // Idempotent migrations for existing databases created before branding fields were added.
    const cols = this.db
      .query<{ name: string }, []>("PRAGMA table_info(business_profile)")
      .all()
      .map((c) => c.name);
    if (!cols.includes("header_style")) {
      this.db.exec("ALTER TABLE business_profile ADD COLUMN header_style TEXT NOT NULL DEFAULT 'bar';");
    }
    if (!cols.includes("font_style")) {
      this.db.exec("ALTER TABLE business_profile ADD COLUMN font_style TEXT NOT NULL DEFAULT 'sans';");
    }
    if (!cols.includes("logo_url")) {
      this.db.exec("ALTER TABLE business_profile ADD COLUMN logo_url TEXT NOT NULL DEFAULT '';");
    }

    const existing = this.db.query<{ id: number }, []>("SELECT id FROM business_profile WHERE id = 1").get();
    if (!existing) {
      const now = Date.now();
      this.db
        .query(
          `INSERT INTO business_profile (
            id, company_name, contact_name, email, phone, website, address, tax_id,
            payment_details, default_notes, default_currency, default_tax_rate,
            default_due_days, invoice_prefix, next_number, accent_color,
            header_style, font_style, logo_url, updated_at
          ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          DEFAULT_PROFILE.company_name,
          DEFAULT_PROFILE.contact_name,
          DEFAULT_PROFILE.email,
          DEFAULT_PROFILE.phone,
          DEFAULT_PROFILE.website,
          DEFAULT_PROFILE.address,
          DEFAULT_PROFILE.tax_id,
          DEFAULT_PROFILE.payment_details,
          DEFAULT_PROFILE.default_notes,
          DEFAULT_PROFILE.default_currency,
          DEFAULT_PROFILE.default_tax_rate,
          DEFAULT_PROFILE.default_due_days,
          DEFAULT_PROFILE.invoice_prefix,
          DEFAULT_PROFILE.next_number,
          DEFAULT_PROFILE.accent_color,
          DEFAULT_PROFILE.header_style,
          DEFAULT_PROFILE.font_style,
          DEFAULT_PROFILE.logo_url,
          now,
        );
    }

    const presetCount = this.db
      .query<{ n: number }, []>("SELECT COUNT(*) AS n FROM branding_presets")
      .get()?.n ?? 0;
    if (presetCount === 0) {
      const now = Date.now();
      const insertPreset = this.db.query(
        `INSERT INTO branding_presets (name, accent_color, header_style, font_style, logo_url, is_builtin, created_at, updated_at)
         VALUES (?, ?, ?, ?, '', 1, ?, ?)`,
      );
      for (const preset of BUILTIN_BRANDING_PRESETS) {
        insertPreset.run(preset.name, preset.accent_color, preset.header_style, preset.font_style, now, now);
      }
    }

    // Idempotent migrations for invoices multi-business combo columns.
    const invCols = this.db
      .query<{ name: string }, []>("PRAGMA table_info(invoices)")
      .all()
      .map((c) => c.name);
    if (!invCols.includes("business_id")) {
      this.db.exec("ALTER TABLE invoices ADD COLUMN business_id INTEGER REFERENCES businesses(id) ON DELETE SET NULL;");
    }
    if (!invCols.includes("accent_color")) {
      this.db.exec("ALTER TABLE invoices ADD COLUMN accent_color TEXT NOT NULL DEFAULT '';");
    }
    if (!invCols.includes("header_style")) {
      this.db.exec("ALTER TABLE invoices ADD COLUMN header_style TEXT NOT NULL DEFAULT '';");
    }
    if (!invCols.includes("font_style")) {
      this.db.exec("ALTER TABLE invoices ADD COLUMN font_style TEXT NOT NULL DEFAULT '';");
    }
    if (!invCols.includes("logo_url")) {
      this.db.exec("ALTER TABLE invoices ADD COLUMN logo_url TEXT NOT NULL DEFAULT '';");
    }

    // Migrate legacy single business_profile into the first default business combo if businesses is empty.
    const bizCount = this.db
      .query<{ n: number }, []>("SELECT COUNT(*) AS n FROM businesses")
      .get()?.n ?? 0;
    if (bizCount === 0) {
      const p = this.getProfile();
      const firstPreset = this.db
        .query<{ id: number }, []>("SELECT id FROM branding_presets ORDER BY id ASC LIMIT 1")
        .get();
      const defPm = this.getDefaultPaymentMethod();
      const now = Date.now();
      const res = this.db
        .query(
          `INSERT INTO businesses (
            name, company_name, contact_name, email, phone, website, address, tax_id,
            default_currency, default_tax_rate, default_due_days, invoice_prefix, next_number,
            default_notes, branding_preset_id, accent_color, header_style, font_style, logo_url,
            default_payment_method_id, payment_details, is_default, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        )
        .run(
          p.company_name || "Default Business",
          p.company_name || "Your Studio LLC",
          p.contact_name,
          p.email,
          p.phone,
          p.website,
          p.address,
          p.tax_id,
          p.default_currency,
          p.default_tax_rate,
          p.default_due_days,
          p.invoice_prefix,
          p.next_number,
          p.default_notes,
          firstPreset?.id ?? null,
          p.accent_color,
          p.header_style,
          p.font_style,
          p.logo_url,
          defPm?.id ?? null,
          p.payment_details,
          now,
          now,
        );
      const defaultBizId = Number(res.lastInsertRowid);
      this.db
        .query("UPDATE invoices SET business_id = ? WHERE business_id IS NULL")
        .run(defaultBizId);
    }
  }

  close() {
    this.db.close();
  }

  // ---- Business Profile ----

  getProfile(): BusinessProfile {
    const row = this.db
      .query<BusinessProfile, []>(
        `SELECT company_name, contact_name, email, phone, website, address, tax_id,
                payment_details, default_notes, default_currency, default_tax_rate,
                default_due_days, invoice_prefix, next_number, accent_color,
                header_style, font_style, logo_url, updated_at
         FROM business_profile WHERE id = 1`,
      )
      .get();
    if (!row) {
      return { ...DEFAULT_PROFILE, updated_at: Date.now() };
    }
    return row;
  }

  updateProfile(patch: Partial<Omit<BusinessProfile, "updated_at">>): BusinessProfile {
    const cur = this.getProfile();
    const next: BusinessProfile = {
      company_name: patch.company_name ?? cur.company_name,
      contact_name: patch.contact_name ?? cur.contact_name,
      email: patch.email ?? cur.email,
      phone: patch.phone ?? cur.phone,
      website: patch.website ?? cur.website,
      address: patch.address ?? cur.address,
      tax_id: patch.tax_id ?? cur.tax_id,
      payment_details: patch.payment_details ?? cur.payment_details,
      default_notes: patch.default_notes ?? cur.default_notes,
      default_currency: (patch.default_currency ?? cur.default_currency).toUpperCase(),
      default_tax_rate: patch.default_tax_rate ?? cur.default_tax_rate,
      default_due_days: Math.max(0, Math.floor(patch.default_due_days ?? cur.default_due_days)),
      invoice_prefix: patch.invoice_prefix ?? cur.invoice_prefix,
      next_number: Math.max(1, Math.floor(patch.next_number ?? cur.next_number)),
      accent_color: patch.accent_color ?? cur.accent_color,
      header_style: patch.header_style ?? cur.header_style,
      font_style: patch.font_style ?? cur.font_style,
      logo_url: (patch.logo_url ?? cur.logo_url).trim(),
      updated_at: Date.now(),
    };

    this.db
      .query(
        `UPDATE business_profile
         SET company_name = ?, contact_name = ?, email = ?, phone = ?, website = ?,
             address = ?, tax_id = ?, payment_details = ?, default_notes = ?,
             default_currency = ?, default_tax_rate = ?, default_due_days = ?,
             invoice_prefix = ?, next_number = ?, accent_color = ?,
             header_style = ?, font_style = ?, logo_url = ?, updated_at = ?
         WHERE id = 1`,
      )
      .run(
        next.company_name,
        next.contact_name,
        next.email,
        next.phone,
        next.website,
        next.address,
        next.tax_id,
        next.payment_details,
        next.default_notes,
        next.default_currency,
        next.default_tax_rate,
        next.default_due_days,
        next.invoice_prefix,
        next.next_number,
        next.accent_color,
        next.header_style,
        next.font_style,
        next.logo_url,
        next.updated_at,
      );

    return next;
  }

  // ---- Branding Presets ----

  listBrandingPresets(): BrandingPresetRow[] {
    return this.db
      .query<BrandingPresetRow, []>(
        "SELECT * FROM branding_presets ORDER BY is_builtin DESC, id ASC",
      )
      .all();
  }

  getBrandingPreset(id: number): BrandingPresetRow | null {
    return this.db
      .query<BrandingPresetRow, [number]>("SELECT * FROM branding_presets WHERE id = ?")
      .get(id);
  }

  createBrandingPreset(input: BrandingPresetInput): BrandingPresetRow {
    const now = Date.now();
    const res = this.db
      .query(
        `INSERT INTO branding_presets (name, accent_color, header_style, font_style, logo_url, is_builtin, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
      )
      .run(
        input.name.trim(),
        input.accent_color.trim(),
        input.header_style ?? "bar",
        input.font_style ?? "sans",
        (input.logo_url ?? "").trim(),
        now,
        now,
      );
    return this.getBrandingPreset(Number(res.lastInsertRowid))!;
  }

  updateBrandingPreset(id: number, patch: Partial<BrandingPresetInput>): BrandingPresetRow | null {
    const cur = this.getBrandingPreset(id);
    if (!cur) return null;
    const now = Date.now();
    this.db
      .query(
        `UPDATE branding_presets
         SET name = ?, accent_color = ?, header_style = ?, font_style = ?, logo_url = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        (patch.name ?? cur.name).trim(),
        (patch.accent_color ?? cur.accent_color).trim(),
        patch.header_style ?? cur.header_style,
        patch.font_style ?? cur.font_style,
        (patch.logo_url ?? cur.logo_url).trim(),
        now,
        id,
      );
    return this.getBrandingPreset(id);
  }

  deleteBrandingPreset(id: number): boolean {
    const res = this.db.query("DELETE FROM branding_presets WHERE id = ?").run(id);
    return res.changes > 0;
  }

  applyBrandingPreset(id: number): { preset: BrandingPresetRow; profile: BusinessProfile } | null {
    const preset = this.getBrandingPreset(id);
    if (!preset) return null;
    const profile = this.updateProfile({
      accent_color: preset.accent_color,
      header_style: preset.header_style,
      font_style: preset.font_style,
      ...(preset.logo_url ? { logo_url: preset.logo_url } : {}),
    });
    const defBiz = this.getDefaultBusiness();
    this.db
      .query(
        `UPDATE businesses
         SET branding_preset_id = ?, accent_color = ?, header_style = ?, font_style = ?, logo_url = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        preset.id,
        preset.accent_color,
        preset.header_style,
        preset.font_style,
        preset.logo_url || defBiz.logo_url,
        Date.now(),
        defBiz.id,
      );
    return { preset, profile };
  }

  // ---- Saved Payment Methods ----

  listPaymentMethods(): PaymentMethodRow[] {
    return this.db
      .query<PaymentMethodRow, []>(
        "SELECT * FROM payment_methods ORDER BY is_default DESC, label COLLATE NOCASE ASC",
      )
      .all();
  }

  getPaymentMethod(id: number): PaymentMethodRow | null {
    return this.db
      .query<PaymentMethodRow, [number]>("SELECT * FROM payment_methods WHERE id = ?")
      .get(id);
  }

  getDefaultPaymentMethod(): PaymentMethodRow | null {
    return this.db
      .query<PaymentMethodRow, []>(
        "SELECT * FROM payment_methods WHERE is_default = 1 ORDER BY id ASC LIMIT 1",
      )
      .get();
  }

  createPaymentMethod(input: PaymentMethodInput): PaymentMethodRow {
    const now = Date.now();
    const isDefault = input.is_default ? 1 : 0;
    const runTx = this.db.transaction(() => {
      if (isDefault) {
        this.db.query("UPDATE payment_methods SET is_default = 0").run();
      }
      const res = this.db
        .query(
          `INSERT INTO payment_methods (label, method_type, details, currency, is_default, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          input.label.trim(),
          input.method_type ?? "bank",
          input.details.trim(),
          (input.currency ?? "").trim().toUpperCase(),
          isDefault,
          now,
          now,
        );
      return Number(res.lastInsertRowid);
    });
    const id = runTx();
    return this.getPaymentMethod(id)!;
  }

  updatePaymentMethod(id: number, patch: Partial<PaymentMethodInput>): PaymentMethodRow | null {
    const cur = this.getPaymentMethod(id);
    if (!cur) return null;
    const now = Date.now();
    const nextDefault = patch.is_default !== undefined ? (patch.is_default ? 1 : 0) : cur.is_default;
    const runTx = this.db.transaction(() => {
      if (nextDefault === 1) {
        this.db.query("UPDATE payment_methods SET is_default = 0 WHERE id != ?").run(id);
      }
      this.db
        .query(
          `UPDATE payment_methods
           SET label = ?, method_type = ?, details = ?, currency = ?, is_default = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(
          (patch.label ?? cur.label).trim(),
          patch.method_type ?? cur.method_type,
          (patch.details ?? cur.details).trim(),
          (patch.currency ?? cur.currency).trim().toUpperCase(),
          nextDefault,
          now,
          id,
        );
    });
    runTx();
    return this.getPaymentMethod(id);
  }

  deletePaymentMethod(id: number): boolean {
    const res = this.db.query("DELETE FROM payment_methods WHERE id = ?").run(id);
    return res.changes > 0;
  }

  // ---- Businesses (Business + Design + Payment Combos) ----

  listBusinesses(): BusinessRow[] {
    return this.db
      .query<BusinessRow, []>(
        `SELECT b.*,
                bp.name AS branding_preset_name,
                pm.label AS payment_method_label,
                COUNT(i.id) AS invoice_count
         FROM businesses b
         LEFT JOIN branding_presets bp ON bp.id = b.branding_preset_id
         LEFT JOIN payment_methods pm ON pm.id = b.default_payment_method_id
         LEFT JOIN invoices i ON i.business_id = b.id
         GROUP BY b.id
         ORDER BY b.is_default DESC, b.name COLLATE NOCASE ASC`,
      )
      .all();
  }

  getBusiness(id: number): BusinessRow | null {
    return this.db
      .query<BusinessRow, [number]>(
        `SELECT b.*,
                bp.name AS branding_preset_name,
                pm.label AS payment_method_label
         FROM businesses b
         LEFT JOIN branding_presets bp ON bp.id = b.branding_preset_id
         LEFT JOIN payment_methods pm ON pm.id = b.default_payment_method_id
         WHERE b.id = ?`,
      )
      .get(id);
  }

  getDefaultBusiness(): BusinessRow {
    const row = this.db
      .query<BusinessRow, []>(
        `SELECT b.*,
                bp.name AS branding_preset_name,
                pm.label AS payment_method_label
         FROM businesses b
         LEFT JOIN branding_presets bp ON bp.id = b.branding_preset_id
         LEFT JOIN payment_methods pm ON pm.id = b.default_payment_method_id
         ORDER BY b.is_default DESC, b.id ASC
         LIMIT 1`,
      )
      .get();
    if (row) return row;
    const p = this.getProfile();
    return this.createBusiness({
      name: p.company_name || "Default Business",
      company_name: p.company_name || "Your Studio LLC",
      email: p.email,
      address: p.address,
      is_default: true,
    });
  }

  createBusiness(input: BusinessInput): BusinessRow {
    const now = Date.now();
    const preset = input.branding_preset_id ? this.getBrandingPreset(input.branding_preset_id) : null;
    const pm = input.default_payment_method_id ? this.getPaymentMethod(input.default_payment_method_id) : null;
    const isDefault = input.is_default ? 1 : 0;

    const runTx = this.db.transaction(() => {
      if (isDefault) {
        this.db.query("UPDATE businesses SET is_default = 0").run();
      }
      const res = this.db
        .query(
          `INSERT INTO businesses (
            name, company_name, contact_name, email, phone, website, address, tax_id,
            default_currency, default_tax_rate, default_due_days, invoice_prefix, next_number,
            default_notes, branding_preset_id, accent_color, header_style, font_style, logo_url,
            default_payment_method_id, payment_details, is_default, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          input.name.trim(),
          input.company_name.trim(),
          (input.contact_name ?? "").trim(),
          (input.email ?? "").trim(),
          (input.phone ?? "").trim(),
          (input.website ?? "").trim(),
          (input.address ?? "").trim(),
          (input.tax_id ?? "").trim(),
          (input.default_currency ?? pm?.currency ?? "USD").trim().toUpperCase() || "USD",
          input.default_tax_rate ?? 0,
          Math.max(0, Math.floor(input.default_due_days ?? 14)),
          (input.invoice_prefix ?? "INV-").trim() || "INV-",
          Math.max(1, Math.floor(input.next_number ?? 1)),
          (input.default_notes ?? DEFAULT_PROFILE.default_notes).trim(),
          preset ? preset.id : (input.branding_preset_id ?? null),
          (input.accent_color ?? preset?.accent_color ?? "#E8532A").trim(),
          input.header_style ?? preset?.header_style ?? "bar",
          input.font_style ?? preset?.font_style ?? "sans",
          (input.logo_url ?? preset?.logo_url ?? "").trim(),
          pm ? pm.id : (input.default_payment_method_id ?? null),
          (input.payment_details ?? pm?.details ?? "").trim(),
          isDefault,
          now,
          now,
        );
      return Number(res.lastInsertRowid);
    });

    const id = runTx();
    const created = this.getBusiness(id)!;
    if (created.is_default === 1) {
      this.syncProfileFromBusiness(created);
    }
    return created;
  }

  updateBusiness(id: number, patch: Partial<BusinessInput>): BusinessRow | null {
    const cur = this.getBusiness(id);
    if (!cur) return null;
    const now = Date.now();

    const presetChanged =
      patch.branding_preset_id !== undefined && patch.branding_preset_id !== cur.branding_preset_id;
    const preset =
      patch.branding_preset_id !== undefined && patch.branding_preset_id !== null
        ? this.getBrandingPreset(patch.branding_preset_id)
        : null;

    const pmChanged =
      patch.default_payment_method_id !== undefined &&
      patch.default_payment_method_id !== cur.default_payment_method_id;
    const pm =
      patch.default_payment_method_id !== undefined && patch.default_payment_method_id !== null
        ? this.getPaymentMethod(patch.default_payment_method_id)
        : null;

    const nextDefault = patch.is_default !== undefined ? (patch.is_default ? 1 : 0) : cur.is_default;
    const nextAccent = (patch.accent_color ?? (presetChanged && preset ? preset.accent_color : cur.accent_color)).trim();
    const nextHeader = patch.header_style ?? (presetChanged && preset ? preset.header_style : cur.header_style);
    const nextFont = patch.font_style ?? (presetChanged && preset ? preset.font_style : cur.font_style);
    const nextLogo = (patch.logo_url ?? (presetChanged && preset?.logo_url ? preset.logo_url : cur.logo_url)).trim();
    const nextPaymentDetails = (
      patch.payment_details ?? (pmChanged && pm ? pm.details : cur.payment_details)
    ).trim();

    const runTx = this.db.transaction(() => {
      if (nextDefault === 1) {
        this.db.query("UPDATE businesses SET is_default = 0 WHERE id != ?").run(id);
      }
      this.db
        .query(
          `UPDATE businesses
           SET name = ?, company_name = ?, contact_name = ?, email = ?, phone = ?, website = ?,
               address = ?, tax_id = ?, default_currency = ?, default_tax_rate = ?,
               default_due_days = ?, invoice_prefix = ?, next_number = ?, default_notes = ?,
               branding_preset_id = ?, accent_color = ?, header_style = ?, font_style = ?, logo_url = ?,
               default_payment_method_id = ?, payment_details = ?, is_default = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(
          (patch.name ?? cur.name).trim(),
          (patch.company_name ?? cur.company_name).trim(),
          (patch.contact_name ?? cur.contact_name).trim(),
          (patch.email ?? cur.email).trim(),
          (patch.phone ?? cur.phone).trim(),
          (patch.website ?? cur.website).trim(),
          (patch.address ?? cur.address).trim(),
          (patch.tax_id ?? cur.tax_id).trim(),
          (patch.default_currency ?? cur.default_currency).trim().toUpperCase(),
          patch.default_tax_rate ?? cur.default_tax_rate,
          Math.max(0, Math.floor(patch.default_due_days ?? cur.default_due_days)),
          (patch.invoice_prefix ?? cur.invoice_prefix).trim() || "INV-",
          Math.max(1, Math.floor(patch.next_number ?? cur.next_number)),
          (patch.default_notes ?? cur.default_notes).trim(),
          patch.branding_preset_id !== undefined ? patch.branding_preset_id : cur.branding_preset_id,
          nextAccent,
          nextHeader,
          nextFont,
          nextLogo,
          patch.default_payment_method_id !== undefined
            ? patch.default_payment_method_id
            : cur.default_payment_method_id,
          nextPaymentDetails,
          nextDefault,
          now,
          id,
        );
    });
    runTx();
    const updated = this.getBusiness(id)!;
    if (updated.is_default === 1) {
      this.syncProfileFromBusiness(updated);
    }
    return updated;
  }

  deleteBusiness(id: number): { ok: boolean; error?: string } {
    const count = this.db.query<{ n: number }, []>("SELECT COUNT(*) AS n FROM businesses").get()?.n ?? 0;
    if (count <= 1) {
      return { ok: false, error: "At least one business must remain" };
    }
    const target = this.getBusiness(id);
    if (!target) return { ok: false, error: "Business not found" };
    const res = this.db.query("DELETE FROM businesses WHERE id = ?").run(id);
    if (res.changes > 0 && target.is_default === 1) {
      const next = this.db.query<{ id: number }, []>("SELECT id FROM businesses ORDER BY id ASC LIMIT 1").get();
      if (next) {
        this.db.query("UPDATE businesses SET is_default = 1 WHERE id = ?").run(next.id);
        const promoted = this.getBusiness(next.id);
        if (promoted) this.syncProfileFromBusiness(promoted);
      }
    }
    return { ok: res.changes > 0 };
  }

  private syncProfileFromBusiness(biz: BusinessRow) {
    this.updateProfile({
      company_name: biz.company_name,
      contact_name: biz.contact_name,
      email: biz.email,
      phone: biz.phone,
      website: biz.website,
      address: biz.address,
      tax_id: biz.tax_id,
      payment_details: biz.payment_details,
      default_notes: biz.default_notes,
      default_currency: biz.default_currency,
      default_tax_rate: biz.default_tax_rate,
      default_due_days: biz.default_due_days,
      invoice_prefix: biz.invoice_prefix,
      next_number: biz.next_number,
      accent_color: biz.accent_color,
      header_style: biz.header_style,
      font_style: biz.font_style,
      logo_url: biz.logo_url,
    });
  }

  private allocateInvoiceNumber(businessId?: number | null): string {
    const biz = businessId ? this.getBusiness(businessId) : this.getDefaultBusiness();
    const prefix = biz?.invoice_prefix ?? this.getProfile().invoice_prefix;
    let seq = Math.max(1, biz?.next_number ?? this.getProfile().next_number);
    let candidate = formatInvoiceNumber(prefix, seq);
    while (
      this.db
        .query<{ id: number }, [string]>("SELECT id FROM invoices WHERE invoice_number = ?")
        .get(candidate)
    ) {
      seq += 1;
      candidate = formatInvoiceNumber(prefix, seq);
    }
    if (biz) {
      this.db
        .query("UPDATE businesses SET next_number = ?, updated_at = ? WHERE id = ?")
        .run(seq + 1, Date.now(), biz.id);
    }
    this.db
      .query("UPDATE business_profile SET next_number = ?, updated_at = ? WHERE id = 1")
      .run(seq + 1, Date.now());
    return candidate;
  }

  // ---- Clients ----

  listClients(): ClientRow[] {
    return this.db
      .query<ClientRow, []>(
        `SELECT c.*,
                COUNT(i.id) AS invoice_count,
                COALESCE(SUM(CASE WHEN i.status != 'void' THEN i.total ELSE 0 END), 0) AS total_billed
         FROM clients c
         LEFT JOIN invoices i ON i.client_id = c.id
         GROUP BY c.id
         ORDER BY c.name COLLATE NOCASE ASC`,
      )
      .all();
  }

  getClient(id: number): ClientRow | null {
    return this.db.query<ClientRow, [number]>("SELECT * FROM clients WHERE id = ?").get(id);
  }

  createClient(input: ClientInput): ClientRow {
    const now = Date.now();
    const res = this.db
      .query(
        `INSERT INTO clients (name, company, email, address, tax_id, currency, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.name.trim(),
        (input.company ?? "").trim(),
        (input.email ?? "").trim(),
        (input.address ?? "").trim(),
        (input.tax_id ?? "").trim(),
        (input.currency ?? "").trim().toUpperCase(),
        (input.notes ?? "").trim(),
        now,
        now,
      );
    return this.getClient(Number(res.lastInsertRowid))!;
  }

  updateClient(id: number, patch: Partial<ClientInput>): ClientRow | null {
    const cur = this.getClient(id);
    if (!cur) return null;
    const now = Date.now();
    this.db
      .query(
        `UPDATE clients
         SET name = ?, company = ?, email = ?, address = ?, tax_id = ?, currency = ?, notes = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        (patch.name ?? cur.name).trim(),
        (patch.company ?? cur.company).trim(),
        (patch.email ?? cur.email).trim(),
        (patch.address ?? cur.address).trim(),
        (patch.tax_id ?? cur.tax_id).trim(),
        (patch.currency ?? cur.currency).trim().toUpperCase(),
        (patch.notes ?? cur.notes).trim(),
        now,
        id,
      );
    return this.getClient(id);
  }

  deleteClient(id: number): boolean {
    const res = this.db.query("DELETE FROM clients WHERE id = ?").run(id);
    return res.changes > 0;
  }

  // ---- Invoices ----

  private hydrateRow(raw: Omit<InvoiceRow, "effective_status">, todayIso?: string): InvoiceRow {
    return {
      ...raw,
      effective_status: resolveEffectiveStatus(raw.status, raw.due_date, todayIso),
    };
  }

  listInvoices(
    opts: { status?: string; search?: string; clientId?: number; businessId?: number; todayIso?: string } = {},
  ): InvoiceRow[] {
    const rows = this.db
      .query<Omit<InvoiceRow, "effective_status">, []>(
        `SELECT * FROM invoices ORDER BY issue_date DESC, id DESC`,
      )
      .all()
      .map((r) => this.hydrateRow(r, opts.todayIso));

    const statusFilter = (opts.status ?? "all").toLowerCase();
    const q = (opts.search ?? "").trim().toLowerCase();

    return rows.filter((row) => {
      if (opts.businessId && row.business_id !== opts.businessId) return false;
      if (opts.clientId && row.client_id !== opts.clientId) return false;
      if (statusFilter !== "all" && row.effective_status !== statusFilter) return false;
      if (q) {
        const hay = `${row.invoice_number} ${row.issuer_name} ${row.client_name} ${row.client_company} ${row.client_email} ${row.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  getInvoice(id: number, todayIso?: string): InvoiceDetail | null {
    const raw = this.db
      .query<Omit<InvoiceRow, "effective_status">, [number]>("SELECT * FROM invoices WHERE id = ?")
      .get(id);
    if (!raw) return null;
    const items = this.db
      .query<InvoiceItemRow, [number]>(
        "SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY position ASC, id ASC",
      )
      .all(id);
    return {
      ...this.hydrateRow(raw, todayIso),
      items,
    };
  }

  getSummary(todayIso?: string): InvoiceSummaryStats {
    const all = this.listInvoices({ todayIso });
    const counts = { all: all.length, draft: 0, sent: 0, paid: 0, overdue: 0, void: 0 };
    const totals_by_currency: InvoiceSummaryStats["totals_by_currency"] = {};

    for (const inv of all) {
      counts[inv.effective_status] += 1;
      const cur = inv.currency || "USD";
      if (!totals_by_currency[cur]) {
        totals_by_currency[cur] = { paid: 0, outstanding: 0, draft: 0, overdue: 0 };
      }
      const bucket = totals_by_currency[cur]!;
      if (inv.effective_status === "paid") {
        bucket.paid = Math.round((bucket.paid + inv.total) * 100) / 100;
      } else if (inv.effective_status === "sent") {
        bucket.outstanding = Math.round((bucket.outstanding + inv.total) * 100) / 100;
      } else if (inv.effective_status === "overdue") {
        bucket.overdue = Math.round((bucket.overdue + inv.total) * 100) / 100;
        bucket.outstanding = Math.round((bucket.outstanding + inv.total) * 100) / 100;
      } else if (inv.effective_status === "draft") {
        bucket.draft = Math.round((bucket.draft + inv.total) * 100) / 100;
      }
    }

    return { counts, totals_by_currency };
  }

  createInvoice(input: CreateInvoiceInput): InvoiceDetail {
    const biz = input.business_id ? this.getBusiness(input.business_id) : this.getDefaultBusiness();
    const profile = this.getProfile();
    const client = input.client_id ? this.getClient(input.client_id) : null;
    const bizPm = biz?.default_payment_method_id
      ? this.getPaymentMethod(biz.default_payment_method_id)
      : null;

    const invoiceNumber = input.invoice_number?.trim() || this.allocateInvoiceNumber(biz?.id);
    const issueDate = input.issue_date?.trim() || formatIsoDate();
    const dueDate = input.due_date?.trim() || addDaysIso(issueDate, biz?.default_due_days ?? profile.default_due_days);
    const currency = (
      input.currency?.trim() ||
      client?.currency ||
      biz?.default_currency ||
      profile.default_currency ||
      "USD"
    ).toUpperCase();
    const status: InvoiceStatus = input.status ?? "draft";
    const discountType: DiscountType = input.discount_type ?? "percent";
    const discountValue = input.discount_value ?? 0;
    const taxRate = input.tax_rate ?? biz?.default_tax_rate ?? profile.default_tax_rate;
    const shipping = input.shipping ?? 0;

    const totals = computeInvoiceTotals({
      items: input.items,
      discount_type: discountType,
      discount_value: discountValue,
      tax_rate: taxRate,
      shipping,
    });

    const now = Date.now();
    const paidAt = status === "paid" ? now : null;
    const resolvedPaymentDetails =
      input.payment_details ??
      bizPm?.details ??
      this.getDefaultPaymentMethod()?.details ??
      (biz?.payment_details || undefined) ??
      profile.payment_details;

    const runTx = this.db.transaction(() => {
      const res = this.db
        .query(
          `INSERT INTO invoices (
            invoice_number, status, business_id, client_id, issue_date, due_date, currency,
            issuer_name, issuer_email, issuer_phone, issuer_address, issuer_tax_id,
            client_name, client_company, client_email, client_address, client_tax_id,
            subtotal, discount_type, discount_value, discount_amount,
            tax_rate, tax_amount, shipping, total,
            notes, payment_details, accent_color, header_style, font_style, logo_url,
            paid_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          invoiceNumber,
          status,
          biz ? biz.id : null,
          client ? client.id : (input.client_id ?? null),
          issueDate,
          dueDate,
          currency,
          input.issuer_name ?? biz?.company_name ?? profile.company_name,
          input.issuer_email ?? biz?.email ?? profile.email,
          input.issuer_phone ?? biz?.phone ?? profile.phone,
          input.issuer_address ?? biz?.address ?? profile.address,
          input.issuer_tax_id ?? biz?.tax_id ?? profile.tax_id,
          input.client_name ?? client?.name ?? "",
          input.client_company ?? client?.company ?? "",
          input.client_email ?? client?.email ?? "",
          input.client_address ?? client?.address ?? "",
          input.client_tax_id ?? client?.tax_id ?? "",
          totals.subtotal,
          discountType,
          discountValue,
          totals.discount_amount,
          taxRate,
          totals.tax_amount,
          totals.shipping,
          totals.total,
          input.notes ?? biz?.default_notes ?? profile.default_notes,
          resolvedPaymentDetails,
          input.accent_color ?? biz?.accent_color ?? profile.accent_color,
          input.header_style ?? biz?.header_style ?? profile.header_style,
          input.font_style ?? biz?.font_style ?? profile.font_style,
          input.logo_url ?? biz?.logo_url ?? profile.logo_url,
          paidAt,
          now,
          now,
        );

      const invoiceId = Number(res.lastInsertRowid);
      const insertItem = this.db.query(
        `INSERT INTO invoice_items (invoice_id, position, description, quantity, unit, unit_price, amount)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      );
      totals.items.forEach((it, idx) => {
        insertItem.run(invoiceId, idx, it.description, it.quantity, it.unit, it.unit_price, it.amount);
      });

      return invoiceId;
    });

    const id = runTx();
    return this.getInvoice(id)!;
  }

  updateInvoice(id: number, patch: UpdateInvoiceInput): InvoiceDetail | null {
    const cur = this.getInvoice(id);
    if (!cur) return null;

    const discountType: DiscountType = patch.discount_type ?? cur.discount_type;
    const discountValue = patch.discount_value ?? cur.discount_value;
    const taxRate = patch.tax_rate ?? cur.tax_rate;
    const shipping = patch.shipping ?? cur.shipping;
    const nextItems: LineItemInput[] =
      patch.items ??
      cur.items.map((it) => ({
        description: it.description,
        quantity: it.quantity,
        unit: it.unit,
        unit_price: it.unit_price,
      }));

    const totals = computeInvoiceTotals({
      items: nextItems,
      discount_type: discountType,
      discount_value: discountValue,
      tax_rate: taxRate,
      shipping,
    });

    const nextStatus: InvoiceStatus = patch.status ?? cur.status;
    const now = Date.now();
    const paidAt =
      nextStatus === "paid" ? (cur.paid_at ?? now) : nextStatus === "draft" || nextStatus === "sent" ? null : cur.paid_at;

    const runTx = this.db.transaction(() => {
      this.db
        .query(
          `UPDATE invoices
           SET invoice_number = ?, status = ?, business_id = ?, client_id = ?, issue_date = ?, due_date = ?, currency = ?,
               issuer_name = ?, issuer_email = ?, issuer_phone = ?, issuer_address = ?, issuer_tax_id = ?,
               client_name = ?, client_company = ?, client_email = ?, client_address = ?, client_tax_id = ?,
               subtotal = ?, discount_type = ?, discount_value = ?, discount_amount = ?,
               tax_rate = ?, tax_amount = ?, shipping = ?, total = ?,
               notes = ?, payment_details = ?, accent_color = ?, header_style = ?, font_style = ?, logo_url = ?,
               paid_at = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(
          patch.invoice_number?.trim() || cur.invoice_number,
          nextStatus,
          patch.business_id !== undefined ? patch.business_id : cur.business_id,
          patch.client_id !== undefined ? patch.client_id : cur.client_id,
          patch.issue_date ?? cur.issue_date,
          patch.due_date ?? cur.due_date,
          (patch.currency ?? cur.currency).toUpperCase(),
          patch.issuer_name ?? cur.issuer_name,
          patch.issuer_email ?? cur.issuer_email,
          patch.issuer_phone ?? cur.issuer_phone,
          patch.issuer_address ?? cur.issuer_address,
          patch.issuer_tax_id ?? cur.issuer_tax_id,
          patch.client_name ?? cur.client_name,
          patch.client_company ?? cur.client_company,
          patch.client_email ?? cur.client_email,
          patch.client_address ?? cur.client_address,
          patch.client_tax_id ?? cur.client_tax_id,
          totals.subtotal,
          discountType,
          discountValue,
          totals.discount_amount,
          taxRate,
          totals.tax_amount,
          totals.shipping,
          totals.total,
          patch.notes ?? cur.notes,
          patch.payment_details ?? cur.payment_details,
          patch.accent_color ?? cur.accent_color,
          patch.header_style ?? cur.header_style,
          patch.font_style ?? cur.font_style,
          patch.logo_url ?? cur.logo_url,
          paidAt,
          now,
          id,
        );

      if (patch.items) {
        this.db.query("DELETE FROM invoice_items WHERE invoice_id = ?").run(id);
        const insertItem = this.db.query(
          `INSERT INTO invoice_items (invoice_id, position, description, quantity, unit, unit_price, amount)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        );
        totals.items.forEach((it, idx) => {
          insertItem.run(id, idx, it.description, it.quantity, it.unit, it.unit_price, it.amount);
        });
      }
    });

    runTx();
    return this.getInvoice(id);
  }

  setInvoiceStatus(id: number, status: InvoiceStatus): InvoiceDetail | null {
    return this.updateInvoice(id, { status });
  }

  duplicateInvoice(id: number): InvoiceDetail | null {
    const cur = this.getInvoice(id);
    if (!cur) return null;
    const profile = this.getProfile();
    const issueDate = formatIsoDate();
    const dueDate = addDaysIso(issueDate, profile.default_due_days);
    return this.createInvoice({
      status: "draft",
      business_id: cur.business_id,
      client_id: cur.client_id,
      issue_date: issueDate,
      due_date: dueDate,
      currency: cur.currency,
      issuer_name: cur.issuer_name,
      issuer_email: cur.issuer_email,
      issuer_phone: cur.issuer_phone,
      issuer_address: cur.issuer_address,
      issuer_tax_id: cur.issuer_tax_id,
      client_name: cur.client_name,
      client_company: cur.client_company,
      client_email: cur.client_email,
      client_address: cur.client_address,
      client_tax_id: cur.client_tax_id,
      discount_type: cur.discount_type,
      discount_value: cur.discount_value,
      tax_rate: cur.tax_rate,
      shipping: cur.shipping,
      notes: cur.notes,
      payment_details: cur.payment_details,
      accent_color: cur.accent_color,
      header_style: cur.header_style as HeaderStyle | "",
      font_style: cur.font_style as FontStyle | "",
      logo_url: cur.logo_url,
      items: cur.items.map((it) => ({
        description: it.description,
        quantity: it.quantity,
        unit: it.unit,
        unit_price: it.unit_price,
      })),
    });
  }

  deleteInvoice(id: number): boolean {
    const res = this.db.query("DELETE FROM invoices WHERE id = ?").run(id);
    return res.changes > 0;
  }

  seedSampleData(): { clientsCreated: number; invoicesCreated: number } {
    let usPm = this.listPaymentMethods().find((m) => m.label.includes("Mercury")) ?? null;
    let euPm = this.listPaymentMethods().find((m) => m.label.includes("Wise")) ?? null;
    if (!usPm) {
      usPm = this.createPaymentMethod({
        label: "US ACH / Wire (Mercury)",
        method_type: "bank",
        currency: "USD",
        is_default: true,
        details:
          "ACH / Wire Transfer\nBank: Mercury / Choice Financial Group\nRouting: 091311229 · Account: 2024981104\nReference: Include invoice number",
      });
    }
    if (!euPm) {
      euPm = this.createPaymentMethod({
        label: "EU SEPA Transfer (Wise)",
        method_type: "sepa",
        currency: "EUR",
        is_default: false,
        details:
          "SEPA Bank Transfer (EUR)\nAccount Holder: Northstar Europe OÜ\nIBAN: BE68 9670 1234 5678 · BIC: TRWIBEB1XXX\nReference: Include invoice number",
      });
    }

    const presets = this.listBrandingPresets();
    const terracotta = presets.find((p) => p.name === "Terracotta Studio") ?? presets[0] ?? null;
    const slate = presets.find((p) => p.name === "Executive Slate") ?? presets[1] ?? null;

    const defaultBiz = this.getDefaultBusiness();
    const usBiz = this.updateBusiness(defaultBiz.id, {
      name: "Northstar US (USD)",
      company_name: "Northstar Systems Studio LLC",
      contact_name: "Alex Mercer",
      email: "billing@northstar.studio",
      phone: "+1 (415) 555-0194",
      website: "https://northstar.studio",
      address: "548 Market St, PMB 41200\nSan Francisco, CA 94104",
      tax_id: "US-EIN 84-2910482",
      default_currency: "USD",
      default_tax_rate: 0,
      default_due_days: 14,
      invoice_prefix: "US-",
      default_notes: "Payment is due within 14 days of invoice date. Thank you for partnering with us.",
      branding_preset_id: terracotta?.id ?? null,
      accent_color: terracotta?.accent_color ?? "#E8532A",
      header_style: terracotta?.header_style ?? "bar",
      font_style: terracotta?.font_style ?? "sans",
      default_payment_method_id: usPm.id,
      payment_details: usPm.details,
      is_default: true,
    })!;

    const existingEu = this.listBusinesses().find((b) => b.name.includes("Europe"));
    const euBiz =
      existingEu ??
      this.createBusiness({
        name: "Northstar Europe (EUR)",
        company_name: "Northstar Europe OÜ",
        contact_name: "Alex Mercer",
        email: "eu-billing@northstar.studio",
        phone: "+372 5550 1924",
        website: "https://northstar.studio",
        address: "Sepapaja tn 6\n15551 Tallinn, Estonia",
        tax_id: "EE102489120",
        default_currency: "EUR",
        default_tax_rate: 0,
        default_due_days: 14,
        invoice_prefix: "EU-",
        default_notes: "Reverse charge: VAT to be accounted for by the recipient under EU Article 196.",
        branding_preset_id: slate?.id ?? null,
        accent_color: slate?.accent_color ?? "#1E293B",
        header_style: slate?.header_style ?? "banner",
        font_style: slate?.font_style ?? "serif",
        default_payment_method_id: euPm.id,
        payment_details: euPm.details,
        is_default: false,
      });

    const today = formatIsoDate();
    const acme = this.createClient({
      name: "Marta Kaufmann",
      company: "Northwind Robotics Inc.",
      email: "ap@northwind-robotics.example",
      address: "2100 Seaport Blvd, Floor 6\nBoston, MA 02210",
      tax_id: "US-EIN 47-8821903",
      currency: "USD",
    });
    const sable = this.createClient({
      name: "Ben Okoro",
      company: "Sable & Co. Design",
      email: "finance@sableco.example",
      address: "42 Clerkenwell Road\nLondon EC1M 5PS, UK",
      tax_id: "GB 382 9104 77",
      currency: "USD",
    });
    const kestrel = this.createClient({
      name: "Jonas Lind",
      company: "Kestrel Cloud AB",
      email: "invoices@kestrelcloud.example",
      address: "Kungsgatan 44\n111 35 Stockholm, Sweden",
      tax_id: "SE559102837401",
      currency: "EUR",
    });

    this.createInvoice({
      status: "paid",
      business_id: usBiz.id,
      client_id: acme.id,
      issue_date: addDaysIso(today, -28),
      due_date: addDaysIso(today, -14),
      currency: "USD",
      tax_rate: 0,
      items: [
        { description: "Distributed Telemetry Architecture & RFC", quantity: 18, unit: "hrs", unit_price: 165 },
        { description: "Rust Edge Collector Prototype & Benchmarks", quantity: 12, unit: "hrs", unit_price: 165 },
        { description: "Load-testing Cluster Provisioning", quantity: 1, unit: "flat", unit_price: 450 },
      ],
    });

    this.createInvoice({
      status: "sent",
      business_id: usBiz.id,
      client_id: sable.id,
      issue_date: addDaysIso(today, -3),
      due_date: addDaysIso(today, 11),
      currency: "USD",
      discount_type: "percent",
      discount_value: 5,
      tax_rate: 8.5,
      items: [
        { description: "Design System Token Audit & React 19 Migration", quantity: 24, unit: "hrs", unit_price: 150 },
        { description: "Interactive Component Storybook Setup", quantity: 1, unit: "flat", unit_price: 800 },
      ],
    });

    this.createInvoice({
      status: "sent",
      business_id: euBiz.id,
      client_id: kestrel.id,
      issue_date: addDaysIso(today, -24),
      due_date: addDaysIso(today, -10),
      currency: "EUR",
      tax_rate: 0,
      notes: "Reverse charge: VAT to be accounted for by the recipient under EU Article 196.",
      items: [
        { description: "Quarterly Infrastructure Reliability Retainer", quantity: 1, unit: "mo", unit_price: 3200 },
        { description: "Incident Postmortem & Runbook Workshop", quantity: 4, unit: "hrs", unit_price: 145 },
      ],
    });

    this.createInvoice({
      status: "draft",
      business_id: usBiz.id,
      client_id: acme.id,
      issue_date: today,
      due_date: addDaysIso(today, 14),
      currency: "USD",
      items: [
        { description: "Phase 2 Production Rollout & Monitoring", quantity: 16, unit: "hrs", unit_price: 165 },
        { description: "Team Handoff & Documentation", quantity: 4, unit: "hrs", unit_price: 165 },
      ],
    });

    return { clientsCreated: 3, invoicesCreated: 4 };
  }
}

let singleton: InvoiceStore | null = null;
export function getStore(): InvoiceStore {
  if (!singleton) singleton = new InvoiceStore();
  return singleton;
}
