import type {
  PlanData,
  PlanType,
  QuickPlanData,
  StrategistCrossPlanData,
  StrategistPlanData,
  StrategistSinglePlanData,
  TddPlanData,
} from "@/lib/plan-schema";

const YAML_PLAIN_RE = /^[A-Za-z0-9][A-Za-z0-9 _./()-]*$/;

function yamlScalar(value: string): string {
  if (YAML_PLAIN_RE.test(value)) return value;
  const escaped = value
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"')
    .replaceAll("\n", "\\n")
    .replaceAll("\r", "\\r")
    .replaceAll("\t", "\\t");
  return `"${escaped}"`;
}

function yamlList(name: string, items: string[]): string {
  if (items.length === 0) return `${name}: []`;
  return `${name}:\n${items.map((item) => `  - ${yamlScalar(item)}`).join("\n")}`;
}

function continuation(value: string): string {
  return value.replaceAll("\n", "\n  ");
}

function bullets(items: string[]): string {
  if (items.length === 0) return "None.\n";
  return items.map((item) => `- ${continuation(item)}\n`).join("");
}

function checkboxes(items: string[]): string {
  if (items.length === 0) return "- [x] None.\n";
  return items.map((item) => `- [ ] ${continuation(item)}\n`).join("");
}

function quickSteps(steps: QuickPlanData["steps"]): string {
  if (steps.length === 0) return "None.\n";
  return (
    steps
      .map((step, index) => {
        const details = (step.details ?? [])
          .map((detail) => `\n   - ${continuation(detail)}`)
          .join("");
        return `${index + 1}. ${step.action}${details}`;
      })
      .join("\n\n") + "\n"
  );
}

function quickFiles(files: QuickPlanData["files"]): string {
  if (files.length === 0) return "None.\n";
  return files
    .map((file) => `- \`${file.path}\` — ${continuation(file.change)}\n`)
    .join("");
}

function tddCycles(cycles: TddPlanData["cycles"]): string {
  if (cycles.length === 0) return "None.\n";
  return (
    cycles
      .map((cycle) => {
        let block = `### ${cycle.title} [${cycle.mode}]\n\n${cycle.description}`;
        if (cycle.properties.length > 0) {
          block +=
            "\n\n" +
            cycle.properties
              .map((property, index) => {
                const tests = property.tests
                  .map(
                    (test) =>
                      `\n   - \`${test.file}\`: ${continuation(test.assertion)}`,
                  )
                  .join("");
                return `${index + 1}. ${property.description}${tests}`;
              })
              .join("\n");
        }
        return block;
      })
      .join("\n\n") + "\n"
  );
}

function locations(values: string[]): string {
  if (values.length === 0) return "—";
  return values.map(continuation).join(", ");
}

function strategistSteps(steps: StrategistSinglePlanData["steps"]): string {
  if (steps.length === 0) return "None.\n";
  return (
    steps
      .map((step, index) => {
        let block = `${index + 1}. ${step.action}\n   - **Locations:** ${locations(step.locations)}`;
        if (step.pattern) {
          block += `\n   - **Pattern:** ${continuation(step.pattern)}`;
        }
        return block;
      })
      .join("\n\n") + "\n"
  );
}

function cell(value: string): string {
  return value
    .replaceAll("\r\n", " ")
    .replaceAll("\n", " ")
    .replaceAll("\r", " ")
    .replaceAll("|", "\\|");
}

function cellOrDash(value: string | undefined): string {
  if (!value || value.trim() === "") return "—";
  return cell(value);
}

function timelineTable(rows: StrategistCrossPlanData["timeline"]): string {
  if (rows.length === 0) return "None.\n";
  const header =
    "| Phase | Estimated duration | Deadline | Dependencies |\n" +
    "| ----- | ------------------ | -------- | ------------ |\n";
  return (
    header +
    rows
      .map(
        (row) =>
          `| ${cell(row.phase)} | ${cell(row.duration)} | ${cellOrDash(row.deadline)} | ${cellOrDash(row.dependencies)} |\n`,
      )
      .join("")
  );
}

function phasesSection(phases: StrategistCrossPlanData["phases"]): string {
  if (phases.length === 0) return "None.\n";
  return (
    phases
      .map((phase, index) => {
        let block = `### Phase ${index + 1}: ${phase.title} [${phase.mode}]\n\n${phase.description}\n\n**Actions:**\n\n`;
        if (phase.actions.length === 0) {
          block += "None.\n";
        } else {
          block += phase.actions
            .map(
              (action, actionIndex) =>
                `${actionIndex + 1}. ${action.action}\n   - **Locations:** ${locations(action.locations)}\n   - **Pattern:** ${continuation(action.pattern)}\n`,
            )
            .join("");
        }
        block += `\n**Validation:**\n\n${bullets(phase.validation)}`;
        block += `\n**Rollback:**\n\n${bullets(phase.rollback)}`;
        return block.replace(/\n+$/, "");
      })
      .join("\n\n") + "\n"
  );
}

