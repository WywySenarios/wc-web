import type { APIRoute } from "astro";

import { json, readRename } from "@/lib/http";
import { isValidRunId } from "@/lib/session";
import { renameConversation } from "@/lib/store";

export const prerender = false;

export const PATCH: APIRoute = async ({ params, request }) => {
  const id = params.id ?? "";
  if (!isValidRunId(id)) return json({ error: "invalid run id" }, 400);

  const { name } = await readRename(request);
  await renameConversation(id, name);
  return json({ name });
};
