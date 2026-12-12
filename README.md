# Invoice Generator

A fast, local-first invoice generator with multi-business **Presets** (Business + Design + Payment combos), live A4/Letter print & PDF preview, standalone HTML & CSV export, local SQLite storage, and an embedded **Chat with Assistant** AI billing agent (`invoice-assistant`).

## What's Included

| Kind | Name | Purpose |
| --- | --- | --- |
| Dashboard | `invoice-generator` | 3-pane React + Hono invoice workspace with local SQLite storage, Business + Design + Payment presets, live print/PDF preview, HTML & CSV export, mobile drill-down, and embedded ADI assistant drawer |
| Tool | `invoice-cli` | CLI tool (`tools/invoice-cli.ts`) exposing invoices, clients, presets/businesses, branding designs, payment methods, and receivables summaries |
| Agent | `invoice-assistant` | Backend-less billing assistant (`agents/invoice-assistant.toml`) wired to `invoice-cli` — attach any LLM backend to draft invoices and track receivables |

## Highlights

- **Business + Design + Payment Presets** — Bundle each legal entity (company info, tax/VAT ID, currency, independent prefix & numbering) with its own visual branding design and default payment rail. Switch all three on an invoice in one click.
- **6 Curated Branding Designs + Custom Presets** — Choose between Top Accent Bar, Full Accent Banner, or Minimal Hairline headers, Modern Sans / Editorial Serif / Technical Mono typography, custom accent colors, and optional logos. Every invoice preserves its own design snapshot.
- **Saved Payment Methods & Client Directory** — Reuse bank/ACH/wire, SEPA/IBAN, PayPal, Stripe/card, or crypto payment instructions and client billing profiles across invoices.
- **Print-ready PDF, Standalone HTML & CSV** — Live white-paper preview with dedicated `@media print` styling, 1-click downloadable HTML invoices, and CSV ledger exports for accounting.
- **Embedded AI Billing Assistant** — Click **Chat with Assistant** to open a persistent embedded ADI messenger drawer (`invoice-assistant`) that drafts invoices, updates statuses, and summarizes receivables without leaving the app.
- **Responsive Mobile & Dark/Light Themes** — Clean mobile drill-down layout (`List ↔ Invoice`) with full editing, previewing, and Settings tabs on phones.

## Getting Started

1. Install this bundle from the ADI Marketplace (globally or into a new project, e.g. **Invoices**).
2. Open `https://invoice-generator.adi/` and configure your **Presets**, **Designs**, **Payments**, and **Clients** inside **Settings**.
3. Click **Setup Agent** (or open **Settings → Agents** in ADI) to attach any configured LLM backend to `invoice-assistant`.
4. Once ready, click **Chat with Assistant** anytime to draft invoices or review receivables right inside the workspace.

## Licence

MIT.
