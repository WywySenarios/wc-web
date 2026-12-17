import { XIcon } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ZodError } from "zod";
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { messageOf } from "@/lib/errors";
import {
  parsePlanData,
  type PlanData,
  type PlanDetail,
} from "@/lib/plan-schema";
import { renderPlan } from "@/lib/plan-templates";

const PlanJsonEditor = lazy(() => import("@/components/PlanJsonEditor"));

interface DraftState {
  parsed: PlanData | null;
  markdown: string | null;
  error: string | null;
}

function splitFrontmatter(markdown: string): {
  frontmatter: string | null;
  body: string;
} {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(markdown);
  if (!match) return { frontmatter: null, body: markdown };
  return {
    frontmatter: match[1] ?? "",
    body: markdown.slice(match[0].length),
  };
}

function draftError(err: unknown): string {
  if (err instanceof ZodError) {
    const issues = err.issues.slice(0, 3).map((issue) => {
      const path = issue.path.join(".");
      return path ? `${path}: ${issue.message}` : issue.message;
    });
    return issues.join("; ");
  }
  return messageOf(err);
}

function parseDraft(plan: PlanDetail | null, draft: string): DraftState {
  if (!plan) return { parsed: null, markdown: null, error: null };
  let value: unknown;
  try {
    value = JSON.parse(draft);
  } catch (err) {
    return {
      parsed: null,
      markdown: null,
      error: `Invalid JSON: ${messageOf(err)}`,
    };
  }
  try {
    const parsed = parsePlanData(plan.type, value);
    return {
      parsed,
      markdown: renderPlan(plan.type, parsed, plan.createdAt, plan.updatedAt),
      error: null,
    };
  } catch (err) {
    return { parsed: null, markdown: null, error: draftError(err) };
  }
}

