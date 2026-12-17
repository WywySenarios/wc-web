import { BadRequest } from "@/lib/errors";
import type { RunSource } from "@/lib/types";

/** Filters for the conversation index. Dates are UTC YYYY-MM-DD. */
export interface RunFilters {
  from?: string;
  to?: string;
  source?: RunSource;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function parseDate(name: string, raw: string): string {
  if (!DATE.test(raw)) {
    throw new BadRequest(`${name} must be YYYY-MM-DD`);
  }
  const parsed = new Date(`${raw}T00:00:00Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== raw
  ) {
    throw new BadRequest(`${name} is not a valid date`);
  }
  return raw;
}

/** Parse and validate index filter query parameters. Throws BadRequest. */
export function parseRunFilters(params: URLSearchParams): RunFilters {
  const filters: RunFilters = {};
  const fromRaw = params.get("from")?.trim();
  const toRaw = params.get("to")?.trim();
  const sourceRaw = params.get("source")?.trim();

  if (fromRaw) filters.from = parseDate("from", fromRaw);
  if (toRaw) filters.to = parseDate("to", toRaw);
  if (filters.from && filters.to && filters.from > filters.to) {
    throw new BadRequest("from must not be after to");
  }
  if (sourceRaw) {
    if (sourceRaw !== "manual" && sourceRaw !== "subagent") {
      throw new BadRequest("source must be manual or subagent");
    }
    filters.source = sourceRaw;
  }
  return filters;
}

/** Serialize filters into a query string (without the leading '?'). */
export function runFiltersQuery(filters: RunFilters): string {
  const params = new URLSearchParams();
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.source) params.set("source", filters.source);
  return params.toString();
}
