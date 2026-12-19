import { zodResolver } from "@hookform/resolvers/zod";
import { Send } from "lucide-react";
import type { ReactNode } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { messageTextSchema } from "@/lib/message";

const composerSchema = z.object({ message: messageTextSchema });

type ComposerValues = z.infer<typeof composerSchema>;

export default function ChatComposer({
  onSubmit,
  disabled = false,
  placeholder = "Send a message…",
  autoFocus = false,
  pickers,
  trailingPickers,
}: {
  onSubmit: (message: string) => Promise<void>;
  disabled?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  pickers?: ReactNode;
  trailingPickers?: ReactNode;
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
            {pickers}
          </div>
          {trailingPickers}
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
