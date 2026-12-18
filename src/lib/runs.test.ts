import { beforeEach, describe, expect, it, vi } from "vitest";

import { appendRunMessage, createRun } from "@/lib/runs";

const mocks = vi.hoisted(() => ({
  appendUserMessage: vi.fn(),
  createConversation: vi.fn(),
  listAgents: vi.fn(),
  hasAgent: vi.fn(),
  listProjects: vi.fn(),
  hasProject: vi.fn(),
  listModels: vi.fn(),
  hasModel: vi.fn(),
  supportsReasoningEffort: vi.fn(),
}));

vi.mock("@/lib/store", () => ({
  appendUserMessage: mocks.appendUserMessage,
  createConversation: mocks.createConversation,
  readMeta: vi.fn(),
  readEvents: vi.fn(),
}));

vi.mock("@/lib/agents", () => ({
  listAgents: mocks.listAgents,
  hasAgent: mocks.hasAgent,
}));

vi.mock("@/lib/projects", () => ({
  listProjects: mocks.listProjects,
  hasProject: mocks.hasProject,
}));

vi.mock("@/lib/providers", () => ({
  listModels: mocks.listModels,
  hasModel: mocks.hasModel,
  supportsReasoningEffort: mocks.supportsReasoningEffort,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.appendUserMessage.mockResolvedValue(undefined);
  mocks.createConversation.mockResolvedValue(undefined);
  mocks.listAgents.mockResolvedValue([{ name: "scribe", description: "ex" }]);
  mocks.hasAgent.mockReturnValue(true);
  mocks.listProjects.mockResolvedValue([{ name: "wc", description: "ex" }]);
  mocks.hasProject.mockReturnValue(true);
  mocks.listModels.mockResolvedValue([
    {
      id: "openai/ex-model",
      name: "ex-model",
      provider: "openai",
      reasoningEfforts: ["none", "high"],
    },
  ]);
  mocks.hasModel.mockReturnValue(true);
  mocks.supportsReasoningEffort.mockImplementation(
    (models: Array<{ id: string; reasoningEfforts: string[] }>, id, effort) =>
      models
        .find((model) => model.id === id)
        ?.reasoningEfforts.includes(effort) ?? false,
  );
});

describe("createRun", () => {
  it("creates a conversation with the first message, agent, and project", async () => {
    const result = await createRun(
      "ex-hello",
      "scribe",
      "wc",
      "openai/ex-model",
    );

    expect(result.status).toBe(202);
    expect(result.body.id).toMatch(/^wc-harness-/);
    const id = result.body.id as string;
    expect(mocks.createConversation).toHaveBeenCalledWith(
      id,
      "ex-hello",
      "scribe",
      "wc",
      "openai/ex-model",
      "",
    );
  });

  it("persists the selected reasoning effort", async () => {
    const result = await createRun(
      "ex-hello",
      "scribe",
      "wc",
      "openai/ex-model",
      "none",
    );

    expect(result.status).toBe(202);
    expect(mocks.createConversation).toHaveBeenCalledWith(
      result.body.id,
      "ex-hello",
      "scribe",
      "wc",
      "openai/ex-model",
      "none",
    );
  });

  it("rejects an unsupported reasoning effort before creating", async () => {
    mocks.supportsReasoningEffort.mockReturnValue(false);

    await expect(
      createRun("ex-hello", "scribe", "wc", "openai/ex-model", "ultra"),
    ).rejects.toThrow("unknown reasoning effort");
    expect(mocks.createConversation).not.toHaveBeenCalled();
  });

  it("rejects an unknown agent before creating", async () => {
    mocks.hasAgent.mockReturnValue(false);

    await expect(
      createRun("ex-hello", "openai/ex-missing", "wc", "openai/ex-model"),
    ).rejects.toThrow("unknown agent");
    expect(mocks.createConversation).not.toHaveBeenCalled();
  });

  it("rejects an unknown project before creating", async () => {
    mocks.hasProject.mockReturnValue(false);

    await expect(
      createRun("ex-hello", "scribe", "openai/ex-missing", "openai/ex-model"),
    ).rejects.toThrow("unknown project");
    expect(mocks.createConversation).not.toHaveBeenCalled();
  });

  it("rejects an unknown model before creating", async () => {
    mocks.hasModel.mockReturnValue(false);

    await expect(
      createRun("ex-hello", "scribe", "wc", "openai/ex-missing"),
    ).rejects.toThrow("unknown model");
    expect(mocks.createConversation).not.toHaveBeenCalled();
  });

  it("propagates a createConversation failure", async () => {
    mocks.createConversation.mockRejectedValue(new Error("db down"));

    await expect(
      createRun("ex-hello", "scribe", "wc", "openai/ex-model"),
    ).rejects.toThrow("db down");
  });
});

describe("appendRunMessage", () => {
  it("appends the message, agent, and project", async () => {
    await appendRunMessage(
      "wc-harness-ex",
      "ex-next",
      "scribe",
      "wc",
      "openai/ex-model",
      "",
    );

    expect(mocks.appendUserMessage).toHaveBeenCalledWith(
      "wc-harness-ex",
      "ex-next",
      "scribe",
      "wc",
      "openai/ex-model",
      "",
    );
  });

  it("persists and validates reasoning effort when appending", async () => {
    await appendRunMessage(
      "wc-harness-ex",
      "ex-next",
      "scribe",
      "wc",
      "openai/ex-model",
      "high",
    );
    expect(mocks.appendUserMessage).toHaveBeenCalledWith(
      "wc-harness-ex",
      "ex-next",
      "scribe",
      "wc",
      "openai/ex-model",
      "high",
    );

    mocks.supportsReasoningEffort.mockReturnValue(false);
    await expect(
      appendRunMessage(
        "wc-harness-ex",
        "ex-next",
        "scribe",
        "wc",
        "openai/ex-model",
        "ultra",
      ),
    ).rejects.toThrow("unknown reasoning effort");
  });

  it("rejects an unknown agent before appending", async () => {
    mocks.hasAgent.mockReturnValue(false);

    await expect(
      appendRunMessage(
        "wc-harness-ex",
        "ex-next",
        "openai/ex-missing",
        "wc",
        "openai/ex-model",
      ),
    ).rejects.toThrow("unknown agent");
    expect(mocks.appendUserMessage).not.toHaveBeenCalled();
  });

  it("rejects an unknown model before appending", async () => {
    mocks.hasModel.mockReturnValue(false);

    await expect(
      appendRunMessage(
        "wc-harness-ex",
        "ex-next",
        "scribe",
        "wc",
        "openai/ex-missing",
      ),
    ).rejects.toThrow("unknown model");
    expect(mocks.appendUserMessage).not.toHaveBeenCalled();
  });

  it("rejects an unknown project before appending", async () => {
    mocks.hasProject.mockReturnValue(false);

    await expect(
      appendRunMessage(
        "wc-harness-ex",
        "ex-next",
        "scribe",
        "openai/ex-missing",
        "openai/ex-model",
      ),
    ).rejects.toThrow("unknown project");
    expect(mocks.appendUserMessage).not.toHaveBeenCalled();
  });
});
