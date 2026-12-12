# Invoice Generator

A fast, self-hosted invoice generator with local SQLite storage, live print/PDF preview, client directory, CSV ledger export, and an optional AI billing assistant (`invoice-assistant`) that drafts invoices and tracks receivables from plain-English prompts.

## What's Included

| Kind | Name | Purpose |
| --- | --- | --- |
| Dashboard | `invoice-generator` | React + Hono invoice workspace with local SQLite storage, client directory, business profile settings, live A4/Letter preview, Print/PDF, and HTML/CSV export |
| Tool | `invoice-cli` | CLI tool (`tools/invoice-cli.ts`) exposing invoice creation, status updates, client lookup, business profile, and receivables summary over the Invoice Generator API |
| Agent | `invoice-assistant` | Backend-less billing assistant (`agents/invoice-assistant.toml`) wired to `invoice-cli` — attach any LLM backend you prefer |

## Highlights

- **Fast invoice authoring** — Auto-numbered invoices (`INV-2026-001`), reusable clients, flexible line items with quantities/units, percentage or fixed discounts, tax rates, and multi-currency formatting.
- **Print-ready PDF & standalone HTML** — Crisp white-paper invoice preview with dedicated `@media print` styling for 1-click **Print / Save PDF**, plus downloadable standalone HTML files and CSV ledger exports.
- **Receivables tracking** — Track `draft`, `sent`, `paid`, `overdue`, and `void` invoices with automatic overdue detection and a live KPI summary strip.
- **AI billing assistant** — Tell `invoice-assistant` something like *"Draft an invoice for Acme Corp: 12 hours of architecture consulting at $160/hr plus $250 cloud setup, Net 30"* and it creates a ready-to-review draft via `invoice-cli`.
- **Local-first storage** — Everything lives in a local SQLite database (`data/invoices.sqlite` via `bun:sqlite`) with zero external accounts or cloud lock-in.

## Getting Started

1. Install this bundle from the ADI Marketplace (into a new project, e.g. **Invoices**).
2. Open `https://invoice-generator.adi/` and configure your **Business Profile** (or click **Load sample data** to explore right away).
3. Attach any configured LLM backend to `invoice-assistant` from **Settings → Agents** (or run `adi-mono agents save invoice-assistant --llm <backend-id>`).
4. Create invoices in the UI or ask `invoice-assistant` to draft them for you.

## Checking It Works

```sh
bun test
```

## Licence

MIT.
