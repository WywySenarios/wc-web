import * as React from "react";
import { cn } from "cn";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import { useHighlightedCode } from "@/hooks/use-highlighted-code";

function textOf(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }

  if (Array.isArray(node)) {
    return node.map(textOf).join("");
  }

  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return textOf(node.props.children);
  }

  return "";
}

function languageOf(className: string | undefined): string | null {
  const match = /(?:^|\s)language-([\w+-]+)/.exec(className ?? "");

  return match ? match[1] : null;
}

function MarkdownCodeBlock({
  code,
  language,
  className,
  ...props
}: {
  code: string;
  language: string | null;
} & Omit<React.ComponentProps<"div">, "children">) {
  const lines = useHighlightedCode(code, language ?? "");

  return (
    <CodeBlock className={cn("my-3", className)} {...props}>
      <CodeBlockHeader>
        <CodeBlockTitle>{language ?? "Code"}</CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton value={code} />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent>
        <span>
          {lines.map((line, index) => (
            <React.Fragment key={index}>
              {index > 0 ? "\n" : null}
              {line}
            </React.Fragment>
          ))}
        </span>
      </CodeBlockContent>
    </CodeBlock>
  );
}

type PreProps = React.ComponentProps<"pre"> & { node?: unknown };

function Pre({ children, node: _node, ref: _ref, ...props }: PreProps) {
  const child = React.Children.toArray(children)[0];
  const codeProps = React.isValidElement<{
    className?: string;
    children?: React.ReactNode;
  }>(child)
    ? child.props
    : null;
  const code = textOf(codeProps?.children ?? children).replace(/\n$/, "");
  const language = languageOf(codeProps?.className);

  return (
    <MarkdownCodeBlock
      code={code}
      language={language}
      {...(props as React.ComponentProps<"div">)}
    />
  );
}

type AnchorProps = React.ComponentProps<"a"> & { node?: unknown };

function Anchor({ node: _node, ...props }: AnchorProps) {
  return <a {...props} target="_blank" rel="noopener noreferrer" />;
}

const components: Components = {
  pre: Pre,
  a: Anchor,
};

export { components as markdownComponents };

function Markdown({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  return (
    <div className={cn("markdown", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={components}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

export default React.memo(Markdown);
