import { Streamdown, type Components } from "streamdown/core";
import { cn } from "cn";

import { markdownComponents } from "@/components/Markdown";

export default function StreamingMarkdown({
  children,
  streaming,
  className,
}: {
  children: string;
  streaming: boolean;
  className?: string;
}) {
  return (
    <Streamdown
      animated
      className={cn("markdown", className)}
      components={markdownComponents as Components}
      isAnimating={streaming}
      linkSafety={{ enabled: false }}
    >
      {children}
    </Streamdown>
  );
}
