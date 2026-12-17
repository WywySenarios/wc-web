import { FileText } from "lucide-react";
import { useEffect, useState } from "react";

import PlanEditor from "@/components/PlanEditor";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { messageOf } from "@/lib/errors";
import { PLAN_CHANGED_EVENT, type PlanChangedDetail } from "@/lib/plan-events";
import type { PlanDetail, PlanSummary } from "@/lib/plan-schema";

export default function PlansPanel({
  sessionId,
  initialPlans,
  initialError = null,
}: {
  sessionId: string;
  initialPlans: PlanSummary[];
  initialError?: string | null;
}) {
  const [plans, setPlans] = useState<PlanSummary[]>(initialPlans);
  const [listError, setListError] = useState<string | null>(initialError);
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selected, setSelected] = useState<PlanDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    async function loadPlans(): Promise<void> {
      try {
        const response = await fetch(`/api/sessions/${sessionId}/plans`, {
          cache: "no-store",
        });
        const body = (await response.json().catch(() => ({}))) as {
          plans?: PlanSummary[];
          error?: string;
        };
        if (!response.ok) {
          const message = body.error ?? `Request failed (${response.status})`;
          setListError(message);
          console.warn("refresh plans:", message);
          return;
        }
        setListError(null);
        setPlans(body.plans ?? []);
      } catch (err) {
        setListError(messageOf(err));
        console.warn("refresh plans:", err);
      }
    }

    function onPlansChanged(event: Event): void {
      const detail = (event as CustomEvent<PlanChangedDetail>).detail;
      if (!detail || detail.sessionId !== sessionId) return;
      void loadPlans();
    }

    window.addEventListener(PLAN_CHANGED_EVENT, onPlansChanged);
    return () => window.removeEventListener(PLAN_CHANGED_EVENT, onPlansChanged);
  }, [sessionId]);

  async function loadPlan(planId: number): Promise<void> {
    setLoading(true);
    setLoadError(null);
    setSelected(null);
    try {
      const response = await fetch(
        `/api/sessions/${sessionId}/plans/${planId}`,
        { cache: "no-store" },
      );
      const body = (await response.json().catch(() => ({}))) as
        PlanDetail | { error?: string };
      if (!response.ok) {
        setLoadError(
          "error" in body && body.error
            ? body.error
            : `Request failed (${response.status})`,
        );
        return;
      }
      setSelected(body as PlanDetail);
    } catch (err) {
      setLoadError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }

  function openPlan(plan: PlanSummary): void {
    setOpen(true);
    setSelectedId(plan.id);
    void loadPlan(plan.id);
  }

  function handleSaved(updated: PlanDetail): void {
    setSelected(updated);
    setPlans((current) =>
      current.map((plan) =>
        plan.id === updated.id
          ? {
              ...plan,
              name: updated.name,
              title: updated.title,
              description: updated.description,
              revision: updated.revision,
              updatedAt: updated.updatedAt,
            }
          : plan,
      ),
    );
  }

  return (
    <>
      <SidebarGroup>
        <SidebarGroupLabel>Plans</SidebarGroupLabel>
        <SidebarGroupContent>
          {listError ? (
            <p className="wrap-break-word px-2 py-1 text-xs text-destructive group-data-[collapsible=icon]:hidden">
              {listError}
            </p>
          ) : plans.length === 0 ? (
            <p className="px-2 py-1 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
              No plans yet.
            </p>
          ) : (
            <SidebarMenu>
              {plans.map((plan) => (
                <SidebarMenuItem key={plan.id}>
                  <SidebarMenuButton
                    render={
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        onClick={() => openPlan(plan)}
                      />
                    }
                    tooltip={
                      <div className="space-y-0.5 text-left">
                        <div className="font-medium">{plan.title}</div>
                        <div>
                          {plan.type} · #{plan.id} · updated{" "}
                          {new Date(plan.updatedAt).toLocaleString()}
                        </div>
                        {plan.description && <div>{plan.description}</div>}
                        {plan.inherited && <div>Parent plan · read-only</div>}
                      </div>
                    }
                  >
                    <FileText
                      className={
                        plan.inherited ? "text-muted-foreground" : undefined
                      }
                    />
                    <span className="truncate">{plan.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          )}
        </SidebarGroupContent>
      </SidebarGroup>

      <PlanEditor
        key={selected?.id ?? "loading"}
        open={open}
        plan={selected}
        loading={loading}
        error={loadError}
        onClose={() => setOpen(false)}
        onReload={() => {
          if (selectedId !== null) void loadPlan(selectedId);
        }}
        onSaved={handleSaved}
      />
    </>
  );
}
