import { z } from "zod";

export const MAX_MESSAGE_LENGTH = 8000;
export const MAX_AGENT_LENGTH = 63;
export const MAX_PROJECT_LENGTH = 63;
export const MAX_MODEL_LENGTH = 255;
export const MAX_REASONING_EFFORT_LENGTH = 32;

/** Field schema for a single message, shared by the API and the composer. */
export const messageTextSchema = z
  .string()
  .trim()
  .min(1, "message is required")
  .max(
    MAX_MESSAGE_LENGTH,
    `message must be at most ${MAX_MESSAGE_LENGTH} characters`,
  );

const agentField = z
  .string()
  .trim()
  .min(1, "agent is required")
  .max(
    MAX_AGENT_LENGTH,
    `agent must be at most ${MAX_AGENT_LENGTH} characters`,
  );

const projectField = z
  .string()
  .trim()
  .min(1, "project is required")
  .max(
    MAX_PROJECT_LENGTH,
    `project must be at most ${MAX_PROJECT_LENGTH} characters`,
  );

const modelField = z
  .string()
  .trim()
  .min(1, "model is required")
  .max(
    MAX_MODEL_LENGTH,
    `model must be at most ${MAX_MODEL_LENGTH} characters`,
  );

const reasoningEffortField = z
  .string()
  .trim()
  .min(1, "reasoning_effort must not be empty")
  .max(
    MAX_REASONING_EFFORT_LENGTH,
    `reasoning_effort must be at most ${MAX_REASONING_EFFORT_LENGTH} characters`,
  )
  .optional();

export const messageBodySchema = z.object({
  message: messageTextSchema,
  agent: agentField,
  project: projectField,
  model: modelField,
  reasoning_effort: reasoningEffortField,
});

export type MessageBody = z.infer<typeof messageBodySchema>;

/** Parse a message request body. May throw ZodError. */
export function parseMessageBody(input: unknown): MessageBody {
  return messageBodySchema.parse(input);
}
