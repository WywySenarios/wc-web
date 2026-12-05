import type { APIRoute } from "astro";

import { databaseConfig, eventConfig } from "@/lib/config";
import { query } from "@/lib/db";

export const prerender = false;

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export const GET: APIRoute = async () => {
  try {
    // Validate the runtime config before the pod is marked Ready, so a bad
    // deploy fails the rollout instead of the first user request.
    eventConfig();
    databaseConfig();
  } catch (err) {
    return json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "configuration invalid",
      },
      503,
    );
  }

  try {
    await query("SELECT 1");
    return json({ ok: true }, 200);
  } catch {
    // @TODO remove: POC fail-closed; target is a degraded UI, not a crash.
    // The error is deliberately not echoed. It can contain connection details (secrets).
    return json({ ok: false, error: "database unavailable" }, 503);
  }
};
