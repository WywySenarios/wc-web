import { describe, expect, it } from "vitest";

import { faviconHref, faviconSvg } from "@/lib/favicon";

describe("faviconSvg", () => {
  it("renders a self-contained svg without component attributes", () => {
    const svg = faviconSvg();
    expect(svg.startsWith("<svg ")).toBe(true);
    expect(svg.endsWith("</svg>")).toBe(true);
    expect(svg).not.toContain("class=");
    expect(svg).not.toContain("aria-hidden");
  });
});

describe("faviconHref", () => {
  it("encodes the svg as a data URI that round-trips", () => {
    const prefix = "data:image/svg+xml,";
    const href = faviconHref();
    expect(href.startsWith(prefix)).toBe(true);
    expect(href).not.toContain("#");
    expect(decodeURIComponent(href.slice(prefix.length))).toBe(faviconSvg());
  });
});
