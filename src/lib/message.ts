import { z } from "zod";

export const MAX_MESSAGE_LENGTH = 8000;

export const messageBodySchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "message is required")
    .max(
      MAX_MESSAGE_LENGTH,
      `message must be at most ${MAX_MESSAGE_LENGTH} characters`,
    ),
});

export type MessageBody = z.infer<typeof messageBodySchema>;

/** Parse a message request body. May throw ZodError. */
export function parseMessageBody(input: unknown): MessageBody {
  return messageBodySchema.parse(input);
}
