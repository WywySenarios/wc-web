import { zodResolver } from "@hookform/resolvers/zod";
import { Send } from "lucide-react";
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
}: {
  onSubmit: (message: string) => Promise<void>;
  disabled?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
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
      <div className="flex items-end gap-2">
        <Textarea
          {...register("message")}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void submit();
            }
          }}
          placeholder={placeholder}
          autoFocus={autoFocus}
          disabled={isSubmitting}
          aria-invalid={Boolean(errors.message)}
          aria-label="Message"
          className="min-h-11"
        />
        <Button
          type="submit"
          size="icon-lg"
          disabled={!canSend}
          aria-label="Send message"
        >
          {isSubmitting ? <Spinner /> : <Send />}
        </Button>
      </div>
    </form>
  );
}
