import { Send } from "lucide-react";
import { useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";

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
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(): Promise<void> {
    const message = text.trim();
    if (message === "" || busy || disabled) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(message);
      setText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="flex items-end gap-2">
        <Textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void submit();
            }
          }}
          placeholder={placeholder}
          autoFocus={autoFocus}
          disabled={busy}
          aria-label="Message"
          className="min-h-11"
        />
        <Button
          type="submit"
          size="icon-lg"
          disabled={busy || disabled || text.trim() === ""}
          aria-label="Send message"
        >
          {busy ? <Spinner /> : <Send />}
        </Button>
      </div>
    </form>
  );
}
