import { zodResolver } from "@hookform/resolvers/zod";
import { Send } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import ModelPicker from "@/components/ModelPicker";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import type { AgentInfo } from "@/lib/agents";
import { messageTextSchema } from "@/lib/message";
import type { ModelInfo } from "@/lib/providers";
import type { ProjectInfo } from "@/lib/projects";

const composerSchema = z.object({ message: messageTextSchema });

type ComposerValues = z.infer<typeof composerSchema>;

function AgentPicker({
  agents,
  value,
  onChange,
}: {
  agents: AgentInfo[];
  value: string;
  onChange: (agent: string) => void;
}) {
  if (!agents.some((option) => option.name === value)) return null;
  return (
    <Select
      items={agents.map((option) => ({
        value: option.name,
        label: option.name,
      }))}
      value={value}
      onValueChange={(next) => onChange(next ?? "")}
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
  );
}

function ProjectPicker({
  projects,
  value,
  onChange,
}: {
  projects: ProjectInfo[];
  value: string;
  onChange: (project: string) => void;
}) {
  if (projects.length === 0) return null;
  return (
    <Select
      items={projects.map((option) => ({
        value: option.name,
        label: option.name,
      }))}
      value={value}
      onValueChange={(next) => onChange(next ?? "")}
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
  );
}

export default function ChatComposer({
  onSubmit,
  disabled = false,
  placeholder = "Send a message…",
  autoFocus = false,
  agents,
  agent,
  onAgentChange,
  projects,
  project,
  onProjectChange,
  models,
  model,
  reasoningEffort,
  onModelChange,
}: {
  onSubmit: (message: string) => Promise<void>;
  disabled?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  agents: AgentInfo[];
  agent: string;
  onAgentChange: (agent: string) => void;
  projects: ProjectInfo[];
  project: string;
  onProjectChange: (project: string) => void;
  models: ModelInfo[];
  model: string;
  reasoningEffort: string;
  onModelChange: (model: string, reasoningEffort?: string) => void;
}) {
  const {
    register,
    handleSubmit,
    reset,
    clearErrors,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ComposerValues>({
    resolver: zodResolver(composerSchema),
    defaultValues: { message: "" },
  });

  const submit = handleSubmit(async ({ message }) => {
    clearErrors("root");
    try {
      await onSubmit(message);
      reset();
    } catch (err) {
      setError("root", {
        message: err instanceof Error ? err.message : "Request failed",
      });
    }
  });

  const canSend = !isSubmitting && !disabled && watch("message").trim() !== "";

  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {errors.root?.message && (
        <Alert variant="destructive">
          <AlertDescription>{errors.root.message}</AlertDescription>
        </Alert>
      )}
      <InputGroup>
        <InputGroupTextarea
          {...register("message")}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              if (canSend) void submit();
            }
          }}
          placeholder={placeholder}
          autoFocus={autoFocus}
          disabled={isSubmitting}
          aria-invalid={Boolean(errors.message)}
          aria-label="Message"
          className="max-h-80 min-h-11 overflow-y-auto p-3"
        />
        <InputGroupAddon align="block-end">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <ProjectPicker
              projects={projects}
              value={project}
              onChange={onProjectChange}
            />
          </div>
          <AgentPicker agents={agents} value={agent} onChange={onAgentChange} />
          <ModelPicker
            models={models}
            value={model}
            reasoningEffort={reasoningEffort}
            onChange={onModelChange}
          />
          <InputGroupButton
            type="submit"
            variant="default"
            size="icon-sm"
            className="rounded-full"
            disabled={!canSend}
            aria-label="Send message"
          >
            {isSubmitting ? <Spinner /> : <Send />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </form>
  );
}
