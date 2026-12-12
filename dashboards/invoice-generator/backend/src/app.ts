// Typed Hono application root. Exported as `AppType` for `frontend/src/lib/api.ts`'s `hc<AppType>("/api")`.

import { Hono } from "hono";
import { invoiceRoutes } from "./routes/invoices";

const app = new Hono().route("/", invoiceRoutes);

export type AppType = typeof app;
export default app;
