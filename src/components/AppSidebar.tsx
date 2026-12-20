import { House, LayoutDashboard, LogOut, Plus, Server } from "lucide-react";
import { useEffect, useState } from "react";

import { MCPStatusBadge } from "@/components/MCPStatusBadge";
import PlansPanel from "@/components/PlansPanel";
import ThemeToggle from "@/components/ThemeToggle";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import type { MCPStatus } from "@/lib/mcp";
import type { PlanSummary } from "@/lib/plan-schema";

export default function AppSidebar({
  currentPath,
  initialServers,
  initialError,
  sessionId,
  initialPlans,
  initialPlansError,
}: {
  currentPath: string;
  initialServers: MCPStatus[];
  initialError: string | null;
  sessionId?: string;
  initialPlans: PlanSummary[];
  initialPlansError: string | null;
}) {
  const [servers, setServers] = useState<MCPStatus[]>(initialServers);
  const [loadError, setLoadError] = useState<string | null>(initialError);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut(): Promise<void> {
    setSigningOut(true);
    try {
      const response = await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      if (response.ok) {
        window.location.assign("/login");
        return;
      }
    } catch (err) {
      console.warn("sign out:", err);
    }
    setSigningOut(false);
  }

  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const response = await fetch("/api/mcp", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { servers?: MCPStatus[] };
        if (!Array.isArray(data.servers)) return;
        setServers(data.servers);
        setLoadError(null);
      } catch (err) {
        console.warn("poll mcp:", err);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <Sidebar collapsible="icon" side="left">
      <SidebarHeader>
        <div className="flex h-8 items-center px-2 text-sm font-semibold tracking-tight group-data-[collapsible=icon]:hidden">
          wc
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<a href="/" />}
                  isActive={currentPath === "/"}
                  tooltip="Home"
                >
                  <House />
                  <span>Home</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<a href="/new" />}
                  isActive={currentPath === "/new"}
                  tooltip="New chat"
                >
                  <Plus />
                  <span>New chat</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<a href="/mcp" />}
                  isActive={currentPath === "/mcp"}
                  tooltip="MCP dashboard"
                >
                  <LayoutDashboard />
                  <span>MCP dashboard</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>MCP</SidebarGroupLabel>
          <SidebarGroupContent>
            {loadError ? (
              <p className="wrap-break-word px-2 py-1 text-xs text-destructive group-data-[collapsible=icon]:hidden">
                {loadError}
              </p>
            ) : servers.length === 0 ? (
              <p className="px-2 py-1 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
                No MCP servers configured.
              </p>
            ) : (
              <SidebarMenu>
                {servers.map((server) => {
                  const connected = server.status === "connected";
                  const statusLabel = connected ? "Connected" : "Failed";
                  return (
                    <SidebarMenuItem key={server.server}>
                      <SidebarMenuButton
                        render={<div />}
                        tabIndex={0}
                        tooltip={{
                          children: (
                            <div className="space-y-0.5 text-left">
                              <div className="font-mono">{server.server}</div>
                              <div>
                                {statusLabel} · {server.toolCount} tools ·{" "}
                                {server.durationMs} ms
                              </div>
                              {server.error && (
                                <div className="wrap-break-word">
                                  {server.error}
                                </div>
                              )}
                            </div>
                          ),
                        }}
                      >
                        <Server
                          className={
                            connected ? "text-emerald-500" : "text-destructive"
                          }
                        />
                        <span className="truncate">{server.server}</span>
                        <span className="ml-auto shrink-0 group-data-[collapsible=icon]:hidden">
                          <MCPStatusBadge status={server.status} />
                        </span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            )}
          </SidebarGroupContent>
        </SidebarGroup>

        {sessionId && (
          <PlansPanel
            sessionId={sessionId}
            initialPlans={initialPlans}
            initialError={initialPlansError}
          />
        )}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <ThemeToggle />
          <SidebarMenuItem>
            <SidebarMenuButton
              render={<button type="button" />}
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              tooltip="Sign out"
            >
              <LogOut />
              <span>Sign out</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
