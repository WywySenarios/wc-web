import type { APIRoute } from "astro";

import { errorResponse, json } from "@/lib/http";
import { listModels, resolveDefaultModel } from "@/lib/providers";

export const prerender = false;

export const GET: APIRoute = async () => {
  try {
    const models = await listModels();
    return json({ models, defaultModel: resolveDefaultModel(models) });
  } catch (err) {
    return errorResponse(err);
  }
};
