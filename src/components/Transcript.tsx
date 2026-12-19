import { TerminalIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import {
  CodeBlock,
  CodeBlockContent,
  CodeBlockHeader,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import { Message, MessageContent } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import { isTerminal } from "@/lib/status";
import type { Entry } from "@/lib/transcript";
import type { RunStatus } from "@/lib/types";

function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

function ToolTrace({
  entry,
  subagent,
  live,
}: {
  entry: Extract<Entry, { kind: "tool" }>;
  subagent?: { id: string; agent: string };
  live: boolean;
}) {
  const running = entry.exit === undefined && live;
  const failed =
    (entry.exit !== undefined && entry.exit !== 0) ||
    (entry.exit === undefined && !live);
  const status = running ? "running" : failed ? "error" : undefined;
  const title = running
    ? `Running ${entry.name}`
    : failed
      ? `Failed to run ${entry.name}`
      : `Ran ${entry.name}`;

  const line = (
    <TraceLine status={status}>
      <TraceIcon>
        <TerminalIcon />
      </TraceIcon>
      <TraceTitle>{title}</TraceTitle>
      {entry.exit !== undefined && (
        <Badge variant={entry.exit === 0 ? "secondary" : "destructive"}>
          exit {entry.exit}
        </Badge>
      )}
    </TraceLine>
  );

  const hasDetails = Boolean(entry.args || entry.output);

  return (
    <Message>
      <MessageContent>
        {hasDetails ? (
          <Trace>
            <TraceCollapsible>
              <TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
              <TraceCollapsibleContent>
                <div className="space-y-2">
                  {entry.args && (
                    <CodeBlock size="sm">
                      <CodeBlockHeader>
                        <CodeBlockTitle>Arguments</CodeBlockTitle>
                      </CodeBlockHeader>
                      <CodeBlockContent wrap className="max-h-64">
                        {entry.args}
                      </CodeBlockContent>
                    </CodeBlock>
                  )}
                  {entry.output && (
                    <CodeBlock size="sm">
                      <CodeBlockHeader>
                        <CodeBlockTitle>Output</CodeBlockTitle>
                      </CodeBlockHeader>
                      <CodeBlockContent wrap className="max-h-64">
                        {entry.output}
                        {entry.truncated ? "\n[truncated]" : ""}
                      </CodeBlockContent>
                    </CodeBlock>
                  )}
                </div>
              </TraceCollapsibleContent>
            </TraceCollapsible>
          </Trace>
        ) : (
          <Trace>{line}</Trace>
        )}
        {subagent && (
          <a
            href={`/sessions/${subagent.id}`}
            className="self-start text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            View subagent conversation ({subagent.agent}) →
          </a>
        )}
      </MessageContent>
    </Message>
  );
}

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
    <section className="flex min-h-0 flex-1 flex-col gap-2">
      <MessageScrollerProvider autoScroll defaultScrollPosition="last-anchor">
        <MessageScroller className="flex-1">
          <MessageScrollerViewport className="scroll-fade-none">
            <MessageScrollerContent className="pe-3">
              {waiting && (
                <MessageScrollerItem className="space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </MessageScrollerItem>
              )}

              {entries.map((entry) => {
                if (entry.kind === "user") {
                  return (
                    <MessageScrollerItem
                      key={entry.id}
                      messageId={entry.id}
                      scrollAnchor
                    >
                      <Message align="end">
                        <MessageContent>
                          <Bubble align="end" variant="muted">
                            <BubbleContent className="whitespace-pre-wrap">
                              {entry.text}
                            </BubbleContent>
                          </Bubble>
                        </MessageContent>
                      </Message>
                    </MessageScrollerItem>
                  );
                }
                if (entry.kind === "message") {
                  return (
                    <MessageScrollerItem key={entry.id} messageId={entry.id}>
                      <Message>
                        <MessageContent className="gap-2">
                          <p className="whitespace-pre-wrap">
                            {entry.text}
                            {entry.streaming && (
                              <span className="ml-0.5 animate-pulse">▍</span>
                            )}
                          </p>
                        </MessageContent>
                      </Message>
                    </MessageScrollerItem>
                  );
                }
                if (entry.kind === "tool") {
                  return (
                    <MessageScrollerItem key={entry.id} messageId={entry.id}>
                      <ToolTrace
                        entry={entry}
                        subagent={subagents[entry.id]}
                        live={!isTerminal(status)}
                      />
                    </MessageScrollerItem>
                  );
                }
                if (entry.kind === "error") {
                  return (
                    <MessageScrollerItem key={entry.id} messageId={entry.id}>
                      <Message>
                        <MessageContent>
                          <Alert variant="destructive">
                            <AlertDescription>{entry.text}</AlertDescription>
                          </Alert>
                        </MessageContent>
                      </Message>
                    </MessageScrollerItem>
                  );
                }
                if (entry.kind === "usage") {
                  const totalTokens =
                    entry.totalPromptTokens + entry.totalCompletionTokens;
                  return (
                    <MessageScrollerItem key={entry.id} messageId={entry.id}>
                      <Message>
                        <MessageContent>
                          <p className="text-xs text-muted-foreground">
                            {entry.model ? `${entry.model} · ` : ""}
                            {formatCount(entry.promptTokens)} context ·{" "}
                            {formatCount(entry.completionTokens)} output ·{" "}
                            {formatCount(totalTokens)} total
                          </p>
                        </MessageContent>
                      </Message>
                    </MessageScrollerItem>
                  );
                }
                return (
                  <MessageScrollerItem key={entry.id} messageId={entry.id}>
                    <Message>
                      <MessageContent>
                        <CodeBlock size="sm">
                          <CodeBlockContent className="text-muted-foreground/60">
                            {entry.text}
                          </CodeBlockContent>
                        </CodeBlock>
                      </MessageContent>
                    </Message>
                  </MessageScrollerItem>
                );
              })}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>

      {streamError && (
        <Alert variant="destructive">
          <AlertDescription>{streamError}</AlertDescription>
        </Alert>
      )}
    </section>
  );
}
