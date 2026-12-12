import { useEffect, useMemo, useState } from "react";

import ChatComposer from "@/components/ChatComposer";
import Transcript from "@/components/Transcript";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { AgentInfo } from "@/lib/agents";
import { isActive } from "@/lib/status";
import { buildEntries } from "@/lib/transcript";
import type { HarnessEvent, RunStatus } from "@/lib/types";

export default function ChatSession({
  id,
  initialStatus,
  initialAgent,
}: {
  id: string;
  initialStatus: RunStatus;
  initialAgent?: string;
}) {
  const [events, setEvents] = useState<HarnessEvent[]>([]);
  const [status, setStatus] = useState<RunStatus>(initialStatus);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [agents, setAgents] = useState<AgentInfo[]>([]);
  const [agent, setAgent] = useState(initialAgent ?? "");
  const [agentError, setAgentError] = useState<string | null>(null);

  useEffect(() => {
    const es = new EventSource(`/api/sessions/${id}/events`);
    let firstOpen = true;

    es.onopen = () => {
      setStreamError(null);
      if (firstOpen) {
        firstOpen = false;
        return;
      }
      // A reconnect replays the feed from the start.
      setEvents([]);
    };

    es.onmessage = (message) => {
      try {
        const event = JSON.parse(message.data) as HarnessEvent;
        setEvents((current) => [...current, event]);
        if (event.type === "user_message") {
          setStreamError(null);
          setStatus((current) => (isActive(current) ? current : "pending"));
        }
        if (event.type === "turn_end") {
          setStatus(event.reason === "answer" ? "idle" : "failure");
        }
        if (event.type === "error") setStreamError(event.message);
      } catch (err) {
        console.warn("malformed event frame:", err);
      }
    };

    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED) {
        setStreamError("Stream closed");
      }
    };

    return () => es.close();
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    async function load(): Promise<void> {
      try {
        const response = await fetch("/api/agents", { cache: "no-store" });
        if (!response.ok) {
          throw new Error(`Request failed (${response.status})`);
        }
        const data = (await response.json()) as { agents: AgentInfo[] };
        if (cancelled) return;
        setAgents(data.agents);
        setAgent((current) =>
          data.agents.some((option) => option.name === current)
            ? current
            : (data.agents[0]?.name ?? ""),
        );
      } catch (err) {
        if (!cancelled) {
          setAgentError(err instanceof Error ? err.message : "Request failed");
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const entries = useMemo(() => buildEntries(events), [events]);

  async function send(message: string): Promise<void> {
    const response = await fetch(`/api/sessions/${id}/messages`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message, agent }),
    });
    if (!response.ok) {
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      throw new Error(data.error ?? `Request failed (${response.status})`);
    }
    setStatus("pending");
  }

  return (
    <div className="space-y-6">
      <Transcript entries={entries} status={status} streamError={streamError} />
      {agentError && (
        <Alert variant="destructive">
          <AlertDescription>{agentError}</AlertDescription>
        </Alert>
      )}
      {agents.length > 0 && (
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Agent</span>
          <select
            value={agent}
            onChange={(event) => setAgent(event.target.value)}
            className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {agents.map((option) => (
              <option key={option.name} value={option.name}>
                {option.name} — {option.description}
              </option>
            ))}
          </select>
        </label>
      )}
      <ChatComposer
        onSubmit={send}
        disabled={isActive(status) || !agent}
        placeholder="Message the agent…"
      />
    </div>
  );
}
