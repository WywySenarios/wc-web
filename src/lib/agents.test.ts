import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { hasAgent, listAgents } from "@/lib/agents";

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

describe("listAgents", () => {
  it("reads the roster", async () => {
    const dir = await roster(
      "agents:\n  - name: ex-agent-1\n    description: Writes code.\n    subagent: false\n    primary: true\n  - name: ex-agent-2\n    description: Tests.\n    subagent: true\n    primary: false\n",
    );
    await expect(listAgents(dir)).resolves.toEqual([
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
    await expect(listAgents(dir)).rejects.toThrow();
  });

  it("throws when the roster is missing", async () => {
    const dir = await mkdtemp(join(tmpdir(), "wc-agents-"));
    dirs.push(dir);
    await expect(listAgents(dir)).rejects.toThrow();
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
