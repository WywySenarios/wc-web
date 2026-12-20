import { MessageSquareCode } from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const LIGHT_COLOR = "#18181b";
const DARK_COLOR = "#fafafa";

const FAVICON_STYLE = `svg{color:${LIGHT_COLOR}}@media (prefers-color-scheme:dark){svg{color:${DARK_COLOR}}}`;

const FAVICON_ATTRS = /\s(?:class|aria-hidden)="[^"]*"/g;

/** The lucide message-square-code glyph as a standalone SVG document. */
export function faviconSvg(): string {
  return renderToStaticMarkup(createElement(MessageSquareCode))
    .replace(FAVICON_ATTRS, "")
    .replace(/>/, `><style>${FAVICON_STYLE}</style>`);
}

const FAVICON_HREF = `data:image/svg+xml,${encodeURIComponent(faviconSvg())}`;

/** The favicon as an inline data URI for `<link rel="icon">`. */
export function faviconHref(): string {
  return FAVICON_HREF;
}
