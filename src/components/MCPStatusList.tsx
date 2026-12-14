import { useEffect, useState } from "react";

import { MCPStatusBadge } from "@/components/MCPStatusBadge";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { MCPStatus } from "@/lib/mcp";

export default function MCPStatusList({
  initial,
  sessionId,
}: {
  initial: MCPStatus[];
  sessionId?: string;
}) {
  const [servers, setServers] = useState<MCPStatus[]>(initial);

  useEffect(() => {
    const endpoint = sessionId
      ? `/api/mcp?session=${encodeURIComponent(sessionId)}`
      : "/api/mcp";
    const timer = setInterval(async () => {
      try {
        const response = await fetch(endpoint, { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { servers: MCPStatus[] };
        setServers(data.servers);
      } catch (err) {
        console.warn("poll mcp:", err);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [sessionId]);

  const connected = servers.filter(
    (server) => server.status === "connected",
  ).length;
  const failed = servers.length - connected;

  return (
    <Card>
      <CardHeader>
        <CardTitle>MCP servers</CardTitle>
        <CardDescription>
          {servers.length === 0
            ? "No MCP discovery has been recorded."
            : `${connected} connected · ${failed} failed`}
        </CardDescription>
      </CardHeader>

      <CardContent>
        {servers.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            The harness records one row per server when a session starts. If
            this stays empty, check that{" "}
            <code className="font-mono">-mcp-config</code> is set.
          </p>
        ) : (
          <ul className="-mx-2 divide-y divide-border">
            {servers.map((server) => (
              <li key={server.server} className="space-y-1 px-2 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm">{server.server}</span>
                  <MCPStatusBadge status={server.status} />
                  <Badge variant="outline">{server.transport}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {server.toolCount} tools · {server.durationMs} ms
                  </span>
                  {!sessionId && (
                    <a
                      href={`/sessions/${server.sessionId}`}
                      className="ml-auto font-mono text-xs text-muted-foreground hover:text-foreground"
                    >
                      {server.sessionId}
                    </a>
                  )}
                </div>
                <p className="break-all font-mono text-xs text-muted-foreground">
                  {server.url}
                </p>
                {server.tools.length > 0 && (
                  <p className="wrap-break-word font-mono text-xs text-muted-foreground">
                    {server.tools.join(" · ")}
                  </p>
                )}
                {server.error && (
                  <p className="wrap-break-word text-xs text-destructive">
                    {server.error}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Last seen {new Date(server.updatedAt).toLocaleString()}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
