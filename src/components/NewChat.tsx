import { useEffect, useState } from "react";

import ChatComposer from "@/components/ChatComposer";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";
import { primaryAgents } from "@/lib/agent-filter";
import type { AgentInfo } from "@/lib/agents";
import { reconcileReasoningEffort } from "@/lib/model-selection";
import type { ModelInfo } from "@/lib/providers";
import type { ProjectInfo } from "@/lib/projects";

export default function NewChat() {
  const [agents, setAgents] = useState<AgentInfo[]>([]);
  const [agent, setAgent] = useState("");
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [project, setProject] = useState("");
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [model, setModel] = useState("");
  const [reasoningEffort, setReasoningEffort] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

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
        setAgent(selectable[0]?.name ?? "");
        setProjects(projectData.projects);
        setProject(projectData.projects[0]?.name ?? "");
        const defaultModel = modelData.defaultModel ?? "";
        setModels(modelData.models);
        setModel(defaultModel);
        setReasoningEffort(
          reconcileReasoningEffort(modelData.models, defaultModel),
        );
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

  function changeModel(nextModel: string, effort?: string): void {
    setModel(nextModel);
    setReasoningEffort((current) =>
      reconcileReasoningEffort(models, nextModel, effort ?? current),
    );
  }

  async function create(message: string): Promise<void> {
    const response = await fetch("/api/sessions", {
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
        Loading…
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

  if (projects.length === 0) {
    return (
      <Alert variant="destructive">
        <AlertDescription>No projects configured.</AlertDescription>
      </Alert>
    );
  }

  const selectedModel = models.find((option) => option.id === model);
  const missingEffort =
    (selectedModel?.reasoningEfforts.length ?? 0) > 0 && reasoningEffort === "";

  return (
    <div className="flex flex-1 flex-col justify-center">
      <ChatComposer
        onSubmit={create}
        autoFocus
        disabled={!agent || !project || !model || missingEffort}
        placeholder="What should the agent do?"
        agents={agents}
        agent={agent}
        onAgentChange={setAgent}
        projects={projects}
        project={project}
        onProjectChange={setProject}
        models={models}
        model={model}
        reasoningEffort={reasoningEffort}
        onModelChange={changeModel}
      />
    </div>
  );
}
