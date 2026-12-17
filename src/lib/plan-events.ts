import type { HarnessEvent } from "@/lib/types";

export const PLAN_CHANGED_EVENT = "wc:plans-changed";

export interface PlanChangedDetail {
  sessionId: string;
}

/** Whether event is a finished create-plan or edit-plan tool call. */
export function isPlanToolResult(event: HarnessEvent): boolean {
  return (
    event.type === "tool_result" &&
    (event.name === "create-plan" || event.name === "edit-plan")
  );
}

/** Tell the open session page to refetch its plans list. */
export function emitPlanChanged(sessionId: string): void {
  window.dispatchEvent(
    new CustomEvent<PlanChangedDetail>(PLAN_CHANGED_EVENT, {
      detail: { sessionId },
    }),
  );
}
