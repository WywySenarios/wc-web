export type RunStatus = "pending" | "active" | "idle" | "failure" | "unknown";

export type RunSource = "manual" | "subagent";

export type InactivityReason =
  "answer" | "failed" | "max_turns" | "interrupted";

export interface RunMeta {
  id: string;
  name?: string;
  agent: string;
  project: string;
  model?: string;
  reasoningEffort?: string;
  source: RunSource;
  parentSessionId?: string;
  createdAt: string;
  status: RunStatus;
  inactiveSince?: string;
  inactivityReason?: InactivityReason;
}

export type HarnessEvent =
  | { type: "user_message"; text: string }
  | { type: "assistant_delta"; text: string }
  | { type: "assistant_message"; text: string }
  | { type: "tool_call"; id?: string; name: string; args?: string }
  | {
      type: "tool_result";
      id?: string;
      name: string;
      exit?: number;
      duration_ms?: number;
      output?: string;
      truncated?: boolean;
    }
  | { type: "error"; message: string }
  | { type: "turn_end"; reason: InactivityReason }
  | {
      type: "usage";
      model?: string;
      prompt_tokens: number;
      completion_tokens: number;
      cached_tokens?: number;
      reasoning_tokens?: number;
    }
  | { type: "raw"; text: string };

/** Parse one pod-log line into an event. Non-JSON lines become raw events. */
export function parseLine(line: string): HarnessEvent | null {
  if (line.trim() === "") return null;
  try {
    const value: unknown = JSON.parse(line);
    if (
      value &&
      typeof value === "object" &&
      typeof (value as { type?: unknown }).type === "string"
    ) {
      return value as HarnessEvent;
    }
  } catch {
    // The harness writes diagnostics to stderr. We shouldn't fail because they exist.
    // @TODO remove this bad design.
  }
  return { type: "raw", text: line };
}
