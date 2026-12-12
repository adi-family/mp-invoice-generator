#!/usr/bin/env bun
// CLI tool for the `invoice-assistant` agent — manages invoices, clients, and business profile
// over the Invoice Generator HTTP API (default: https://invoice-generator.adi, override via INVOICE_GENERATOR_URL).

const DEFAULT_BASE_URL = "https://invoice-generator.adi";

const HELP_TEXT = `invoice-cli — Manage invoices, clients, and receivables in Invoice Generator

USAGE:
  invoice-cli list [--status all|draft|sent|paid|overdue|void] [--search <query>]
  invoice-cli get <id>
  invoice-cli create '<json>'
  invoice-cli update <id> '<json>'
  invoice-cli status <id> <draft|sent|paid|overdue|void>
  invoice-cli duplicate <id>
  invoice-cli summary
  invoice-cli profile
  invoice-cli businesses list
  invoice-cli businesses create '<json>'
  invoice-cli clients list
  invoice-cli clients create '<json>'
  invoice-cli branding list
  invoice-cli branding apply <id>
  invoice-cli payment-methods list
  invoice-cli payment-methods create '<json>'

CREATE PAYLOAD (JSON):
  client_id       number      Optional existing client ID (auto-fills client fields)
  client_name     string      Client contact name (if not using client_id)
  client_company  string      Client company name
  client_email    string      Client email
  client_address  string      Client billing address
  currency        string      ISO code (e.g. "USD", "EUR", "GBP")
  issue_date      string      YYYY-MM-DD (defaults to today)
  due_date        string      YYYY-MM-DD (defaults to issue_date + profile default_due_days)
  discount_type   string      "percent" | "fixed"
  discount_value  number      Discount amount or percentage
  tax_rate        number      Tax percentage (0-100)
  shipping        number      Optional shipping or extra fee
  notes           string      Invoice notes
  items           array       Required: [{ "description", "quantity", "unit?", "unit_price" }]

EXAMPLES:
  invoice-cli summary
  invoice-cli list --status overdue
  invoice-cli businesses list
  invoice-cli businesses create '<json>'
  invoice-cli clients list
  invoice-cli create '{"client_id":1,"items":[{"description":"Architecture review","quantity":8,"unit":"hrs","unit_price":160}]}'
  invoice-cli status 4 paid

ENV:
  INVOICE_GENERATOR_URL   Base URL of the Invoice Generator dashboard (default: https://invoice-generator.adi)`;

export function getBaseUrl(env: Record<string, string | undefined> = process.env): string {
  return (env.INVOICE_GENERATOR_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");
}

function isLocalAdiUrl(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return host === "adi" || host.endsWith(".adi");
  } catch {
    return false;
  }
}

async function apiJson<T>(baseUrl: string, path: string, init?: RequestInit): Promise<T> {
  const url = `${baseUrl}${path}`;
  const reqInit: RequestInit & { tls?: { rejectUnauthorized: boolean } } = { ...init };
  if (isLocalAdiUrl(url)) {
    reqInit.tls = { rejectUnauthorized: false };
  }
  const res = await fetch(url, reqInit);
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const errMsg =
      typeof data === "object" && data !== null && "error" in data
        ? String((data as { error: unknown }).error)
        : `HTTP ${res.status} ${res.statusText}`;
    throw new Error(`${init?.method ?? "GET"} ${url} failed: ${errMsg}`);
  }
  return data as T;
}

function parseJsonArg(raw: string | undefined, label: string): Record<string, unknown> {
  if (!raw) throw new Error(`Missing ${label} JSON payload`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Invalid ${label} JSON: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`${label} payload must be a JSON object`);
  }
  return parsed as Record<string, unknown>;
}

function parseIdArg(raw: string | undefined, label = "invoice"): number {
  const id = Number(raw);
  if (!raw || !Number.isInteger(id) || id <= 0) {
    throw new Error(`Invalid ${label} id: ${raw ?? "(missing)"}`);
  }
  return id;
}

