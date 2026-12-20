import type { APIRoute } from "astro";

import { errorResponse, json } from "@/lib/http";
import {
  getAvailableModels,
  refreshModels,
  resolveDefaultModel,
} from "@/lib/providers";

export const prerender = false;

export const GET: APIRoute = async () => {
  try {
    const { value: models, stale } = await getAvailableModels();
    const response = json({
      models,
      defaultModel: resolveDefaultModel(models),
    });
    if (stale) void refreshModels();
    return response;
  } catch (err) {
    return errorResponse(err);
  }
};
