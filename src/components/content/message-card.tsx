"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RichHtml } from "@/components/content/rich-html";
import type { ContentMessage } from "@/types/content";

interface MessageCardProps {
  message: ContentMessage;
}

export function MessageCard({ message }: MessageCardProps) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  function showCopiedState() {
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  function fallbackCopyText(text: string) {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);

    const copiedWithExecCommand = document.execCommand("copy");
    document.body.removeChild(textarea);

    if (!copiedWithExecCommand) {
      throw new Error(t("message.copyError"));
    }
  }

  async function copyMessage() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(message.plainText);
      } else {
        fallbackCopyText(message.plainText);
      }

      showCopiedState();
    } catch {
      fallbackCopyText(message.plainText);
      showCopiedState();
    }
  }

  return (
    <article className={`message-card message-card--${message.role}`}>
      <div className="message-card__meta">
        <span>{message.role === "user" ? t("common.you") : t("message.assistant")}</span>
        <button type="button" className="text-button" onClick={copyMessage}>
          {copied ? t("common.copied") : t("common.copyText")}
        </button>
      </div>
      <RichHtml html={message.html} />
    </article>
  );
}
