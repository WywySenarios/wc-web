import { eventConfig } from "@/lib/config";

const EVENT_TIMEOUT_MS = 10_000;

/**
 * Send one run event to the Argo Events webhook.
 */
export async function publishRun(sessionID: string): Promise<void> {
  const { url, token } = eventConfig();
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ session_id: sessionID }),
    signal: AbortSignal.timeout(EVENT_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`event publish failed: HTTP ${response.status}`);
  }
}