export default function PlanEditor({
  open,
  plan,
  loading,
  error,
  onClose,
  onReload,
  onSaved,
}: {
  open: boolean;
  plan: PlanDetail | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onReload: () => void;
  onSaved: (plan: PlanDetail) => void;
}) {
  const initialJson = useMemo(
    () => (plan ? JSON.stringify(plan.data, null, 2) : ""),
    [plan],
  );
  const [draft, setDraft] = useState(initialJson);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(initialJson);
    setSaveError(null);
    setSaving(false);
  }, [initialJson]);

  const preview = useMemo(() => parseDraft(plan, draft), [plan, draft]);
  const previewParts = useMemo(
    () => (preview.markdown ? splitFrontmatter(preview.markdown) : null),
    [preview.markdown],
  );
  const readOnly = Boolean(plan?.inherited);
  const dirty = plan !== null && draft !== initialJson;

  async function save(): Promise<void> {
    if (!plan || !preview.parsed || readOnly || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const response = await fetch(
        `/api/sessions/${plan.sessionId}/plans/${plan.id}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            data: preview.parsed,
            revision: plan.revision,
          }),
        },
      );
      const body = (await response.json().catch(() => ({}))) as
        PlanDetail | { error?: string };
      if (!response.ok) {
        const message =
          "error" in body && body.error
            ? body.error
            : `Request failed (${response.status})`;
        setSaveError(message);
        return;
      }
      onSaved(body as PlanDetail);
    } catch (err) {
      setSaveError(messageOf(err));
    } finally {
      setSaving(false);
    }
  }

  const canSave =
    plan !== null &&
    !readOnly &&
    dirty &&
    !saving &&
    preview.parsed !== null &&
    preview.error === null;

  return (
    <SheetPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <SheetPrimitive.Portal>
        <SheetPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/30 backdrop-blur-xs" />
        <SheetPrimitive.Popup className="fixed top-1/2 left-1/2 z-50 flex h-[min(90vh,56rem)] w-[min(96vw,82rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border bg-popover text-sm text-popover-foreground shadow-2xl outline-none">
          <div className="flex items-start gap-3 border-b p-4 pr-12">
            <div className="min-w-0 flex-1 space-y-1">
              <SheetPrimitive.Title className="truncate text-base font-medium">
                {plan?.title ?? "Plan"}
              </SheetPrimitive.Title>
              <SheetPrimitive.Description className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {plan ? (
                  <>
                    <span>{plan.name}</span>
                    <Badge variant="outline">{plan.type}</Badge>
                    <span>revision {plan.revision}</span>
                    {plan.inherited && (
                      <Badge variant="secondary">parent plan · read-only</Badge>
                    )}
                  </>
                ) : (
                  "Loading plan…"
                )}
              </SheetPrimitive.Description>
            </div>
          </div>

          <SheetPrimitive.Close
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="absolute top-3 right-3"
              />
            }
          >
            <XIcon />
            <span className="sr-only">Close plan editor</span>
          </SheetPrimitive.Close>

          {loading && !plan ? (
            <div className="flex flex-1 flex-col gap-3 p-4">
              <Skeleton className="h-6 w-1/3" />
              <Skeleton className="h-full min-h-64 w-full" />
            </div>
          ) : error ? (
            <div className="space-y-3 p-4">
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
              <Button variant="outline" onClick={onReload}>
                Reload
              </Button>
            </div>
          ) : plan ? (
            <>
              <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-2 divide-y overflow-hidden lg:grid-cols-2 lg:grid-rows-1 lg:divide-x lg:divide-y-0">
                <div className="flex min-h-0 flex-col">
                  <div className="flex items-center justify-between border-b px-4 py-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      Plan JSON
                    </span>
                    {readOnly && (
                      <span className="text-xs text-muted-foreground">
                        Read-only
                      </span>
                    )}
                  </div>
                  <div className="min-h-0 flex-1 overflow-hidden">
                    <Suspense
                      fallback={
                        <div className="flex h-full min-h-64 items-center justify-center text-muted-foreground">
                          <Spinner />
                        </div>
                      }
                    >
                      <PlanJsonEditor
                        value={draft}
                        onChange={setDraft}
                        readOnly={readOnly}
                      />
                    </Suspense>
                  </div>
                </div>

                <div className="flex min-h-0 flex-col">
                  <div className="border-b px-4 py-2 text-xs font-medium text-muted-foreground">
                    Markdown preview
                  </div>
                  <div className="min-h-0 flex-1 overflow-auto p-4">
                    {preview.error ? (
                      <Alert variant="destructive">
                        <AlertDescription>{preview.error}</AlertDescription>
                      </Alert>
                    ) : previewParts ? (
                      <>
                        {previewParts.frontmatter !== null && (
                          <pre className="wrap-break-word mb-4 rounded-md bg-muted/50 px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre-wrap text-muted-foreground">
                            {previewParts.frontmatter}
                          </pre>
                        )}
                        <div className="plan-preview">
                          <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml>
                            {previewParts.body}
                          </ReactMarkdown>
                        </div>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t p-3">
                <div className="min-w-0 flex-1 text-xs text-muted-foreground">
                  {saveError ? (
                    <span className="text-destructive" role="alert">
                      {saveError}
                    </span>
                  ) : readOnly ? (
                    "This plan belongs to the parent session and cannot be edited here."
                  ) : dirty ? (
                    "Unsaved changes."
                  ) : (
                    "No unsaved changes."
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {saveError && (
                    <Button variant="outline" onClick={onReload}>
                      Reload
                    </Button>
                  )}
                  {!readOnly && (
                    <Button onClick={() => void save()} disabled={!canSave}>
                      {saving ? <Spinner /> : null}
                      Save plan
                    </Button>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="p-4 text-sm text-muted-foreground">
              Select a plan to open it.
            </div>
          )}
        </SheetPrimitive.Popup>
      </SheetPrimitive.Portal>
    </SheetPrimitive.Root>
  );
}
