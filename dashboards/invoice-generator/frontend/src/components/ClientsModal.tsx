import { useState } from "react";
import { Plus, Trash2, Users, X } from "lucide-react";
import type { ClientRow } from "@/lib/types";
import { formatMoney } from "@/lib/utils";

interface ClientsModalProps {
  clients: ClientRow[];
  onCreate: (input: Partial<ClientRow> & { name: string }) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onClose: () => void;
}

const inputCls =
  "w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring";

export function ClientsModal({ clients, onCreate, onDelete, onClose }: ClientsModalProps) {
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [taxId, setTaxId] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onCreate({ name: name.trim(), company, email, address, tax_id: taxId, currency });
      setName("");
      setCompany("");
      setEmail("");
      setAddress("");
      setTaxId("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs no-print">
      <div className="w-full max-w-2xl rounded-xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold">Clients ({clients.length})</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          <form onSubmit={handleSubmit} className="rounded-lg border border-border bg-secondary/40 p-3.5 space-y-2.5">
            <div className="text-xs font-semibold text-foreground">Add New Client</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                required
                className={inputCls}
                placeholder="Contact name *"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <input
                className={inputCls}
                placeholder="Company"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
              />
              <input
                type="email"
                className={inputCls}
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <input
                className={`${inputCls} sm:col-span-2`}
                placeholder="Billing address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
              <div className="flex gap-2">
                <input
                  className={inputCls}
                  placeholder="Tax ID"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                />
                <input
                  className="w-20 rounded-md border border-input bg-background px-2 py-1.5 text-sm uppercase"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy || !name.trim()}
                className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add Client
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {clients.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">
                No clients saved yet. Add one above to reuse their billing info across invoices.
              </p>
            ) : (
              clients.map((c) => (
                <div
                  key={c.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-border bg-background/60 p-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-foreground truncate">
                      {c.company || c.name}
                      {c.company && (
                        <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                          · {c.name}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">
                      {[c.email, c.tax_id].filter(Boolean).join(" · ") || "No email"}
                    </div>
                    {c.address && (
                      <div className="text-xs text-muted-foreground/80 mt-0.5 whitespace-pre-line">
                        {c.address}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right text-xs">
                      <div className="font-semibold tabular-nums">
                        {formatMoney(c.total_billed ?? 0, c.currency || "USD")}
                      </div>
                      <div className="text-muted-foreground">
                        {c.invoice_count ?? 0} invoice{(c.invoice_count ?? 0) === 1 ? "" : "s"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDelete(c.id)}
                      title="Delete client"
                      className="p-1.5 rounded text-muted-foreground hover:text-destructive cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
