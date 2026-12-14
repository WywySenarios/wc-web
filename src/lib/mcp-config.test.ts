import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { configuredServerNames } from "@/lib/mcp-config";

const previous = process.env.WC_MCP_CONFIG;

afterEach(() => {
  if (previous === undefined) delete process.env.WC_MCP_CONFIG;
  else process.env.WC_MCP_CONFIG = previous;
});

describe("configuredServerNames", () => {
  it("reads the configured names", async () => {
    const dir = await mkdtemp(join(tmpdir(), "wc-mcp-"));
    const path = join(dir, "servers.yaml");
    await writeFile(path, "servers:\n  - name: argocd\n  - name: jenkins\n");
    process.env.WC_MCP_CONFIG = path;

    await expect(configuredServerNames()).resolves.toEqual([
      "argocd",
      "jenkins",
    ]);
  });

  it("rejects a malformed config", async () => {
    const dir = await mkdtemp(join(tmpdir(), "wc-mcp-"));
    const path = join(dir, "servers.yaml");
    await writeFile(path, "servers: not-a-list\n");
    process.env.WC_MCP_CONFIG = path;

    await expect(configuredServerNames()).rejects.toThrow("invalid MCP config");
  });
});