export async function runCli(
  argv: string[],
  opts: { baseUrl?: string; stdout?: (s: string) => void; stderr?: (s: string) => void } = {},
): Promise<number> {
  const out = opts.stdout ?? ((s: string) => console.log(s));
  const err = opts.stderr ?? ((s: string) => console.error(s));
  const baseUrl = (opts.baseUrl ?? getBaseUrl()).replace(/\/+$/, "");

  const cmd = argv[0];
  if (
    !cmd ||
    cmd === "--help" ||
    cmd === "-h" ||
    cmd === "help" ||
    (cmd === "llm" && argv[1] === "help")
  ) {
    out(HELP_TEXT);
    return 0;
  }

  try {
    if (cmd === "profile") {
      const data = await apiJson(baseUrl, "/api/profile");
      out(JSON.stringify(data, null, 2));
      return 0;
    }

    if (cmd === "summary") {
      const data = await apiJson(baseUrl, "/api/summary");
      out(JSON.stringify(data, null, 2));
      return 0;
    }

    if (cmd === "businesses") {
      const sub = argv[1] ?? "list";
      if (sub === "list") {
        const data = await apiJson(baseUrl, "/api/businesses");
        out(JSON.stringify(data, null, 2));
        return 0;
      }
      if (sub === "create") {
        const payload = parseJsonArg(argv[2], "business");
        const data = await apiJson(baseUrl, "/api/businesses", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
        out(JSON.stringify(data, null, 2));
        return 0;
      }
      throw new Error(`Unknown businesses subcommand: ${sub}`);
    }

    if (cmd === "clients") {
      const sub = argv[1] ?? "list";
      if (sub === "list") {
        const data = await apiJson(baseUrl, "/api/clients");
        out(JSON.stringify(data, null, 2));
        return 0;
      }
      if (sub === "create") {
        const payload = parseJsonArg(argv[2], "client");
        const data = await apiJson(baseUrl, "/api/clients", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
        out(JSON.stringify(data, null, 2));
        return 0;
      }
      throw new Error(`Unknown clients subcommand: ${sub}`);
    }

    if (cmd === "branding") {
      const sub = argv[1] ?? "list";
      if (sub === "list") {
        const data = await apiJson(baseUrl, "/api/branding-presets");
        out(JSON.stringify(data, null, 2));
        return 0;
      }
      if (sub === "apply") {
        const id = parseIdArg(argv[2], "branding preset");
        const data = await apiJson(baseUrl, `/api/branding-presets/${id}/apply`, { method: "POST" });
        out(JSON.stringify(data, null, 2));
        return 0;
      }
      throw new Error(`Unknown branding subcommand: ${sub}`);
    }

    if (cmd === "payment-methods") {
      const sub = argv[1] ?? "list";
      if (sub === "list") {
        const data = await apiJson(baseUrl, "/api/payment-methods");
        out(JSON.stringify(data, null, 2));
        return 0;
      }
      if (sub === "create") {
        const payload = parseJsonArg(argv[2], "payment method");
        const data = await apiJson(baseUrl, "/api/payment-methods", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
        out(JSON.stringify(data, null, 2));
        return 0;
      }
      throw new Error(`Unknown payment-methods subcommand: ${sub}`);
    }

    if (cmd === "list") {
      let status = "all";
      let search = "";
      for (let i = 1; i < argv.length; i++) {
        const arg = argv[i]!;
        if (arg === "--status") status = argv[++i] ?? status;
        else if (arg.startsWith("--status=")) status = arg.slice("--status=".length);
        else if (arg === "--search") search = argv[++i] ?? search;
        else if (arg.startsWith("--search=")) search = arg.slice("--search=".length);
        else throw new Error(`Unknown list option: ${arg}`);
      }
      const qs = new URLSearchParams();
      if (status && status !== "all") qs.set("status", status);
      if (search) qs.set("search", search);
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      const data = await apiJson(baseUrl, `/api/invoices${suffix}`);
      out(JSON.stringify(data, null, 2));
      return 0;
    }

    if (cmd === "get") {
      const id = parseIdArg(argv[1]);
      const data = await apiJson(baseUrl, `/api/invoices/${id}`);
      out(JSON.stringify(data, null, 2));
      return 0;
    }

    if (cmd === "create") {
      const payload = parseJsonArg(argv[1], "invoice");
      const data = await apiJson(baseUrl, "/api/invoices", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      out(JSON.stringify(data, null, 2));
      return 0;
    }

    if (cmd === "update") {
      const id = parseIdArg(argv[1]);
      const payload = parseJsonArg(argv[2], "invoice");
      const data = await apiJson(baseUrl, `/api/invoices/${id}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      out(JSON.stringify(data, null, 2));
      return 0;
    }

    if (cmd === "status") {
      const id = parseIdArg(argv[1]);
      const nextStatus = argv[2];
      if (!nextStatus) throw new Error("Missing status (draft|sent|paid|overdue|void)");
      const data = await apiJson(baseUrl, `/api/invoices/${id}/status`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      out(JSON.stringify(data, null, 2));
      return 0;
    }

    if (cmd === "duplicate") {
      const id = parseIdArg(argv[1]);
      const data = await apiJson(baseUrl, `/api/invoices/${id}/duplicate`, {
        method: "POST",
      });
      out(JSON.stringify(data, null, 2));
      return 0;
    }

    throw new Error(`Unknown command: ${cmd}. Run 'invoice-cli --help' for usage.`);
  } catch (e) {
    err(`invoice-cli error: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
}

if (import.meta.main) {
  const code = await runCli(process.argv.slice(2));
  process.exit(code);
}
