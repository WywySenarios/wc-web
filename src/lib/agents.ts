import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { WC_AGENTS_DIR } from "astro:env/server";
import { parse } from "yaml";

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
 * Read the schema-validated agent roster without type checking.
 * Note: we assume schema tests in the meta repo enforce schemas.
 */
export async function listAgents(dir = WC_AGENTS_DIR): Promise<AgentInfo[]> {
  const text = await readFile(join(dir, "agents.yaml"), "utf8");
  const roster = parse(text) as Roster;
  return roster.agents.map(({ name, description, subagent, primary }) => ({
    name,
    description,
    subagent,
    primary,
  }));
}

export function hasAgent(agents: AgentInfo[], name: string): boolean {
  return agents.some((agent) => agent.name === name);
}
