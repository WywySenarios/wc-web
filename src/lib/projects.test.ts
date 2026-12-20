import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { getAvailableProjects, hasProject, loadProjects } from "@/lib/projects";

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

describe("loadProjects", () => {
  it("reads names and descriptions without roots", async () => {
    const dir = await roster(
      "projects:\n  - name: wc\n    description: Platform.\n    root: /home/eric/src/wc\n",
    );
    await expect(loadProjects(dir)).resolves.toEqual([
      { name: "wc", description: "Platform." },
    ]);
  });

  it("allows a project without a description", async () => {
    const dir = await roster(
      "projects:\n  - name: wc\n    root: /home/eric/src/wc\n",
    );
    await expect(loadProjects(dir)).resolves.toEqual([{ name: "wc" }]);
  });

  it("throws on malformed yaml", async () => {
    const dir = await roster("projects: [");
    await expect(loadProjects(dir)).rejects.toThrow();
  });

  it("throws when the roster is missing", async () => {
    const dir = await mkdtemp(join(tmpdir(), "wc-projects-"));
    dirs.push(dir);
    await expect(loadProjects(dir)).rejects.toThrow();
  });
});

describe("getAvailableProjects", () => {
  it("caches the project roster across reads", async () => {
    const dir = process.env.WC_PROJECTS_DIR;
    if (!dir) throw new Error("WC_PROJECTS_DIR is not set");
    await mkdir(dir, { recursive: true });
    const path = join(dir, "projects.yaml");
    await writeFile(path, "projects:\n  - name: wc\n    root: /x\n", "utf8");

    try {
      const first = await getAvailableProjects();
      const second = await getAvailableProjects();

      expect(first.value).toEqual([{ name: "wc" }]);
      expect(second.value).toBe(first.value);
      expect(second.stale).toBe(false);
    } finally {
      await rm(path, { force: true });
    }
  });
});

describe("hasProject", () => {
  it("matches by name", () => {
    const projects = [{ name: "wc" }];
    expect(hasProject(projects, "wc")).toBe(true);
    expect(hasProject(projects, "missing")).toBe(false);
  });
});
