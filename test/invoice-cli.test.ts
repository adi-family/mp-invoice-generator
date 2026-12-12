import { afterEach, describe, expect, test } from "bun:test";
import { InvoiceStore } from "../dashboards/invoice-generator/backend/src/lib/db.ts";
import { createInvoiceRoutes } from "../dashboards/invoice-generator/backend/src/routes/invoices.ts";
import { runCli } from "../tools/invoice-cli.ts";

describe("invoice-cli tool", () => {
  let store: InvoiceStore | null = null;
  let server: ReturnType<typeof Bun.serve> | null = null;

  afterEach(() => {
    server?.stop(true);
    server = null;
    store?.close();
    store = null;
  });

  function startTestServer(): string {
    store = new InvoiceStore(":memory:");
    const app = createInvoiceRoutes(() => store!);
    server = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch(req) {
        const url = new URL(req.url);
        const rewritten = new URL(req.url);
        rewritten.pathname = url.pathname.startsWith("/api/")
          ? url.pathname.slice(4)
          : url.pathname === "/api"
            ? "/"
            : url.pathname;
        return app.fetch(new Request(rewritten.toString(), req));
      },
    });
    return `http://127.0.0.1:${server.port}`;
  }

  test("prints help without calling API", async () => {
    const out: string[] = [];
    const code = await runCli(["--help"], { stdout: (s) => out.push(s) });
    expect(code).toBe(0);
    expect(out.join("\n")).toContain("invoice-cli");
  });

  test("creates client, creates invoice, updates status, and reads summary via CLI", async () => {
    const baseUrl = startTestServer();
    const run = async (argv: string[]) => {
      const out: string[] = [];
      const err: string[] = [];
      const code = await runCli(argv, {
        baseUrl,
        stdout: (s) => out.push(s),
        stderr: (s) => err.push(s),
      });
      return { code, out: out.join("\n"), err: err.join("\n") };
    };

    const cRes = await run([
      "clients",
      "create",
      JSON.stringify({ name: "Grace Hopper", company: "Compiler Co" }),
    ]);
    expect(cRes.code).toBe(0);
    const { client } = JSON.parse(cRes.out) as { client: { id: number } };

    const invRes = await run([
      "create",
      JSON.stringify({
        client_id: client.id,
        items: [{ description: "COBOL Migration", quantity: 10, unit: "hrs", unit_price: 200 }],
      }),
    ]);
    expect(invRes.code).toBe(0);
    const { invoice } = JSON.parse(invRes.out) as { invoice: { id: number; total: number } };
    expect(invoice.total).toBe(2000);

    const statusRes = await run(["status", String(invoice.id), "paid"]);
    expect(statusRes.code).toBe(0);

    const sumRes = await run(["summary"]);
    expect(sumRes.code).toBe(0);
    const summary = JSON.parse(sumRes.out) as { counts: { paid: number } };
    expect(summary.counts.paid).toBe(1);
  });
});
