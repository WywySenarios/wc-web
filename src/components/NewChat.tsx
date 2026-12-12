import { useEffect, useState } from "react";

import ChatComposer from "@/components/ChatComposer";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";
import type { AgentInfo } from "@/lib/agents";

export default function NewChat() {
  const [agents, setAgents] = useState<AgentInfo[]>([]);
  const [agent, setAgent] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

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
        setAgent(data.agents[0]?.name ?? "");
        setLoaded(true);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Request failed");
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function create(message: string): Promise<void> {
    const response = await fetch("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message, agent }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      id?: string;
      error?: string;
    };
    if (response.status !== 202 || !data.id) {
      throw new Error(data.error ?? `Request failed (${response.status})`);
    }
    window.location.assign(`/sessions/${data.id}`);
  }

  if (loadError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{loadError}</AlertDescription>
      </Alert>
    );
  }

  if (!loaded) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner />
        Loading agents…
      </p>
    );
  }

  if (agents.length === 0) {
    return (
      <Alert variant="destructive">
        <AlertDescription>No agents configured.</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-4">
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
      <ChatComposer
        onSubmit={create}
        autoFocus
        placeholder="What should the agent do?"
      />
    </div>
  );
}
