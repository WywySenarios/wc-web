import type { APIRoute } from "astro";

import { errorResponse, json, readRename } from "@/lib/http";
import { isValidRunId } from "@/lib/session";
import { renameConversation, SessionNotFoundError } from "@/lib/store";

export const prerender = false;

export const PATCH: APIRoute = async ({ params, request }) => {
  const id = params.id ?? "";
  if (!isValidRunId(id)) return json({ error: "invalid run id" }, 400);

  try {
    const { name } = await readRename(request);
    await renameConversation(id, name);
    return json({ name });
  } catch (err) {
    if (err instanceof SessionNotFoundError) {
      return json({ error: err.message }, 404);
    }
    return errorResponse(err);
  }
};
