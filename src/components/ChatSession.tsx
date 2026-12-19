import { useEffect, useMemo, useState } from "react";

import ChatComposer from "@/components/ChatComposer";
import ModelPicker from "@/components/ModelPicker";
import Transcript from "@/components/Transcript";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { primaryAgents } from "@/lib/agent-filter";
import type { AgentInfo } from "@/lib/agents";
import { reconcileReasoningEffort } from "@/lib/model-selection";
import type { ModelInfo } from "@/lib/providers";
import { emitPlanChanged, isPlanToolResult } from "@/lib/plan-events";
import type { ProjectInfo } from "@/lib/projects";
import type { SubagentMeta } from "@/lib/store";
import { isActive } from "@/lib/status";
import { buildEntries } from "@/lib/transcript";
import type { HarnessEvent, RunStatus } from "@/lib/types";

export default function ChatSession({
  id,
  initialStatus,
  initialAgent,
  initialProject,
  initialModel,
  initialReasoningEffort,
  initialSubagents = [],
}: {
  id: string;
  initialStatus: RunStatus;
  initialAgent?: string;
  initialProject?: string;
  initialModel?: string;
  initialReasoningEffort?: string;
  initialSubagents?: SubagentMeta[];
}) {
  const [events, setEvents] = useState<HarnessEvent[]>([]);
  const [status, setStatus] = useState<RunStatus>(initialStatus);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [agents, setAgents] = useState<AgentInfo[]>([]);
  const [agent, setAgent] = useState(initialAgent ?? "");
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [project, setProject] = useState(initialProject ?? "");
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [model, setModel] = useState(initialModel ?? "");
  const [reasoningEffort, setReasoningEffort] = useState(
    initialReasoningEffort ?? "",
  );
  const [subagents, setSubagents] = useState<SubagentMeta[]>(initialSubagents);
  const [loadError, setLoadError] = useState<string | null>(null);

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
        if (event.type === "tool_result" && event.name === "task") {
          void fetch(`/api/sessions/${id}/subagents`, { cache: "no-store" })
            .then((response) =>
              response.ok
                ? (response.json() as Promise<{ subagents: SubagentMeta[] }>)
                : null,
            )
            .then((data) => {
              if (data) setSubagents(data.subagents);
            })
            .catch((err) => console.warn("poll subagents:", err));
        }
        if (isPlanToolResult(event)) emitPlanChanged(id);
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
        const [agentsResponse, projectsResponse, modelsResponse] =
          await Promise.all([
            fetch("/api/agents", { cache: "no-store" }),
            fetch("/api/projects", { cache: "no-store" }),
            fetch("/api/models", { cache: "no-store" }),
          ]);
        if (!agentsResponse.ok) {
          throw new Error(`Request failed (${agentsResponse.status})`);
        }
        if (!projectsResponse.ok) {
          throw new Error(`Request failed (${projectsResponse.status})`);
        }
        if (!modelsResponse.ok) {
          throw new Error(`Request failed (${modelsResponse.status})`);
        }
        const agentData = (await agentsResponse.json()) as {
          agents: AgentInfo[];
        };
        const projectData = (await projectsResponse.json()) as {
          projects: ProjectInfo[];
        };
        const modelData = (await modelsResponse.json()) as {
          models: ModelInfo[];
          defaultModel?: string | null;
        };
        if (cancelled) return;
        const selectable = primaryAgents(agentData.agents);
        setAgents(selectable);
        setAgent((current) =>
          agentData.agents.some((option) => option.name === current)
            ? current
            : (selectable[0]?.name ?? ""),
        );
        setProjects(projectData.projects);
        setProject((current) =>
          projectData.projects.some((option) => option.name === current)
            ? current
            : (projectData.projects[0]?.name ?? ""),
        );
        const nextModel = modelData.models.some((option) => option.id === model)
          ? model
          : (modelData.defaultModel ?? "");
        setModels(modelData.models);
        setModel(nextModel);
        setReasoningEffort((current) =>
          reconcileReasoningEffort(
            modelData.models,
            nextModel,
            nextModel === model ? current : "",
          ),
        );
        setModelsLoaded(true);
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

  const entries = useMemo(() => buildEntries(events), [events]);
  const subagentLinks = useMemo(() => {
    const links: Record<string, { id: string; agent: string }> = {};
    for (const subagent of subagents) {
      if (subagent.callId) {
        links[subagent.callId] = { id: subagent.id, agent: subagent.agent };
      }
    }
    return links;
  }, [subagents]);

  function changeModel(nextModel: string, effort?: string): void {
    setModel(nextModel);
    setReasoningEffort((current) =>
      reconcileReasoningEffort(models, nextModel, effort ?? current),
    );
  }

  async function send(message: string): Promise<void> {
    const response = await fetch(`/api/sessions/${id}/messages`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        message,
        agent,
        project,
        model,
        ...(reasoningEffort !== ""
          ? { reasoning_effort: reasoningEffort }
          : {}),
      }),
    });
    if (!response.ok) {
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      throw new Error(data.error ?? `Request failed (${response.status})`);
    }
    setStatus("pending");
  }

  const agentPicker = agents.some((option) => option.name === agent) ? (
    <Select
      items={agents.map((option) => ({
        value: option.name,
        label: option.name,
      }))}
      value={agent}
      onValueChange={(value) => setAgent(value ?? "")}
    >
      <SelectTrigger className="border-0 bg-transparent hover:bg-muted/50 dark:bg-transparent dark:hover:bg-muted/50">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {agents.map((option) => (
          <SelectItem key={option.name} value={option.name}>
            {option.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  ) : null;

  const selectedModel = models.find((option) => option.id === model);
  const missingEffort =
    (selectedModel?.reasoningEfforts.length ?? 0) > 0 && reasoningEffort === "";

  const modelPicker = (
    <ModelPicker
      models={models}
      value={model}
      reasoningEffort={reasoningEffort}
      onChange={changeModel}
    />
  );

  const projectPicker =
    projects.length > 0 ? (
      <Select
        items={projects.map((option) => ({
          value: option.name,
          label: option.name,
        }))}
        value={project}
        onValueChange={(value) => setProject(value ?? "")}
      >
        <SelectTrigger className="min-w-48 border-0 bg-transparent hover:bg-muted/50 dark:bg-transparent dark:hover:bg-muted/50">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {projects.map((option) => (
            <SelectItem key={option.name} value={option.name}>
              {option.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    ) : null;

  if (entries.length === 0) {
    return (
      <div className="flex flex-1 flex-col justify-center gap-4">
        {loadError && (
          <Alert variant="destructive">
            <AlertDescription>{loadError}</AlertDescription>
          </Alert>
        )}
        {streamError && (
          <Alert variant="destructive">
            <AlertDescription>{streamError}</AlertDescription>
          </Alert>
        )}
        <ChatComposer
          onSubmit={send}
          disabled={
            isActive(status) ||
            !agent ||
            !project ||
            !model ||
            !modelsLoaded ||
            missingEffort
          }
          placeholder="Message the agent…"
          pickers={projectPicker}
          trailingPickers={
            <>
              {agentPicker}
              {modelPicker}
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <Transcript
          entries={entries}
          status={status}
          streamError={streamError}
          subagents={subagentLinks}
        />
        {loadError && (
          <Alert variant="destructive">
            <AlertDescription>{loadError}</AlertDescription>
          </Alert>
        )}
      </div>
      <div className="space-y-2 bg-background pt-2 pb-2">
        <ChatComposer
          onSubmit={send}
          disabled={
            isActive(status) ||
            !agent ||
            !project ||
            !model ||
            !modelsLoaded ||
            missingEffort
          }
          placeholder="Message the agent…"
          pickers={projectPicker}
          trailingPickers={
            <>
              {agentPicker}
              {modelPicker}
            </>
          }
        />
      </div>
    </div>
  );
}
