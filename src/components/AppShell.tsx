import type { ReactNode } from "react";

import AppSidebar from "@/components/AppSidebar";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import type { MCPStatus } from "@/lib/mcp";

export default function AppShell({
  defaultOpen,
  currentPath,
  initialServers,
  initialError,
  children,
}: {
  defaultOpen: boolean;
  currentPath: string;
  initialServers: MCPStatus[];
  initialError: string | null;
  children: ReactNode;
}) {
  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <AppSidebar
        currentPath={currentPath}
        initialServers={initialServers}
        initialError={initialError}
      />
      <div className="relative flex w-full min-w-0 flex-1 flex-col bg-background">
        <header className="sticky top-0 z-10 flex h-12 items-center gap-2 border-b bg-background px-4">
          <SidebarTrigger />
        </header>
        {children}
      </div>
    </SidebarProvider>
  );
}
