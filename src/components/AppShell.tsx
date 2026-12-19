import type { ReactNode } from "react";
import { cn } from "cn";

import AppSidebar from "@/components/AppSidebar";
import SessionName from "@/components/SessionName";
import { StatusBadge } from "@/components/StatusBadge";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import type { MCPStatus } from "@/lib/mcp";
import type { PlanSummary } from "@/lib/plan-schema";
import type { RunStatus } from "@/lib/types";

export default function AppShell({
  defaultOpen,
  currentPath,
  initialServers,
  initialError,
  barSessionId,
  barInitialName,
  barStatus,
  barMeta,
  barParentSessionId,
  plans,
  plansError,
  fill = false,
  children,
}: {
  defaultOpen: boolean;
  currentPath: string;
  initialServers: MCPStatus[];
  initialError: string | null;
  barSessionId?: string;
  barInitialName?: string;
  barStatus?: RunStatus;
  barMeta?: string;
  barParentSessionId?: string;
  plans?: PlanSummary[];
  plansError?: string | null;
  fill?: boolean;
  children: ReactNode;
}) {
  const hasBar = barSessionId !== undefined && barStatus !== undefined;
  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <AppSidebar
        currentPath={currentPath}
        initialServers={initialServers}
        initialError={initialError}
        sessionId={barSessionId}
        initialPlans={plans ?? []}
        initialPlansError={plansError ?? null}
      />
      <div
        className={cn(
          "relative flex w-full min-w-0 flex-1 flex-col bg-background",
          fill && "h-svh min-h-0 overflow-hidden",
        )}
      >
        <header className="sticky top-0 z-10 flex min-h-22 items-center gap-2 border-b bg-background px-4 py-2">
          <SidebarTrigger />
          {hasBar ? (
            <>
              <div className="flex min-w-0 flex-1 flex-col items-center gap-0.5 text-center">
                <div className="flex min-w-0 max-w-full items-center justify-center gap-2">
                  <SessionName
                    id={barSessionId}
                    initialName={barInitialName}
                    variant="bar"
                  />
                  <StatusBadge status={barStatus} />
                </div>
                {barMeta && (
                  <p
                    className="max-w-full truncate text-xs text-muted-foreground"
                    title={barMeta}
                  >
                    {barMeta}
                  </p>
                )}
                {barParentSessionId && (
                  <a
                    href={`/sessions/${barParentSessionId}`}
                    className="max-w-full truncate text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    title={`↳ subagent of ${barParentSessionId}`}
                  >
                    ↳ subagent of {barParentSessionId}
                  </a>
                )}
              </div>
              <div aria-hidden="true" className="size-7 shrink-0" />
            </>
          ) : (
            <div className="flex-1" />
          )}
        </header>
        {children}
      </div>
    </SidebarProvider>
  );
}
