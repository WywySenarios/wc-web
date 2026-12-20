import type { ModelInfo } from "@/lib/providers";

const MAX_QUERY_LENGTH = 128;

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Score a single query token against a candidate string.
 * Returns null when the token is not a subsequence of the candidate.
 * Higher scores mean a tighter, earlier match.
 */
function scoreToken(haystack: string, token: string): number | null {
  const index = haystack.indexOf(token);
  if (index !== -1) {
    if (haystack === token) return 1000;
    if (index === 0) return 800 - haystack.length;
    return 600 - index - haystack.length;
  }

  let haystackIndex = 0;
  let firstMatch = -1;
  let previousMatch = -1;
  let gaps = 0;
  for (const char of token) {
    const found = haystack.indexOf(char, haystackIndex);
    if (found === -1) return null;
    if (firstMatch === -1) firstMatch = found;
    if (previousMatch !== -1) gaps += found - previousMatch - 1;
    previousMatch = found;
    haystackIndex = found + 1;
  }
  return 300 - firstMatch - gaps;
}

function scoreModel(model: ModelInfo, tokens: string[]): number | null {
  const id = normalize(model.id);
  const name = normalize(model.name);
  let total = 0;
  for (const token of tokens) {
    const idScore = scoreToken(id, token);
    const nameScore = scoreToken(name, token);
    if (idScore === null && nameScore === null) return null;
    total += Math.max(idScore ?? -Infinity, nameScore ?? -Infinity);
  }
  return total;
}

/**
 * Filter and rank models by a fuzzy query matched against the full LLM id (`provider/model-name`) and the display name.
 * Empty queries return the original list unchanged.
 */
export function filterModels(models: ModelInfo[], query: string): ModelInfo[] {
  const normalized = normalize(query.slice(0, MAX_QUERY_LENGTH));
  if (normalized === "") return models;
  const tokens = normalized.split(/\s+/).filter((token) => token !== "");
  if (tokens.length === 0) return models;

  const scored: { model: ModelInfo; score: number; index: number }[] = [];
  for (const [index, model] of models.entries()) {
    const score = scoreModel(model, tokens);
    if (score !== null) scored.push({ model, score, index });
  }
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.map((entry) => entry.model);
}
