import { Badge } from "@/components/ui/badge";
import type { RunStatus } from "@/lib/types";

const labels: Record<RunStatus, string> = {
  pending: "Pending",
  active: "Active",
  idle: "Idle",
  failure: "Failed",
  unknown: "Unknown",
};

const variants: Record<
  RunStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  pending: "outline",
  active: "default",
  idle: "secondary",
  failure: "destructive",
  unknown: "outline",
};

const classes: Record<RunStatus, string> = {
  pending: "",
  active: "",
  idle: "border-emerald-500/50 text-emerald-400",
  failure: "",
  unknown: "",
};

export function StatusBadge({ status }: { status: RunStatus }) {
  return (
    <Badge variant={variants[status]} className={classes[status]}>
      {labels[status]}
    </Badge>
  );
}
