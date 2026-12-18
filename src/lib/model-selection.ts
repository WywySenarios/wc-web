import type { ModelInfo } from "@/lib/providers";

/**
 * Keep the current reasoning effort when the selected model still supports it;
 * otherwise prefer "none" (required by some chat-completions tool calls), then
 * the first effort offered by the model.
 */
export function reconcileReasoningEffort(
  models: ModelInfo[],
  modelId: string,
  current = "",
): string {
  const model = models.find((candidate) => candidate.id === modelId);
  if (!model || model.reasoningEfforts.length === 0) return "";
  const trimmed = current.trim();
  if (trimmed !== "" && model.reasoningEfforts.includes(trimmed)) {
    return trimmed;
  }
  if (model.reasoningEfforts.includes("none")) return "none";
  return model.reasoningEfforts[0] ?? "";
}
