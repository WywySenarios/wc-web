import type { HarnessEvent } from "@/lib/types";

export interface MessageEntry {
  kind: "message";
  id: string;
  text: string;
  streaming: boolean;
}

export interface ToolEntry {
  kind: "tool";
  id: string;
  name: string;
  args?: string;
  output?: string;
  exit?: number;
  truncated?: boolean;
}

export interface RawEntry {
  kind: "raw";
  id: string;
  text: string;
}

export interface ErrorEntry {
  kind: "error";
  id: string;
  text: string;
}

export interface UserEntry {
  kind: "user";
  id: string;
  text: string;
}

export interface UsageEntry {
  kind: "usage";
  id: string;
  model?: string;
  promptTokens: number;
  completionTokens: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
}

export type Entry =
  MessageEntry | ToolEntry | RawEntry | ErrorEntry | UserEntry | UsageEntry;

/** Fold the event stream into renderable blocks. */
export function buildEntries(events: HarnessEvent[]): Entry[] {
  const entries: Entry[] = [];
  let current: MessageEntry | null = null;
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;

  for (const event of events) {
    switch (event.type) {
      case "user_message": {
        entries.push({
          kind: "user",
          id: `u${entries.length}`,
          text: event.text,
        });
        current = null;
        break;
      }
      case "assistant_delta": {
        if (!current) {
          current = {
            kind: "message",
            id: `m${entries.length}`,
            text: "",
            streaming: true,
          };
          entries.push(current);
        }
        current.text += event.text;
        break;
      }
      case "assistant_message": {
        if (!current) {
          current = {
            kind: "message",
            id: `m${entries.length}`,
            text: "",
            streaming: false,
          };
          entries.push(current);
        }
        current.text = event.text;
        current.streaming = false;
        current = null;
        break;
      }
      case "tool_call": {
        entries.push({
          kind: "tool",
          id: event.id ?? `t${entries.length}`,
          name: event.name,
          args: event.args,
        });
        current = null;
        break;
      }
      case "tool_result": {
        const id = event.id ?? `t${entries.length}`;
        const tool = [...entries]
          .reverse()
          .find(
            (entry): entry is ToolEntry =>
              entry.kind === "tool" && entry.id === id,
          );
        if (tool) {
          tool.output = event.output;
          tool.exit = event.exit;
          tool.truncated = event.truncated;
        } else {
          entries.push({
            kind: "tool",
            id,
            name: event.name,
            output: event.output,
            exit: event.exit,
            truncated: event.truncated,
          });
        }
        current = null;
        break;
      }
      case "error": {
        entries.push({
          kind: "error",
          id: `e${entries.length}`,
          text: event.message,
        });
        current = null;
        break;
      }
      case "usage": {
        totalPromptTokens += event.prompt_tokens;
        totalCompletionTokens += event.completion_tokens;
        entries.push({
          kind: "usage",
          id: `c${entries.length}`,
          ...(event.model ? { model: event.model } : {}),
          promptTokens: event.prompt_tokens,
          completionTokens: event.completion_tokens,
          totalPromptTokens,
          totalCompletionTokens,
        });
        break;
      }
      case "raw": {
        if (event.text.trim() !== "") {
          entries.push({
            kind: "raw",
            id: `r${entries.length}`,
            text: event.text,
          });
        }
        break;
      }
      default:
        break;
    }
  }

  return entries;
}
