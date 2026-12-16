import { z } from "zod";

export const MAX_NAME_LENGTH = 100;

/** Trimmed, non-empty conversation name. */
export const nameSchema = z
  .string()
  .trim()
  .min(1, "name is required")
  .max(MAX_NAME_LENGTH, `name must be at most ${MAX_NAME_LENGTH} characters`);

export const renameBodySchema = z.object({ name: nameSchema });

export type RenameBody = z.infer<typeof renameBodySchema>;

/** Parse a rename request body. May throw ZodError. */
export function parseRenameBody(input: unknown): RenameBody {
  return renameBodySchema.parse(input);
}
