import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { hasProject, listProjects } from "@/lib/projects";

const dirs: string[] = [];

async function roster(text: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "wc-projects-"));
  dirs.push(dir);
  await writeFile(join(dir, "projects.yaml"), text, "utf8");
  return dir;
}

afterEach(async () => {
  await Promise.all(
    dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("listProjects", () => {
  it("reads names and descriptions without roots", async () => {
    const dir = await roster(
      "projects:\n  - name: wc\n    description: Platform.\n    root: /home/eric/src/wc\n",
    );
    await expect(listProjects(dir)).resolves.toEqual([
      { name: "wc", description: "Platform." },
    ]);
  });

  it("allows a project without a description", async () => {
    const dir = await roster(
      "projects:\n  - name: wc\n    root: /home/eric/src/wc\n",
    );
    await expect(listProjects(dir)).resolves.toEqual([{ name: "wc" }]);
  });

  it("throws on malformed yaml", async () => {
    const dir = await roster("projects: [");
    await expect(listProjects(dir)).rejects.toThrow();
  });

  it("throws when the roster is missing", async () => {
    const dir = await mkdtemp(join(tmpdir(), "wc-projects-"));
    dirs.push(dir);
    await expect(listProjects(dir)).rejects.toThrow();
  });
});

describe("hasProject", () => {
  it("matches by name", () => {
    const projects = [{ name: "wc" }];
    expect(hasProject(projects, "wc")).toBe(true);
    expect(hasProject(projects, "missing")).toBe(false);
  });
});
