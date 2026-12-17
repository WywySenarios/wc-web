import type { AgentInfo } from "@/lib/agents";

/** Agents selectable in the manual web UI. */
export function primaryAgents(agents: AgentInfo[]): AgentInfo[] {
  return agents.filter((agent) => agent.primary);
}
