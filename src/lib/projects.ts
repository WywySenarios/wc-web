import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { WC_PROJECTS_DIR } from "astro:env/server";
import { parse } from "yaml";

import { type CacheRead, TtlCache } from "@/lib/cache";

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
 * Read the schema-validated project roster without type checking, uncached.
 * Note: we assume schema tests in the meta repo enforce schemas.
 */
export async function loadProjects(
  dir = WC_PROJECTS_DIR,
): Promise<ProjectInfo[]> {
  const text = await readFile(join(dir, "projects.yaml"), "utf8");
  const roster = parse(text) as Roster;
  return roster.projects.map(({ name, description }) =>
    description === undefined ? { name } : { name, description },
  );
}

const projectsCache = new TtlCache<ProjectInfo[]>(() => loadProjects(), {
  label: "projects",
});

/**
 * Return the cached project roster; stale entries are served immediately and
 * the caller decides when to revalidate.
 */
export function getAvailableProjects(): Promise<CacheRead<ProjectInfo[]>> {
  return projectsCache.read();
}

/** Recompute the cached project roster in the background (single-flight). */
export function refreshProjects(): Promise<void> {
  return projectsCache.revalidate();
}

/** Cached project roster for validation callers that do not distinguish stale. */
export async function listProjects(): Promise<ProjectInfo[]> {
  return (await getAvailableProjects()).value;
}

export function hasProject(projects: ProjectInfo[], name: string): boolean {
  return projects.some((project) => project.name === name);
}
