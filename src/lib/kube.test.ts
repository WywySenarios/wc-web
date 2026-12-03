import type * as k8s from "@kubernetes/client-node";
import { describe, expect, it } from "vitest";

import { withSessionArg } from "@/lib/kube";

const realArgs = [
  "-fuse-socket",
  "/dev/wc/control/wc-fuse.sock",
  "-fuse-project",
  "/home/eric/src/wc/fuse-test-project",
  "-events",
  "jsonl",
  "/workspace",
];

function job(containers: Array<{ name: string; args?: string[] }>): k8s.V1Job {
  return {
    spec: { template: { spec: { containers } } },
  } as unknown as k8s.V1Job;
}

describe("withSessionArg", () => {
  it("injects -session before the workspace argument", () => {
    const input = job([{ name: "wc-harness", args: [...realArgs] }]);
    const output = withSessionArg(input, "ex-session");
    const args = output.spec?.template.spec?.containers?.[0]?.args ?? [];

    expect(args).toEqual(["-session", "ex-session", ...realArgs]);
    expect(args.indexOf("-session")).toBeLessThan(args.indexOf("/workspace"));
  });

  it("replaces an existing -session pair and moves it before the workspace", () => {
    const input = job([
      { name: "wc-harness", args: [...realArgs, "-session", "ex-old"] },
    ]);
    const output = withSessionArg(input, "ex-new");
    const args = output.spec?.template.spec?.containers?.[0]?.args ?? [];

    expect(args).toEqual(["-session", "ex-new", ...realArgs]);
    expect(args).not.toContain("ex-old");
  });

  it("does not mutate the input", () => {
    const input = job([{ name: "wc-harness", args: [...realArgs] }]);
    withSessionArg(input, "ex-session");

    expect(input.spec?.template.spec?.containers?.[0]?.args).toEqual(realArgs);
  });

  it("throws when the harness container is missing", () => {
    expect(() =>
      withSessionArg(job([{ name: "other" }]), "ex-session"),
    ).toThrow("wc-harness");
  });
});
