export type DiscountType = "percent" | "fixed";
export type InvoiceStatus = "draft" | "sent" | "paid" | "overdue" | "void";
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

export interface LineItemDraft {
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
}

export interface InvoiceItemRow extends LineItemDraft {
  id: number;
  invoice_id: number;
  position: number;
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
  header_style: HeaderStyle | "";
  font_style: FontStyle | "";
  logo_url: string;
  paid_at: number | null;
  created_at: number;
  updated_at: number;
}

export interface InvoiceDetail extends InvoiceRow {
  items: InvoiceItemRow[];
}

export interface InvoicePayload {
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
  items: LineItemDraft[];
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

export interface LlmBackendOption {
  id: string;
  label: string;
  model: string;
  runtime: string;
}

export interface SupportingPartsStatus {
  checkedAt: number;
  reachable: boolean;
  error?: string;
  installed: boolean;
  ready: boolean;
  tool: {
    name: string;
    installed: boolean;
    id: string | null;
    project: string | null;
    runtime: string | null;
  };
  agent: {
    name: string;
    installed: boolean;
    id: string | null;
    project: string | null;
    runnable: boolean;
    running: boolean;
    hasTool: boolean;
    backendsCount: number;
  };
  availableBackends: LlmBackendOption[];
}

export interface AssistantTurn {
  role: string;
  text: string;
  seq: number;
  at: number;
  pending: boolean;
}

export interface AssistantRunSnapshot {
  runId: string;
  agent: string;
  running: boolean;
  state: string | null;
  output: string;
  turns: AssistantTurn[];
}
