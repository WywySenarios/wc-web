import { useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { MAX_NAME_LENGTH, nameSchema } from "@/lib/name";

export default function SessionName({
  id,
  initialName,
}: {
  id: string;
  initialName?: string;
}) {
  const [name, setName] = useState(initialName);
  const [value, setValue] = useState(initialName ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function commit(): Promise<void> {
    if (saving || value === (name ?? "")) return;
    const parsed = nameSchema.safeParse(value);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "invalid name");
      return;
    }
    if (parsed.data === name) {
      setValue(parsed.data);
      setError(null);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const response = await fetch(`/api/sessions/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: parsed.data }),
        keepalive: true,
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(data.error ?? `Request failed (${response.status})`);
      }
      const data = (await response.json()) as { name: string };
      setName(data.name);
      setValue(data.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-w-0 flex-1 space-y-1">
      <textarea
        rows={1}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => {
          void commit();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            void commit();
          }
        }}
        placeholder={id}
        maxLength={MAX_NAME_LENGTH}
        aria-label="Conversation name"
        aria-invalid={Boolean(error)}
        disabled={saving}
        className={`field-sizing-content block w-full resize-none overflow-hidden rounded-md border border-transparent bg-transparent px-1 py-0.5 -mx-1 text-lg outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-input focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60 ${
          name ? "" : "font-mono"
        }`}
      />
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
