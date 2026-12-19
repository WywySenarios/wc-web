import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import Markdown from "@/components/Markdown";

function render(source: string): string {
  return renderToStaticMarkup(<Markdown>{source}</Markdown>);
}

describe("Markdown", () => {
  it("renders GitHub-flavored Markdown", () => {
    const html = render(
      "**bold** and *italic* and `code`\n\n- one\n- two\n\n| a | b |\n| - | - |\n| 1 | 2 |",
    );

    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain("<em>italic</em>");
    expect(html).toContain("<code>code</code>");
    expect(html).toContain("<ul>");
    expect(html).toContain("<li>one</li>");
    expect(html).toContain("<table>");
    expect(html).toContain("<th>a</th>");
    expect(html).toContain("<td>1</td>");
  });

  it("renders fenced code blocks in a code block with copy button", () => {
    const html = render("```ts\nconst x = 1;\n```");

    expect(html).toContain('data-slot="code-block"');
    expect(html).toContain('data-slot="code-block-title"');
    expect(html).toContain(">ts</div>");
    expect(html).toContain('data-slot="code-block-copy-button"');
    expect(html).toContain("const x = 1;");
  });

  it("labels untagged code blocks as code", () => {
    const html = render("```\nplain\n```");

    expect(html).toContain(">Code</div>");
    expect(html).toContain("plain");
  });

  it("drops raw HTML", () => {
    const html = render("<script>alert(1)</script>\n\n**ok**");

    expect(html).not.toContain("<script");
    expect(html).toContain("<strong>ok</strong>");
  });

  it("neutralizes unsafe links", () => {
    const html = render("[x](javascript:alert(1))");

    expect(html).not.toContain("javascript:");
  });

  it("opens links in a new tab safely", () => {
    const html = render("[x](https://example.com)");

    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });
});
