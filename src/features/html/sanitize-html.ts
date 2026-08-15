import DOMPurify from "dompurify";

export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    USE_PROFILES: {
      html: true,
      mathMl: true,
    },
    ADD_ATTR: [
      "class",
      "data-language",
      "data-math",
      "aria-label",
      "target",
      "rel",
    ],
    FORBID_TAGS: [
      "script",
      "style",
      "iframe",
      "object",
      "embed",
      "form",
      "input",
      "button",
      "textarea",
      "select",
    ],
    FORBID_ATTR: ["style", "srcdoc"],
  });
}
