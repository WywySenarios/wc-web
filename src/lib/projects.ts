import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { WC_PROJECTS_DIR } from "astro:env/server";
import { parse } from "yaml";

export interface ProjectInfo {
  name: string;
  description?: string;
}

interface RosterEntry {
  name: string;
  description?: string;
  root: string;
}

interface Roster {
  projects: RosterEntry[];
}

/**
 * Read the schema-validated project roster without type checking.
 * Note: we assume schema tests in the meta repo enforce schemas.
 */
export async function listProjects(
  dir = WC_PROJECTS_DIR,
): Promise<ProjectInfo[]> {
  const text = await readFile(join(dir, "projects.yaml"), "utf8");
  const roster = parse(text) as Roster;
  return roster.projects.map(({ name, description }) =>
    description === undefined ? { name } : { name, description },
  );
}

export function hasProject(projects: ProjectInfo[], name: string): boolean {
  return projects.some((project) => project.name === name);
}
