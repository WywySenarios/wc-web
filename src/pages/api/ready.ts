import type { APIRoute } from "astro";

import { query } from "@/lib/db";

export const prerender = false;

export const GET: APIRoute = async () => {
  try {
    await query("SELECT 1");
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  } catch {
    // @TODO remove: POC fail-closed; target is a degraded UI, not a crash.
    // The error is deliberately not echoed. It can contain connection details (secrets).
    return new Response(
      JSON.stringify({ ok: false, error: "database unavailable" }),
      {
        status: 503,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
        },
      },
    );
  }
};
