import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { getAvailableAgents, hasAgent, loadAgents } from "@/lib/agents";

const dirs: string[] = [];

async function roster(text: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "wc-agents-"));
  dirs.push(dir);
  await writeFile(join(dir, "agents.yaml"), text, "utf8");
  return dir;
}

afterEach(async () => {
  await Promise.all(
    dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("loadAgents", () => {
  it("reads the roster", async () => {
    const dir = await roster(
      "agents:\n  - name: ex-agent-1\n    description: Writes code.\n    subagent: false\n    primary: true\n  - name: ex-agent-2\n    description: Tests.\n    subagent: true\n    primary: false\n",
    );
    await expect(loadAgents(dir)).resolves.toEqual([
      {
        name: "ex-agent-1",
        description: "Writes code.",
        subagent: false,
        primary: true,
      },
      {
        name: "ex-agent-2",
        description: "Tests.",
        subagent: true,
        primary: false,
      },
    ]);
  });

  it("throws on malformed yaml", async () => {
    const dir = await roster("agents: [");
    await expect(loadAgents(dir)).rejects.toThrow();
  });

  it("throws when the roster is missing", async () => {
    const dir = await mkdtemp(join(tmpdir(), "wc-agents-"));
    dirs.push(dir);
    await expect(loadAgents(dir)).rejects.toThrow();
  });
});

describe("getAvailableAgents", () => {
  it("caches the agent roster across reads", async () => {
    const dir = process.env.WC_AGENTS_DIR;
    if (!dir) throw new Error("WC_AGENTS_DIR is not set");
    await mkdir(dir, { recursive: true });
    const path = join(dir, "agents.yaml");
    await writeFile(
      path,
      "agents:\n  - name: scribe\n    description: Writes.\n    subagent: false\n    primary: true\n",
      "utf8",
    );

    try {
      const first = await getAvailableAgents();
      const second = await getAvailableAgents();

      expect(first.value).toEqual([
        {
          name: "scribe",
          description: "Writes.",
          subagent: false,
          primary: true,
        },
      ]);
      expect(second.value).toBe(first.value);
      expect(second.stale).toBe(false);
    } finally {
      await rm(path, { force: true });
    }
  });
});

describe("hasAgent", () => {
  it("matches by name", () => {
    const agents = [
      { name: "ex-agent-1", description: "", subagent: false, primary: true },
    ];
    expect(hasAgent(agents, "ex-agent-1")).toBe(true);
    expect(hasAgent(agents, "ex-agent-2")).toBe(false);
  });
});
