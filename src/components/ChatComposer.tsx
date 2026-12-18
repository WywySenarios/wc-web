import { zodResolver } from "@hookform/resolvers/zod";
import { Send } from "lucide-react";
import type { ReactNode } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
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
      <div className="w-full rounded-lg border border-input bg-transparent transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30">
        <Textarea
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
          className="max-h-80 min-h-11 resize-none overflow-y-auto border-0 bg-transparent focus-visible:ring-0 dark:bg-transparent"
        />
        <div className="flex items-center gap-2 px-2.5 pb-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {pickers}
          </div>
          {trailingPickers}
          <Button
            type="submit"
            size="icon-lg"
            disabled={!canSend}
            aria-label="Send message"
          >
            {isSubmitting ? <Spinner /> : <Send />}
          </Button>
        </div>
      </div>
    </form>
  );
}
