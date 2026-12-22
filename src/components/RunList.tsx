import { Plus } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type SubmitEvent,
} from "react";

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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { runFiltersQuery, type RunFilters } from "@/lib/filters";
import { isActive } from "@/lib/status";
import type { RunMeta, RunSource } from "@/lib/types";

const inputClass =
  "h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function sameRuns(current: RunMeta[], next: RunMeta[]): boolean {
  return (
    current.length === next.length &&
    current.every(
      (run, index) =>
        next[index] !== undefined &&
        JSON.stringify(run) === JSON.stringify(next[index]),
    )
  );
}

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

  const load = useCallback(
    async (filters: RunFilters, signal?: AbortSignal): Promise<void> => {
      const query = runFiltersQuery(filters);
      try {
        const response = await fetch(
          `/api/sessions${query ? `?${query}` : ""}`,
          {
            cache: "no-store",
            signal,
          },
        );
        const data = (await response.json().catch(() => ({}))) as {
          runs?: RunMeta[];
          error?: string;
        };
        if (!response.ok) {
          setFilterError(data.error ?? `Request failed (${response.status})`);
          return;
        }
        setFilterError(null);
        const next = data.runs ?? [];
        setRuns((current) => (sameRuns(current, next) ? current : next));
      } catch (err) {
        if (signal?.aborted) return;
        console.warn("poll sessions:", err);
      }
    },
    [],
  );

  const hasActive = runs.some((run) => isActive(run.status));

  useEffect(() => {
    if (!hasActive) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async (): Promise<void> => {
      await load(activeFilters, controller.signal);
      if (!controller.signal.aborted) {
        timer = setTimeout(() => void poll(), 2000);
      }
    };
    timer = setTimeout(() => void poll(), 2000);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [activeFilters, hasActive, load]);

  const rows = useMemo(
    () =>
      runs.map((run) => ({
        run,
        created: new Date(run.createdAt).toLocaleString(),
      })),
    [runs],
  );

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
          {hasActive ? "Chats are in progress." : "Start a new chat to begin."}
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
          <div className="-mx-2">
            <Table className="min-w-[54rem] table-fixed">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="h-8 text-xs font-medium text-muted-foreground">
                    Chat
                  </TableHead>
                  <TableHead className="h-8 w-32 text-xs font-medium text-muted-foreground">
                    Project
                  </TableHead>
                  <TableHead className="h-8 w-40 text-xs font-medium text-muted-foreground">
                    Created
                  </TableHead>
                  <TableHead className="h-8 w-60 text-xs font-medium text-muted-foreground">
                    Session
                  </TableHead>
                  <TableHead className="h-8 w-20 text-right text-xs font-medium text-muted-foreground">
                    Status
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(({ run, created }) => (
                  <TableRow
                    key={run.id}
                    className="relative hover:bg-accent [&>td]:py-3"
                  >
                    <TableCell>
                      <a
                        href={`/sessions/${run.id}`}
                        className="flex min-w-0 items-center gap-2 rounded-sm after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span
                          className={`min-w-0 truncate ${
                            run.name ? "" : "code"
                          }`}
                          title={run.name ?? run.id}
                        >
                          {run.name ?? run.id}
                        </span>
                        {run.source === "subagent" && (
                          <Badge variant="outline">subagent</Badge>
                        )}
                      </a>
                      {run.parentSessionId && (
                        <a
                          href={`/sessions/${run.parentSessionId}`}
                          className="relative z-10 mt-1 block max-w-full truncate pl-4 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                          title={`↳ subagent of ${run.parentSessionId}`}
                        >
                          ↳ subagent of {run.parentSessionId}
                        </a>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      <span className="block truncate" title={run.project}>
                        {run.project}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      <time
                        dateTime={run.createdAt}
                        className="block truncate"
                        title={created}
                      >
                        {created}
                      </time>
                    </TableCell>
                    <TableCell className="text-xs">
                      <span
                        className="code block truncate text-muted-foreground"
                        title={run.name ? run.id : undefined}
                      >
                        {run.name ? run.id : ""}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <StatusBadge status={run.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
