import { cn } from "cn";
import { Check, ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  PreviewCard,
  PreviewCardContent,
  PreviewCardTrigger,
} from "@/components/ui/preview-card";
import { filterModels } from "@/lib/model-search";
import type { ModelInfo } from "@/lib/providers";

export default function ModelPicker({
  models,
  value,
  reasoningEffort,
  onChange,
}: {
  models: ModelInfo[];
  value: string;
  reasoningEffort: string;
  onChange: (model: string, reasoningEffort?: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = models.find((model) => model.id === value);
  const filteredModels = filterModels(models, query);
  const searching = query.trim() !== "";

  function selectModel(modelId: string, effort?: string): void {
    onChange(modelId, effort);
    setOpen(false);
    setQuery("");
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        if (!next && details.reason === "outside-press") {
          const target = details.event.target;
          if (
            target instanceof Element &&
            target.closest("[data-effort-popup]")
          ) {
            details.cancel();
            return;
          }
        }
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger
        type="button"
        aria-label="Select model"
        className={cn(
          buttonVariants({ variant: "ghost", size: "sm" }),
          "max-w-64 min-w-0 justify-start",
        )}
      >
        <span
          className={cn(
            "truncate",
            selected === undefined && "text-muted-foreground",
          )}
        >
          {selected?.name ?? "No model selected"}
        </span>
        {selected && (
          <span className="shrink-0 text-xs text-muted-foreground">
            {selected.provider}
          </span>
        )}
        {selected && reasoningEffort !== "" && (
          <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
            {reasoningEffort}
          </span>
        )}
        <ChevronDown
          aria-hidden="true"
          className="ml-auto size-3.5 shrink-0 text-muted-foreground"
        />
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        className="w-80 max-w-[calc(100vw-2rem)] p-1"
      >
        <div className="sticky top-0 z-10 bg-popover pb-1">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              aria-label="Search models"
              placeholder="Search by model id or name"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoFocus
              autoComplete="off"
              spellCheck={false}
              className="h-8 pr-7 pl-7"
            />
            {query !== "" && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery("")}
                className="absolute top-1/2 right-1.5 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            )}
          </div>
        </div>
        <div
          role="listbox"
          aria-label="Models"
          className="max-h-72 overflow-y-auto"
        >
          {!searching && (
            <button
              type="button"
              role="option"
              aria-selected={value === ""}
              onClick={() => selectModel("")}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted",
                value === "" && "bg-muted/60",
              )}
            >
              <span className="text-muted-foreground">No model selected</span>
              {value === "" && <Check className="size-4 shrink-0" />}
            </button>
          )}
          {models.length === 0 ? (
            <p className="px-2 py-3 text-center text-sm text-muted-foreground">
              No models available
            </p>
          ) : filteredModels.length === 0 ? (
            <p className="px-2 py-3 text-center text-sm text-muted-foreground">
              No matching models
            </p>
          ) : (
            filteredModels.map((model) => {
              const selectedModel = model.id === value;
              const selectedEffort = selectedModel ? reasoningEffort : "";
              return (
                <div
                  key={model.id}
                  className={cn(
                    "flex items-center gap-1 rounded-md",
                    selectedModel && "bg-muted/60",
                  )}
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={selectedModel}
                    onClick={() => selectModel(model.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                  >
                    <span className="truncate">{model.name}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                      {model.provider}
                    </span>
                    {selectedModel && <Check className="size-4 shrink-0" />}
                  </button>
                  <PreviewCard>
                    <PreviewCardTrigger
                      render={<button type="button" />}
                      delay={100}
                      closeDelay={250}
                      aria-label={`Reasoning efforts for ${model.name}`}
                      className={cn(
                        "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                        selectedEffort !== "" && "text-foreground",
                      )}
                    >
                      <SlidersHorizontal
                        aria-hidden="true"
                        className="size-3.5"
                      />
                    </PreviewCardTrigger>
                    <PreviewCardContent
                      data-effort-popup=""
                      side="right"
                      align="start"
                      className="w-56 p-2"
                    >
                      <div className="mb-1 px-1 text-xs font-medium text-muted-foreground">
                        Reasoning effort
                      </div>
                      {model.reasoningEfforts.length === 0 ? (
                        <p className="px-1 py-1 text-xs text-muted-foreground">
                          No reasoning efforts available
                        </p>
                      ) : (
                        <div className="flex flex-col gap-0.5">
                          {model.reasoningEfforts.map((effort) => {
                            const selectedEffortOption =
                              selectedEffort === effort;
                            return (
                              <button
                                key={effort}
                                type="button"
                                onClick={() => selectModel(model.id, effort)}
                                className={cn(
                                  "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-xs hover:bg-muted",
                                  selectedEffortOption &&
                                    "bg-muted font-medium",
                                )}
                              >
                                <span>{effort}</span>
                                {selectedEffortOption && (
                                  <Check className="size-3.5 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </PreviewCardContent>
                  </PreviewCard>
                </div>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
