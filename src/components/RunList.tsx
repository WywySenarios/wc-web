import { Plus } from "lucide-react";
import { useEffect, useState } from "react";

import { StatusBadge } from "@/components/StatusBadge";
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
import { isActive } from "@/lib/status";
import type { RunMeta } from "@/lib/types";

export default function RunList({ initial }: { initial: RunMeta[] }) {
  const [runs, setRuns] = useState<RunMeta[]>(initial);

  useEffect(() => {
    if (!runs.some((run) => isActive(run.status))) return;
    const timer = setInterval(async () => {
      try {
        const response = await fetch("/api/sessions", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { runs: RunMeta[] };
        setRuns(data.runs);
      } catch (err) {
        console.warn("poll sessions:", err);
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [runs]);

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
                    <p className={run.name ? "truncate" : "code truncate"}>
                      {run.name ?? run.id}
                    </p>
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
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
