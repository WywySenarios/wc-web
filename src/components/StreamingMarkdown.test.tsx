import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import StreamingMarkdown from "@/components/StreamingMarkdown";

function render(source: string, streaming = false): string {
  return renderToStaticMarkup(
    <StreamingMarkdown streaming={streaming}>{source}</StreamingMarkdown>,
  );
}

describe("StreamingMarkdown", () => {
  it("animates words while streaming", () => {
    const html = render("hello streaming world", true);

    expect(html).toContain("data-sd-animate");
    expect(html).toContain("hello");
    expect(html).toContain("world");
  });

  it("renders settled Markdown without animation markers", () => {
    const html = render("**bold** and *italic* and `code`", false);

    expect(html).not.toContain("data-sd-animate");
    expect(html).toContain('data-streamdown="strong"');
    expect(html).toContain(">bold<");
    expect(html).toContain("<em>italic</em>");
    expect(html).toContain('data-streamdown="inline-code"');
    expect(html).toContain(">code<");
  });

  it("renders fenced code blocks in the shared code block", () => {
    const html = render("```ts\nconst x = 1;\n```", true);

    expect(html).toContain('data-slot="code-block"');
    expect(html).toContain('data-slot="code-block-title"');
    expect(html).toContain(">ts</div>");
    expect(html).toContain('data-slot="code-block-copy-button"');
    expect(html).toContain("const x = 1;");
  });

  it("drops raw HTML", () => {
    const html = render("<script>alert(1)</script>\n\n**ok**", true);

    expect(html).not.toContain("<script");
    expect(html).toContain(">ok<");
  });

  it("neutralizes unsafe links", () => {
    const html = render("[x](javascript:alert(1))", true);

    expect(html).not.toContain("javascript:");
  });

  it("opens links in a new tab safely", () => {
    const html = render("[x](https://example.com)", false);

    expect(html).toContain('href="https://example.com/"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });
});
