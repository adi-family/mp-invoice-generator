// Checks whether the ADI control panel has this dashboard's supporting parts installed:
// the `invoice-cli` CLI tool and the `invoice-assistant` agent (plus whether the agent is wired
// to the tool and has an LLM backend configured so it is runnable).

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

export interface SupportingPartsStatus {
  checkedAt: number;
  reachable: boolean;
  error?: string;
  installed: boolean;
  ready: boolean;
  tool: SupportingToolStatus;
  agent: SupportingAgentStatus;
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

async function fetchJson<T>(url: string, fetchImpl: typeof fetch): Promise<T> {
  const init: RequestInit & { tls?: { rejectUnauthorized: boolean } } = {
    signal: AbortSignal.timeout(4000),
    headers: { accept: "application/json" },
  };
  if (isLocalAdiUrl(url)) {
    init.tls = { rejectUnauthorized: false };
  }
  const res = await fetchImpl(url, init);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${url}`);
  }
  return (await res.json()) as T;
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
  const appUrl = (opts.appUrl ?? process.env.ADI_PANEL_URL ?? DEFAULT_APP_URL).replace(/\/+$/, "");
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
    const [toolsRes, agentsRes] = await Promise.all([
      fetchJson<{ tools?: AdiToolRow[] } | AdiToolRow[]>(`${appUrl}/api/tools`, fetchImpl),
      fetchJson<{ agents?: AdiAgentRow[] } | AdiAgentRow[]>(`${appUrl}/api/agents`, fetchImpl),
    ]);

    const tools = Array.isArray(toolsRes) ? toolsRes : (toolsRes.tools ?? []);
    const agents = Array.isArray(agentsRes) ? agentsRes : (agentsRes.agents ?? []);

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
        binTools.some(
          (bt) => bt === toolName || (toolRow?.id ? bt === toolRow.id : false),
        ),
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
    };
  }
}
