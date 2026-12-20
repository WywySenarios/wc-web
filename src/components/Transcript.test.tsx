import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import Transcript from "@/components/Transcript";
import type { Entry } from "@/lib/transcript";

describe("Transcript", () => {
  it("animates only streaming assistant messages", () => {
    const entries: Entry[] = [
      { kind: "message", id: "m0", text: "ex-done", streaming: false },
      { kind: "message", id: "m1", text: "ex-stream", streaming: true },
    ];
    const html = renderToStaticMarkup(
      <Transcript entries={entries} status="active" streamError={null} />,
    );

    expect(html).toMatch(/data-sd-animate[^>]*>ex-stream</);
    expect(html).not.toMatch(/data-sd-animate[^>]*>ex-done</);
  });
});
