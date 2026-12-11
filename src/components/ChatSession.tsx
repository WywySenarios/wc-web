import { useEffect, useMemo, useState } from "react";

import ChatComposer from "@/components/ChatComposer";
import Transcript from "@/components/Transcript";
import { isActive } from "@/lib/status";
import { buildEntries } from "@/lib/transcript";
import type { HarnessEvent, RunStatus } from "@/lib/types";

export default function ChatSession({
  id,
  initialStatus,
}: {
  id: string;
  initialStatus: RunStatus;
}) {
  const [events, setEvents] = useState<HarnessEvent[]>([]);
  const [status, setStatus] = useState<RunStatus>(initialStatus);
  const [streamError, setStreamError] = useState<string | null>(null);

  useEffect(() => {
    const es = new EventSource(`/api/sessions/${id}/events`);
    let firstOpen = true;

    es.onopen = () => {
      setStreamError(null);
      if (firstOpen) {
        firstOpen = false;
        return;
      }
      // A reconnect replays the feed from the start.
      setEvents([]);
    };

    es.onmessage = (message) => {
      try {
        const event = JSON.parse(message.data) as HarnessEvent;
        setEvents((current) => [...current, event]);
        if (event.type === "user_message") {
          setStreamError(null);
          setStatus((current) => (isActive(current) ? current : "pending"));
        }
        if (event.type === "turn_end") {
          setStatus(event.reason === "answer" ? "idle" : "failure");
        }
        if (event.type === "error") setStreamError(event.message);
      } catch (err) {
        console.warn("malformed event frame:", err);
      }
    };

    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED) {
        setStreamError("Stream closed");
      }
    };

    return () => es.close();
  }, [id]);

  const entries = useMemo(() => buildEntries(events), [events]);

  async function send(message: string): Promise<void> {
    const response = await fetch(`/api/sessions/${id}/messages`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message }),
    });
    if (!response.ok) {
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      throw new Error(data.error ?? `Request failed (${response.status})`);
    }
    setStatus("pending");
  }

  return (
    <div className="space-y-6">
      <Transcript entries={entries} status={status} streamError={streamError} />
      <ChatComposer
        onSubmit={send}
        disabled={isActive(status)}
        placeholder="Message the agent…"
      />
    </div>
  );
}
