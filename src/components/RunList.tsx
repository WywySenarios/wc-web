import { Plus } from "lucide-react";
import { useEffect, useState, type SubmitEvent } from "react";

import { StatusBadge } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { runFiltersQuery, type RunFilters } from "@/lib/filters";
import { isActive } from "@/lib/status";
import type { RunMeta, RunSource } from "@/lib/types";

const inputClass =
  "h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export default function RunList({
  initial,
  initialFilters = {},
}: {
  initial: RunMeta[];
  initialFilters?: RunFilters;
}) {
  const [runs, setRuns] = useState<RunMeta[]>(initial);
  const [activeFilters, setActiveFilters] =
    useState<RunFilters>(initialFilters);
  const [from, setFrom] = useState(initialFilters.from ?? "");
  const [to, setTo] = useState(initialFilters.to ?? "");
  const [source, setSource] = useState<"" | RunSource>(
    initialFilters.source ?? "",
  );
  const [filterError, setFilterError] = useState<string | null>(null);

  async function load(filters: RunFilters): Promise<void> {
    const query = runFiltersQuery(filters);
    try {
      const response = await fetch(`/api/sessions${query ? `?${query}` : ""}`, {
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as {
        runs?: RunMeta[];
        error?: string;
      };
      if (!response.ok) {
        setFilterError(data.error ?? `Request failed (${response.status})`);
        return;
      }
      setFilterError(null);
      setRuns(data.runs ?? []);
    } catch (err) {
      console.warn("poll sessions:", err);
    }
  }

  useEffect(() => {
    if (!runs.some((run) => isActive(run.status))) return;
    const timer = setInterval(() => {
      void load(activeFilters);
    }, 2000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs, activeFilters]);

  function apply(next: RunFilters): void {
    if (next.from && next.to && next.from > next.to) {
      setFilterError("from must not be after to");
      return;
    }
    setActiveFilters(next);
    const query = runFiltersQuery(next);
    window.history.replaceState(null, "", query ? `/?${query}` : "/");
    void load(next);
  }

  function onSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    const next: RunFilters = {};
    if (from) next.from = from;
    if (to) next.to = to;
    if (source) next.source = source;
    apply(next);
  }

  function clear(): void {
    setFrom("");
    setTo("");
    setSource("");
    apply({});
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Chats</CardTitle>
        <CardDescription>
          {runs.some((run) => isActive(run.status))
            ? "Chats are in progress."
            : "Start a new chat to begin."}
        </CardDescription>
        <CardAction>
          <Button onClick={() => window.location.assign("/new")} size="lg">
            <Plus />
            New chat
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent className="space-y-4">
        <form
          onSubmit={onSubmit}
          className="flex flex-wrap items-end gap-2 text-sm"
        >
          <label className="space-y-1">
            <span className="block text-xs text-muted-foreground">From</span>
            <input
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="space-y-1">
            <span className="block text-xs text-muted-foreground">To</span>
            <input
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="space-y-1">
            <span className="block text-xs text-muted-foreground">Source</span>
            <select
              value={source}
              onChange={(event) =>
                setSource(event.target.value as "" | RunSource)
              }
              className={inputClass}
            >
              <option value="">All</option>
              <option value="manual">Manual</option>
              <option value="subagent">Subagent</option>
            </select>
          </label>
          <Button type="submit" variant="outline">
            Filter
          </Button>
          {(activeFilters.from || activeFilters.to || activeFilters.source) && (
            <Button type="button" variant="ghost" onClick={clear}>
              Clear
            </Button>
          )}
        </form>

        {filterError && (
          <p className="text-sm text-destructive">{filterError}</p>
        )}

        {runs.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Plus />
              </EmptyMedia>
              <EmptyTitle>No chats yet.</EmptyTitle>
              <EmptyDescription>
                Start a chat to see its output here.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="-mx-2 divide-y divide-border">
            {runs.map((run) => (
              <li key={run.id}>
                <a
                  href={`/sessions/${run.id}`}
                  className="flex items-center justify-between gap-4 rounded-md px-2 py-3 hover:bg-accent"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className={run.name ? "truncate" : "code truncate"}>
                        {run.name ?? run.id}
                      </p>
                      {run.source === "subagent" && (
                        <Badge variant="outline">subagent</Badge>
                      )}
                    </div>
                    <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                      <span className="truncate">
                        {new Date(run.createdAt).toLocaleString()}
                      </span>
                      {run.name && (
                        <span className="code shrink-0 text-right">
                          {run.id}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex w-20 shrink-0 justify-end">
                    <StatusBadge status={run.status} />
                  </div>
                </a>
                {run.parentSessionId && (
                  <a
                    href={`/sessions/${run.parentSessionId}`}
                    className="block pb-2 pl-4 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    ↳ subagent of {run.parentSessionId}
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
