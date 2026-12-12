// ADI control-panel bridge for the `invoice-assistant` helper agent and `invoice-cli` tool.
// Handles status checks, LLM backend discovery/attachment, starting runs, polling transcripts,
// and stopping active runs via `https://app.adi/api/*`.

export interface SupportingToolStatus {
  name: string;
  installed: boolean;
  id: string | null;
  project: string | null;
  runtime: string | null;
}

export interface SupportingAgentStatus {
  name: string;
  installed: boolean;
  id: string | null;
  project: string | null;
  runnable: boolean;
  running: boolean;
  hasTool: boolean;
  backendsCount: number;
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
  tool: SupportingToolStatus;
  agent: SupportingAgentStatus;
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

interface AdiToolRow {
  id: string;
  name?: string | null;
  bin_name?: string | null;
  runtime?: string | null;
  project?: string | null;
  archived_at?: number | null;
}

interface AdiAgentRow {
  name: string;
  project?: string | null;
  bin_tools?: string[];
  backends?: unknown[];
  runnable?: boolean;
  running?: boolean;
}

interface AdiLlmBackendRow {
  id: string;
  label?: string;
  model?: string;
  runtime?: string;
}

const DEFAULT_APP_URL = "https://app.adi";
const DEFAULT_TOOL_NAME = "invoice-cli";
const DEFAULT_AGENT_NAME = "invoice-assistant";

export function isLocalAdiUrl(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return host === "adi" || host.endsWith(".adi");
  } catch {
    return false;
  }
}

function getAppUrl(override?: string): string {
  return (override ?? process.env.ADI_PANEL_URL ?? process.env.ADI_APP_URL ?? DEFAULT_APP_URL).replace(
    /\/+$/,
    "",
  );
}

async function fetchJson<T>(
  url: string,
  fetchImpl: typeof fetch,
  init: RequestInit = {},
): Promise<T> {
  const reqInit: RequestInit & { tls?: { rejectUnauthorized: boolean } } = {
    signal: AbortSignal.timeout(8000),
    ...init,
    headers: {
      accept: "application/json",
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
  };
  if (isLocalAdiUrl(url)) {
    reqInit.tls = { rejectUnauthorized: false };
  }
  const res = await fetchImpl(url, reqInit);
  const text = await res.text();
  let parsed: unknown = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { raw: text };
  }
  if (!res.ok) {
    const errMsg =
      typeof parsed === "object" && parsed !== null && "error" in parsed
        ? String((parsed as { error: unknown }).error)
        : `HTTP ${res.status} from ${url}`;
    throw new Error(errMsg);
  }
  return parsed as T;
}

function pickTool(tools: AdiToolRow[], toolName: string): AdiToolRow | null {
  const active = tools.filter((t) => t.archived_at == null);
  const matches = active.filter(
    (t) =>
      t.id === toolName ||
      t.bin_name === toolName ||
      t.name === toolName ||
      t.id.startsWith(`${toolName}-`),
  );
  if (matches.length === 0) return null;
  return matches.find((t) => t.id === toolName) ?? matches[0] ?? null;
}

function pickAgent(agents: AdiAgentRow[], agentName: string): AdiAgentRow | null {
  const matches = agents.filter(
    (a) => a.name === agentName || a.name.startsWith(`${agentName}-`),
  );
  if (matches.length === 0) return null;
  return matches.find((a) => a.name === agentName) ?? matches[0] ?? null;
}