function riskTable(risks: StrategistCrossPlanData["risks"]): string {
  if (risks.length === 0) return "None.\n";
  const header =
    "| # | Risk | Likelihood | Impact | Mitigation |\n" +
    "| - | ---- | ---------- | ------ | ---------- |\n";
  return (
    header +
    risks
      .map(
        (risk, index) =>
          `| ${index + 1} | ${cell(risk.risk)} | ${cell(risk.likelihood)} | ${cell(risk.impact)} | ${cell(risk.mitigation)} |\n`,
      )
      .join("")
  );
}

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().replace(/\.\d+Z$/, "Z");
}

function renderQuick(
  plan: QuickPlanData,
  created: string,
  updated: string,
): string {
  return `---
name: ${yamlScalar(plan.name)}
type: quick
scope: ${yamlScalar(plan.scope)}
desc: ${yamlScalar(plan.desc)}
created: ${created}
last_updated: ${updated}
---

# ${plan.title}

> Ephemeral: delete this file when the task completes. The durable record is the code and the edit report.

## Goal

${plan.goal}

## Steps

${quickSteps(plan.steps)}
## Files affected

${quickFiles(plan.files)}
## Verification

${bullets(plan.verification)}`;
}

function renderTdd(
  plan: TddPlanData,
  created: string,
  updated: string,
): string {
  return `---
name: ${yamlScalar(plan.name)}
desc: ${yamlScalar(plan.desc)}
cycle_count: ${plan.cycles.length}
cycle_budget: ${plan.cycle_budget}
${yamlList("prerequisites", plan.prerequisites)}
created: ${created}
last_updated: ${updated}
---

# ${plan.title}

## Overview

${plan.overview}

## Non-Goals

${bullets(plan.non_goals)}
## Cycles

${tddCycles(plan.cycles)}
## Risks & Concessions

${bullets(plan.risks)}
## Architecture

${plan.architecture}`;
}

function renderStrategistSingle(
  type: PlanType,
  plan: StrategistSinglePlanData,
  created: string,
  updated: string,
): string {
  return `---
name: ${yamlScalar(plan.name)}
type: ${type}
scope: single-repo
desc: ${yamlScalar(plan.desc)}
phases: 1
phase_budget: ${plan.phase_budget}
artifact_budget: ${plan.artifact_budget}
${yamlList("prerequisites", plan.prerequisites)}
rollback: ${yamlScalar(plan.rollback)}
created: ${created}
last_updated: ${updated}
---

# ${plan.title}

## Current State

${plan.current_state}

## Target State

${plan.target_state}

## Non-Goals

${bullets(plan.non_goals)}
## Steps

${strategistSteps(plan.steps)}
## Validation

${bullets(plan.validation)}
## Rollback

${plan.rollback_plan}`;
}

function renderStrategistCross(
  type: PlanType,
  plan: StrategistCrossPlanData,
  created: string,
  updated: string,
): string {
  return `---
name: ${yamlScalar(plan.name)}
type: ${type}
scope: cross-repo
desc: ${yamlScalar(plan.desc)}
phases: ${plan.phases.length}
phase_budget: ${plan.phase_budget}
artifact_budget: ${plan.artifact_budget}
${yamlList("prerequisites", plan.prerequisites)}
rollback: ${yamlScalar(plan.rollback)}
created: ${created}
last_updated: ${updated}
---

# ${plan.title}

## Current State

${plan.current_state}

## Target State

${plan.target_state}

## Non-Goals

${bullets(plan.non_goals)}
## Strategy

${plan.strategy}

## Timeline

${timelineTable(plan.timeline)}
## Phases

${phasesSection(plan.phases)}
## End-State Artifact Cleanup

**Remove:**

${checkboxes(plan.cleanup.remove)}
**Verify:**

${checkboxes(plan.cleanup.verify)}
## Validation & Sign-off

${bullets(plan.validation_signoff)}
## Risks & Mitigations

${riskTable(plan.risks)}
## Rollback Plan

${plan.rollback_plan}

## Appendix

${plan.appendix}`;
}

/** Render validated plan data to the Markdown for its type. */
export function renderPlan(
  type: PlanType,
  data: PlanData,
  createdAt: string,
  updatedAt: string,
): string {
  const created = formatTimestamp(createdAt);
  const updated = formatTimestamp(updatedAt);
  let markdown: string;
  switch (type) {
    case "quick":
      markdown = renderQuick(data as QuickPlanData, created, updated);
      break;
    case "tdd":
      markdown = renderTdd(data as TddPlanData, created, updated);
      break;
    case "migration":
    case "policy":
    case "config": {
      const plan = data as StrategistPlanData;
      switch (plan.scope) {
        case "single-repo":
          markdown = renderStrategistSingle(type, plan, created, updated);
          break;
        case "cross-repo":
          markdown = renderStrategistCross(type, plan, created, updated);
          break;
        default:
          throw new Error(
            `unsupported plan scope: ${String((plan as { scope?: unknown }).scope)}`,
          );
      }
      break;
    }
    default:
      throw new Error(`unsupported plan type: ${String(type)}`);
  }
  return markdown.replace(/\n+$/, "") + "\n";
}
