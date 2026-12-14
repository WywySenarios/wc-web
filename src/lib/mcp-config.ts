import { readFile } from "node:fs/promises";

import { parse } from "yaml";

const DEFAULT_CONFIG = "/home/wc/.config/wc/mcp/servers.yaml";

/**
 * Names of the MCP servers the harness is configured to contact.
 * The config is the same ConfigMap the harness mounts; the web only reads it.
 */
export async function configuredServerNames(): Promise<string[]> {
  const path = process.env.WC_MCP_CONFIG ?? DEFAULT_CONFIG;
  const raw = await readFile(path, "utf8");
  const parsed: unknown = parse(raw);
  if (
    !parsed ||
    typeof parsed !== "object" ||
    !Array.isArray((parsed as { servers?: unknown }).servers)
  ) {
    throw new Error(`invalid MCP config: ${path}`);
  }

  const names: string[] = [];
  for (const entry of (parsed as { servers: unknown[] }).servers) {
    const name =
      entry && typeof entry === "object"
        ? (entry as { name?: unknown }).name
        : undefined;
    if (typeof name !== "string" || name === "") {
      throw new Error(`invalid MCP server name in ${path}`);
    }
    names.push(name);
  }
  return names;
}