export async function checkSupportingParts(
  opts: {
    appUrl?: string;
    toolName?: string;
    agentName?: string;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<SupportingPartsStatus> {
  const appUrl = getAppUrl(opts.appUrl);
  const toolName = opts.toolName ?? DEFAULT_TOOL_NAME;
  const agentName = opts.agentName ?? DEFAULT_AGENT_NAME;
  const fetchImpl = opts.fetchImpl ?? fetch;

  const emptyTool: SupportingToolStatus = {
    name: toolName,
    installed: false,
    id: null,
    project: null,
    runtime: null,
  };
  const emptyAgent: SupportingAgentStatus = {
    name: agentName,
    installed: false,
    id: null,
    project: null,
    runnable: false,
    running: false,
    hasTool: false,
    backendsCount: 0,
  };

  try {
    const [toolsRes, agentsRes, backendsRes] = await Promise.all([
      fetchJson<{ tools?: AdiToolRow[] } | AdiToolRow[]>(`${appUrl}/api/tools`, fetchImpl),
      fetchJson<{ agents?: AdiAgentRow[] } | AdiAgentRow[]>(`${appUrl}/api/agents`, fetchImpl),
      fetchJson<{ backends?: AdiLlmBackendRow[] }>(`${appUrl}/api/llm/backends`, fetchImpl).catch(
        () => ({ backends: [] }),
      ),
    ]);

    const tools = Array.isArray(toolsRes) ? toolsRes : (toolsRes.tools ?? []);
    const agents = Array.isArray(agentsRes) ? agentsRes : (agentsRes.agents ?? []);
    const availableBackends: LlmBackendOption[] = (backendsRes.backends ?? []).map((b) => ({
      id: b.id,
      label: b.label || b.id,
      model: b.model || "",
      runtime: b.runtime || "",
    }));

    const toolRow = pickTool(tools, toolName);
    const agentRow = pickAgent(agents, agentName);

    const tool: SupportingToolStatus = toolRow
      ? {
          name: toolName,
          installed: true,
          id: toolRow.id,
          project: toolRow.project ?? null,
          runtime: toolRow.runtime ?? null,
        }
      : emptyTool;

    const binTools = agentRow?.bin_tools ?? [];
    const hasTool = Boolean(
      agentRow &&
        binTools.some((bt) => bt === toolName || (toolRow?.id ? bt === toolRow.id : false)),
    );
    const backendsCount = Array.isArray(agentRow?.backends) ? agentRow.backends.length : 0;

    const agent: SupportingAgentStatus = agentRow
      ? {
          name: agentName,
          installed: true,
          id: agentRow.name,
          project: agentRow.project ?? null,
          runnable: Boolean(agentRow.runnable ?? backendsCount > 0),
          running: Boolean(agentRow.running),
          hasTool,
          backendsCount,
        }
      : emptyAgent;

    const installed = tool.installed && agent.installed;
    const ready = installed && agent.hasTool && agent.runnable;

    return {
      checkedAt: Date.now(),
      reachable: true,
      installed,
      ready,
      tool,
      agent,
      availableBackends,
    };
  } catch (err) {
    return {
      checkedAt: Date.now(),
      reachable: false,
      error: err instanceof Error ? err.message : String(err),
      installed: false,
      ready: false,
      tool: emptyTool,
      agent: emptyAgent,
      availableBackends: [],
    };
  }
}

export async function attachAgentBackend(
  backendId: string,
  opts: { appUrl?: string; fetchImpl?: typeof fetch } = {},
): Promise<{ ok: boolean; status?: SupportingPartsStatus; error?: string }> {
  const cleanId = backendId.trim();
  if (!cleanId) return { ok: false, error: "Backend id is required" };

  const status = await checkSupportingParts(opts);
  const agentId = status.agent.id ?? DEFAULT_AGENT_NAME;

  const proc = Bun.spawnSync(["adi-mono", "agents", "save", agentId, "--llm", cleanId], {
    stdout: "pipe",
    stderr: "pipe",
  });
  if (proc.exitCode !== 0) {
    const stderr = new TextDecoder().decode(proc.stderr).trim();
    const stdout = new TextDecoder().decode(proc.stdout).trim();
    return {
      ok: false,
      error: stderr || stdout || `adi-mono exited with code ${proc.exitCode}`,
    };
  }

  const refreshed = await checkSupportingParts(opts);
  return { ok: true, status: refreshed };
}

export async function runAssistantPrompt(
  message: string,
  opts: { appUrl?: string; fetchImpl?: typeof fetch } = {},
): Promise<{ ok: boolean; runId?: string; agent?: string; error?: string }> {
  const appUrl = getAppUrl(opts.appUrl);
  const fetchImpl = opts.fetchImpl ?? fetch;
  const status = await checkSupportingParts({ appUrl, fetchImpl });

  if (!status.reachable) {
    return { ok: false, error: status.error ?? "ADI control panel is unreachable" };
  }
  if (!status.agent.installed || !status.agent.id) {
    return { ok: false, error: "invoice-assistant agent is not installed" };
  }
  if (!status.agent.runnable) {
    return {
      ok: false,
      error: "Attach an LLM backend to invoice-assistant before running prompts.",
    };
  }

  try {
    const res = await fetchJson<{ run_id?: string; id?: string; error?: string }>(
      `${appUrl}/api/agents/run`,
      fetchImpl,
      {
        method: "POST",
        body: JSON.stringify({
          name: status.agent.id,
          message,
          launched_by: "human",
        }),
      },
    );
    const runId = res.run_id ?? res.id;
    if (!runId) {
      return { ok: false, error: res.error ?? "Agent run did not return a run_id" };
    }
    return { ok: true, runId, agent: status.agent.id };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function peekAssistantRun(
  runId: string,
  opts: { appUrl?: string; agentName?: string; fetchImpl?: typeof fetch } = {},
): Promise<AssistantRunSnapshot> {
  const appUrl = getAppUrl(opts.appUrl);
  const fetchImpl = opts.fetchImpl ?? fetch;
  const agent = opts.agentName ?? DEFAULT_AGENT_NAME;

  const data = await fetchJson<{
    name?: string;
    running?: boolean;
    state?: string | null;
    output?: string;
    turns?: Array<{ role?: string; text?: string; seq?: number; at?: number; pending?: boolean }>;
  }>(`${appUrl}/api/agents/run/peek`, fetchImpl, {
    method: "POST",
    body: JSON.stringify({ name: agent, run_id: runId }),
  });

  return {
    runId,
    agent: data.name ?? agent,
    running: Boolean(data.running),
    state: data.state ?? null,
    output: data.output ?? "",
    turns: Array.isArray(data.turns)
      ? data.turns.map((t, idx) => ({
          role: t.role ?? "assistant",
          text: t.text ?? "",
          seq: t.seq ?? idx,
          at: t.at ?? 0,
          pending: Boolean(t.pending),
        }))
      : [],
  };
}

export async function stopAssistantRun(
  opts: { appUrl?: string; agentName?: string; fetchImpl?: typeof fetch } = {},
): Promise<{ ok: boolean }> {
  const appUrl = getAppUrl(opts.appUrl);
  const fetchImpl = opts.fetchImpl ?? fetch;
  const agent = opts.agentName ?? DEFAULT_AGENT_NAME;
  await fetchJson(`${appUrl}/api/agents/stop`, fetchImpl, {
    method: "POST",
    body: JSON.stringify({ name: agent }),
  });
  return { ok: true };
}
