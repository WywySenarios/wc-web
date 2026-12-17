import { ChevronDown } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { isTerminal } from "@/lib/status";
import type { Entry } from "@/lib/transcript";
import type { RunStatus } from "@/lib/types";

export default function Transcript({
  entries,
  status,
  streamError,
  subagents = {},
}: {
  entries: Entry[];
  status: RunStatus;
  streamError: string | null;
  subagents?: Record<string, { id: string; agent: string }>;
}) {
  const waiting = entries.length === 0 && !isTerminal(status);

  return (
    <section className="space-y-3">
      {waiting && (
        <div className="space-y-2">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      )}

      {entries.map((entry) => {
        if (entry.kind === "user") {
          return (
            <div key={entry.id} className="flex justify-end">
              <p className="max-w-[85%] whitespace-pre-wrap rounded-lg bg-muted px-3 py-2">
                {entry.text}
              </p>
            </div>
          );
        }
        if (entry.kind === "message") {
          return (
            <p key={entry.id} className="whitespace-pre-wrap">
              {entry.text}
              {entry.streaming && (
                <span className="ml-0.5 animate-pulse">▍</span>
              )}
            </p>
          );
        }
        if (entry.kind === "tool") {
          const subagent = subagents[entry.id];
          return (
            <div key={entry.id} className="space-y-1">
              <Card className="gap-0 py-0">
                <Collapsible>
                  <CollapsibleTrigger
                    render={
                      <Button
                        variant="ghost"
                        className="group h-auto w-full justify-start gap-2 rounded-none px-4 py-3"
                      >
                        <span className="code">{entry.name}</span>
                        {entry.exit !== undefined && (
                          <Badge
                            variant={
                              entry.exit === 0 ? "secondary" : "destructive"
                            }
                          >
                            exit {entry.exit}
                          </Badge>
                        )}
                        <ChevronDown className="ml-auto size-4 transition-transform group-data-[panel-open]:rotate-180" />
                      </Button>
                    }
                  />
                  <CollapsibleContent>
                    <Separator />
                    <div className="space-y-2 px-4 py-3">
                      {entry.args && (
                        <pre className="code overflow-x-auto text-muted-foreground">
                          {entry.args}
                        </pre>
                      )}
                      {entry.output && (
                        <pre className="code overflow-x-auto whitespace-pre-wrap text-muted-foreground">
                          {entry.output}
                          {entry.truncated ? "\n[truncated]" : ""}
                        </pre>
                      )}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              </Card>
              {subagent && (
                <a
                  href={`/sessions/${subagent.id}`}
                  className="pl-4 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  View subagent conversation ({subagent.agent}) →
                </a>
              )}
            </div>
          );
        }
        if (entry.kind === "error") {
          return (
            <Alert key={entry.id} variant="destructive">
              <AlertDescription>{entry.text}</AlertDescription>
            </Alert>
          );
        }
        return (
          <pre
            key={entry.id}
            className="code overflow-x-auto text-muted-foreground/60"
          >
            {entry.text}
          </pre>
        );
      })}

      {streamError && (
        <Alert variant="destructive">
          <AlertDescription>{streamError}</AlertDescription>
        </Alert>
      )}
    </section>
  );
}
