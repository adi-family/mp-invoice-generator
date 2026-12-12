// Dashboard backend — Hono on Bun.
// Strips the `/api` mount prefix the front door forwards requests with.

import app from "./app";
import { getStore } from "./lib/db";

const PORT = Number(process.env.PORT ?? process.env.PORT_HTTP ?? 8094);
const API_PREFIX = "/api";

function withoutApiPrefix(pathname: string): string {
  if (pathname === API_PREFIX) return "/";
  if (pathname.startsWith(`${API_PREFIX}/`)) return pathname.slice(API_PREFIX.length);
  return pathname;
}

// Initialize SQLite database on boot.
getStore();

Bun.serve({
  port: PORT,
  hostname: "127.0.0.1",
  fetch(req) {
    const url = new URL(req.url);
    const rewritten = new URL(req.url);
    rewritten.pathname = withoutApiPrefix(url.pathname);
    return app.fetch(new Request(rewritten.toString(), req));
  },
});

console.log(`invoice-generator backend on http://127.0.0.1:${PORT}`);
