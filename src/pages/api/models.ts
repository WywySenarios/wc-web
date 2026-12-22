import type { APIRoute } from "astro";

import { json } from "@/lib/http";
import {
  getAvailableModels,
  refreshModels,
  resolveDefaultModel,
} from "@/lib/providers";

export const prerender = false;

export const GET: APIRoute = async () => {
  const { value: models, stale } = await getAvailableModels();
  const response = json({
    models,
    defaultModel: resolveDefaultModel(models),
  });
  if (stale) void refreshModels();
  return response;
};
