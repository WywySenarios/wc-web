import { Badge } from "@/components/ui/badge";
import type { MCPState } from "@/lib/mcp";

export function MCPStatusBadge({ status }: { status: MCPState }) {
  if (status === "connected") {
    return (
      <Badge
        variant="secondary"
        className="border-emerald-500/50 text-emerald-400"
      >
        Connected
      </Badge>
    );
  }
  return <Badge variant="destructive">Failed</Badge>;
}
