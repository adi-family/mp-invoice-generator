import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Send,
  Square,
  X,
} from "lucide-react";
import { invoiceApi } from "@/lib/api";
import type { SupportingPartsStatus } from "@/lib/types";

interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "error";
  text: string;
  pending?: boolean;
}

interface AssistantPanelProps {
  status: SupportingPartsStatus | null;
  activeInvoice?: { id: number | null; invoice_number: string; client_company: string; client_name: string } | null;
  onStatusChange: () => void;
  onDataMutated: () => void;
  onClose: () => void;
}

export function AssistantPanel({
  status,
  activeInvoice,
  onStatusChange,
  onDataMutated,
  onClose,
}: AssistantPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [activeRun, setActiveRun] = useState<{ runId: string; agent: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [selectedBackend, setSelectedBackend] = useState("");
  const [attaching, setAttaching] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const backends = status?.availableBackends ?? [];

  useEffect(() => {
    if (!selectedBackend && backends.length > 0) {
      setSelectedBackend(backends[0]!.id);
    }
  }, [backends, selectedBackend]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, activeRun]);

  // Poll active run until completion, updating the assistant reply live.
  useEffect(() => {
    if (!activeRun) return;
    let cancelled = false;

    const poll = async () => {
      try {
        const snap = await invoiceApi.peekAssistantRun(activeRun.runId, activeRun.agent);
        if (cancelled) return;

        const assistantTurns = snap.turns.filter((t) => t.role === "assistant" && t.text.trim());
        const latestText =
          assistantTurns.length > 0
            ? assistantTurns[assistantTurns.length - 1]!.text.trim()
            : snap.output.trim();

        setMessages((prev) => {
          const withoutPending = prev.filter((m) => m.id !== `run-${activeRun.runId}`);
          return [
            ...withoutPending,
            {
              id: `run-${activeRun.runId}`,
              role: "assistant",
              text: latestText || (snap.running ? "Working…" : "Done."),
              pending: snap.running,
            },
          ];
        });

        if (!snap.running) {
          setActiveRun(null);
          onDataMutated();
        }
      } catch (err) {
        if (cancelled) return;
        setActiveRun(null);
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== `run-${activeRun.runId}`),
          {
            id: `err-${Date.now()}`,
            role: "error",
            text: err instanceof Error ? err.message : "Failed to poll assistant run",
          },
        ]);
      }
    };

    poll();
    const timer = setInterval(poll, 1200);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeRun, onDataMutated]);

  const handleAttachBackend = async () => {
    if (!selectedBackend) return;
    setAttaching(true);
    setAttachError(null);
    try {
      await invoiceApi.attachAssistantBackend(selectedBackend);
      onStatusChange();
    } catch (err) {
      setAttachError(err instanceof Error ? err.message : "Failed to attach LLM backend");
    } finally {
      setAttaching(false);
    }
  };

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || sending || activeRun) return;
    setInput("");
    setSending(true);
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", text }]);

    try {
      const res = await invoiceApi.runAssistant(text, activeInvoice?.id ?? null);
      setMessages((prev) => [
        ...prev,
        { id: `run-${res.runId}`, role: "assistant", text: "Thinking…", pending: true },
      ]);
      setActiveRun({ runId: res.runId, agent: res.agent });
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "error",
          text: err instanceof Error ? err.message : "Failed to run invoice-assistant",
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleStop = async () => {
    if (!activeRun) return;
    try {
      await invoiceApi.stopAssistant(activeRun.agent);
    } finally {
      setActiveRun(null);
    }
  };

  const quickPrompts = [
    ...(activeInvoice?.id
      ? [
          `Review invoice ${activeInvoice.invoice_number} and check for missing details`,
          `Duplicate invoice ${activeInvoice.invoice_number} for next month`,
        ]
      : []),
    "Summarize my unpaid and overdue invoices",
    "Draft a new invoice for 10 hrs of consulting at $150/hr",
    "List my clients and saved payment methods",
  ];

  const ready = Boolean(status?.ready);

  return (
    <aside className="no-print w-full sm:w-96 shrink-0 border-l border-border bg-card flex flex-col min-h-0">
      {/* Header */}
      <div className="h-11 shrink-0 px-3.5 border-b border-border flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Bot className="h-4 w-4 text-primary shrink-0" />
          <span className="text-xs font-semibold truncate">Invoice Assistant</span>
          {ready ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-500">
              <CheckCircle2 className="h-2.5 w-2.5" /> Ready
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-500">
              Setup
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setActiveRun(null);
                setMessages([]);
              }}
              title="Clear conversation"
              className="p-1 rounded text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Close assistant"
            className="p-1 rounded text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {/* One-click LLM backend attachment when agent isn't runnable yet */}
        {!ready && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-2.5 text-xs">
            <div className="font-semibold text-foreground">Attach an LLM backend to enable</div>
            <p className="text-muted-foreground leading-relaxed">
              <code>invoice-assistant</code> is installed with <code>invoice-cli</code>, and just
              needs an LLM backend attached to answer prompts.
            </p>
            {backends.length > 0 ? (
              <div className="space-y-2">
                <select
                  className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
                  value={selectedBackend}
                  onChange={(e) => setSelectedBackend(e.target.value)}
                >
                  {backends.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.id} {b.model ? `(${b.model})` : ""}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={attaching || !selectedBackend}
                  onClick={handleAttachBackend}
                  className="w-full rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {attaching ? "Attaching…" : "Attach & Enable Assistant"}
                </button>
              </div>
            ) : (
              <pre className="overflow-x-auto rounded bg-background p-2 font-mono text-[10.5px] text-muted-foreground">
                adi-mono agents save invoice-assistant --llm &lt;backend-id&gt;
              </pre>
            )}
            {attachError && (
              <div className="text-destructive flex items-center gap-1">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {attachError}
              </div>
            )}
          </div>
        )}

        {/* Quick prompts when empty */}
        {messages.length === 0 && (
          <div className="space-y-2 pt-1">
            <div className="text-[11px] font-medium text-muted-foreground">Try asking:</div>
            <div className="space-y-1.5">
              {quickPrompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={!ready || sending || Boolean(activeRun)}
                  onClick={() => handleSend(q)}
                  className="w-full text-left rounded-lg border border-border bg-background/70 px-3 py-2 text-xs text-foreground hover:border-primary/50 hover:bg-accent/50 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Transcript */}
        {messages.map((m) => (
          <div
            key={m.id}
            className={
              m.role === "user"
                ? "ml-6 rounded-lg bg-primary text-primary-foreground px-3 py-2 text-xs whitespace-pre-wrap"
                : m.role === "error"
                  ? "rounded-lg border border-destructive/40 bg-destructive/10 text-destructive px-3 py-2 text-xs flex items-start gap-2"
                  : "mr-4 rounded-lg border border-border bg-secondary/60 text-foreground px-3 py-2 text-xs whitespace-pre-wrap leading-relaxed"
            }
          >
            {m.role === "error" && <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />}
            <div className="min-w-0 flex-1">
              {m.text}
              {m.pending && (
                <span className="inline-flex items-center gap-1 ml-2 text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" />
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-border p-3 space-y-2 bg-secondary/30">
        {activeInvoice?.id && (
          <div className="text-[10.5px] text-muted-foreground truncate">
            Context: <strong className="text-foreground">{activeInvoice.invoice_number}</strong>
            {activeInvoice.client_company || activeInvoice.client_name
              ? ` · ${activeInvoice.client_company || activeInvoice.client_name}`
              : ""}
          </div>
        )}
        <div className="flex gap-1.5 items-end">
          <textarea
            rows={2}
            disabled={!ready || sending}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={
              ready
                ? "Ask to draft an invoice, update status, or check totals…"
                : "Attach an LLM backend above to start…"
            }
            className="flex-1 resize-none rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"
          />
          {activeRun ? (
            <button
              type="button"
              onClick={handleStop}
              title="Stop run"
              className="h-9 px-2.5 rounded-md bg-destructive text-white hover:opacity-90 cursor-pointer flex items-center justify-center"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              disabled={!ready || sending || !input.trim()}
              onClick={() => handleSend()}
              title="Send prompt"
              className="h-9 px-2.5 rounded-md bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-40 cursor-pointer flex items-center justify-center"
            >
              {sending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
