"use client";

import { useEffect, useMemo, useRef } from "react";
import hljs from "highlight.js";
import renderMathInElement from "katex/contrib/auto-render";
import { sanitizeHtml } from "@/features/html/sanitize-html";

interface RichHtmlProps {
  html: string;
}

export function RichHtml({ html }: RichHtmlProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const safeHtml = useMemo(() => sanitizeHtml(html), [html]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    renderMathInElement(container, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "\\[", right: "\\]", display: true },
        { left: "\\(", right: "\\)", display: false },
        { left: "$", right: "$", display: false },
      ],
      ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code"],
      ignoredClasses: ["katex", "katex-display", "no-math"],
      throwOnError: false,
    });

    container.querySelectorAll<HTMLElement>("pre code").forEach((block) => {
      hljs.highlightElement(block);
    });
  }, [safeHtml]);

  return (
    <div
      ref={containerRef}
      className="rich-html"
      dangerouslySetInnerHTML={{ __html: safeHtml }}
    />
  );
}
