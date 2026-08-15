import { markdownToHtml } from "@/features/json-import/markdown-to-html";

interface SourceMessage {
  role?: unknown;
  content_text?: unknown;
  content_markdown?: unknown;
}

interface SourceRoot {
  title?: unknown;
  messages?: unknown;
}

interface ImportedJsonMessage {
  role: "user" | "assistant";
  html: string;
}

export interface ParsedChatJsonImport {
  title: string;
  project: string;
  tags: string[];
  messages: ImportedJsonMessage[];
  skippedMessageCount: number;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeText(value: unknown): string {
  if (typeof value !== "string") {
    return "";
  }

  return value.replace(/\r/g, "").trim();
}

function looksLikeImageOnlyContent(markdown: string, text: string): boolean {
  const normalizedMarkdown = markdown.trim().toLowerCase();
  const normalizedText = text.trim().toLowerCase();

  if (!normalizedMarkdown && !normalizedText) {
    return true;
  }

  if (
    normalizedMarkdown === "uploaded an image" ||
    normalizedText === "uploaded an image"
  ) {
    return true;
  }

  if (
    /^!\[[^\]]*]\([^)]+\)$/.test(normalizedMarkdown) ||
    /^!\[[^\]]*]\([^)]+\)$/.test(normalizedText)
  ) {
    return true;
  }

  return false;
}

function pickMessageHtml(markdown: string, text: string): string {
  if (markdown) {
    return markdownToHtml(markdown);
  }

  return markdownToHtml(text);
}

export function parseChatJsonImport(
  raw: unknown,
  fallbackTitle: string,
): ParsedChatJsonImport {
  if (!isObject(raw)) {
    throw new Error("The JSON root must be an object.");
  }

  const source = raw as SourceRoot;
  if (!Array.isArray(source.messages)) {
    throw new Error("The JSON messages array could not be found.");
  }

  const title = normalizeText(source.title) || fallbackTitle;
  let skippedMessageCount = 0;

  const messages = source.messages.flatMap((entry) => {
    if (!isObject(entry)) {
      skippedMessageCount += 1;
      return [];
    }

    const message = entry as SourceMessage;
    const role = message.role;
    if (role !== "user" && role !== "assistant") {
      skippedMessageCount += 1;
      return [];
    }

    const text = normalizeText(message.content_text);
    const markdown = normalizeText(message.content_markdown);

    if (looksLikeImageOnlyContent(markdown, text)) {
      skippedMessageCount += 1;
      return [];
    }

    const html = pickMessageHtml(markdown, text).trim();
    if (!html) {
      skippedMessageCount += 1;
      return [];
    }

    return [
      {
        role,
        html,
      } satisfies ImportedJsonMessage,
    ];
  });

  if (messages.length === 0) {
    throw new Error("No importable messages were found.");
  }

  return {
    title,
    project: "JSON Import",
    tags: ["chatgpt-json", "rich-import", "json-upload"],
    messages,
    skippedMessageCount,
  };
}
