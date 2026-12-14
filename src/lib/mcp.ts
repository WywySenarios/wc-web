import { query } from "@/lib/db";
import { configuredServerNames } from "@/lib/mcp-config";
import { isValidRunId } from "@/lib/session";

export type MCPState = "connected" | "failed";

export interface MCPStatus {
  sessionId: string;
  server: string;
  url: string;
  transport: string;
  status: MCPState;
  toolCount: number;
  tools: string[];
  error: string;
  durationMs: number;
  updatedAt: string;
}

interface MCPRow {
  session_id: string;
  server: string;
  url: string;
  transport: string;
  status: MCPState;
  tool_count: number;
  tools: string[] | null;
  error: string;
  duration_ms: number | string;
  updated_at: Date | string;
}

const MAX_SERVERS = 200;

function iso(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function toStatus(row: MCPRow): MCPStatus {
  return {
    sessionId: row.session_id,
    server: row.server,
    url: row.url,
    transport: row.transport,
    status: row.status,
    toolCount: row.tool_count,
    tools: row.tools ?? [],
    error: row.error,
    durationMs: Number(row.duration_ms),
    updatedAt: iso(row.updated_at),
  };
}

/** Latest discovery outcome per configured server across all sessions. */
export async function listMCPStatuses(limit = 100): Promise<MCPStatus[]> {
  const configured = await configuredServerNames();
  if (configured.length === 0) return [];
  const bounded = Math.min(Math.max(Math.trunc(limit), 1), MAX_SERVERS);
  const result = await query<MCPRow>(
    `SELECT DISTINCT ON (server)
            session_id, server, url, transport, status, tool_count, tools,
            error, duration_ms, updated_at
       FROM session_mcp
      WHERE server = ANY($2::text[])
      ORDER BY server, updated_at DESC
      LIMIT $1`,
    [bounded, configured],
  );
  return result.rows.map(toStatus);
}

/** Discovery outcomes for one session, limited to configured servers. */
export async function readSessionMCP(id: string): Promise<MCPStatus[]> {
  if (!isValidRunId(id)) throw new Error(`invalid run id: ${id}`);
  const configured = await configuredServerNames();
  if (configured.length === 0) return [];
  const result = await query<MCPRow>(
    `SELECT session_id, server, url, transport, status, tool_count, tools,
            error, duration_ms, updated_at
       FROM session_mcp
      WHERE session_id = $1 AND server = ANY($2::text[])
      ORDER BY server`,
    [id, configured],
  );
  return result.rows.map(toStatus);
}
