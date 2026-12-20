import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { WC_AGENTS_DIR } from "astro:env/server";
import { parse } from "yaml";

import { type CacheRead, TtlCache } from "@/lib/cache";

export interface AgentInfo {
  name: string;
  description: string;
  subagent: boolean;
  primary: boolean;
}

interface RosterEntry {
  name: string;
  description: string;
  subagent: boolean;
  primary: boolean;
}

interface Roster {
  agents: RosterEntry[];
}

/**
 * Read the schema-validated agent roster without type checking, uncached.
 * Note: we assume schema tests in the meta repo enforce schemas.
 */
export async function loadAgents(dir = WC_AGENTS_DIR): Promise<AgentInfo[]> {
  const text = await readFile(join(dir, "agents.yaml"), "utf8");
  const roster = parse(text) as Roster;
  return roster.agents.map(({ name, description, subagent, primary }) => ({
    name,
    description,
    subagent,
    primary,
  }));
}

const agentsCache = new TtlCache<AgentInfo[]>(() => loadAgents(), {
  label: "agents",
});

/**
 * Return the cached agent roster; stale entries are served immediately and
 * the caller decides when to revalidate.
 */
export function getAvailableAgents(): Promise<CacheRead<AgentInfo[]>> {
  return agentsCache.read();
}

/** Recompute the cached agent roster in the background (single-flight). */
export function refreshAgents(): Promise<void> {
  return agentsCache.revalidate();
}

/** Cached agent roster for validation callers that do not distinguish stale. */
export async function listAgents(): Promise<AgentInfo[]> {
  return (await getAvailableAgents()).value;
}

export function hasAgent(agents: AgentInfo[], name: string): boolean {
  return agents.some((agent) => agent.name === name);
}
