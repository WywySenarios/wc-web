import ChatComposer from "@/components/ChatComposer";

export default function NewChat() {
  async function create(message: string): Promise<void> {
    const response = await fetch("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      id?: string;
      error?: string;
    };
    if (response.status !== 202 || !data.id) {
      throw new Error(data.error ?? `Request failed (${response.status})`);
    }
    window.location.assign(`/sessions/${data.id}`);
  }

  return (
    <ChatComposer
      onSubmit={create}
      autoFocus
      placeholder="What should the agent do?"
    />
  );
}
