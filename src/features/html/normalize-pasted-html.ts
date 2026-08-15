import { sanitizeHtml } from "@/features/html/sanitize-html";

const REMOVED_SELECTORS = [
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "form",
  "button",
  "svg",
  "nav",
  "[aria-hidden='true']",
  "[data-testid*='copy']",
].join(",");

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function plainTextToHtml(text: string): string {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

export function normalizePastedHtml(rawHtml: string, rawText: string): string {
  const source = rawHtml.trim() || plainTextToHtml(rawText);
  if (!source) {
    return "";
  }

  const parsed = new DOMParser().parseFromString(source, "text/html");

  parsed.body.querySelectorAll(REMOVED_SELECTORS).forEach((element) => {
    element.remove();
  });

  parsed.body.querySelectorAll<HTMLElement>("*").forEach((element) => {
    element.removeAttribute("contenteditable");
    element.removeAttribute("spellcheck");
    element.removeAttribute("tabindex");

    for (const attribute of Array.from(element.attributes)) {
      if (attribute.name.startsWith("data-") && attribute.name !== "data-language") {
        element.removeAttribute(attribute.name);
      }
    }
  });

  parsed.body.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((link) => {
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  });

  parsed.body.querySelectorAll("pre").forEach((pre) => {
    const code = pre.querySelector("code");
    if (!code) {
      const newCode = parsed.createElement("code");
      newCode.textContent = pre.textContent;
      pre.replaceChildren(newCode);
    }
  });

  return sanitizeHtml(parsed.body.innerHTML);
}

export function htmlToPlainText(html: string): string {
  if (typeof DOMParser !== "undefined") {
    const parsed = new DOMParser().parseFromString(html, "text/html");
    return (parsed.body.textContent ?? "").replace(/\s+/g, " ").trim();
  }

  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote|pre)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, "\"")
    .replace(/\s+/g, " ")
    .trim();
}
