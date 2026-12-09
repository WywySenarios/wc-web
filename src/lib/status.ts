import type { RunStatus } from "@/lib/types";

export function isActive(status: RunStatus): boolean {
  return status === "pending" || status === "active";
}

export function isTerminal(status: RunStatus): boolean {
  return !isActive(status);
}
