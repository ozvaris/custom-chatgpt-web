"use client";

import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { RichHtml } from "@/components/content/rich-html";
import { normalizePastedHtml } from "@/features/html/normalize-pasted-html";

interface HtmlPasteFieldProps {
  label: string;
  description: string;
  value: string;
  onChange: (value: string) => void;
}

export function HtmlPasteField({
  label,
  description,
  value,
  onChange,
}: HtmlPasteFieldProps) {
  const { t } = useTranslation();
  const editorRef = useRef<HTMLDivElement>(null);

  function handlePaste(event: React.ClipboardEvent<HTMLDivElement>) {
    event.preventDefault();
    const html = event.clipboardData.getData("text/html");
    const text = event.clipboardData.getData("text/plain");
    const normalized = normalizePastedHtml(html, text);
    onChange(normalized);

    if (editorRef.current) {
      editorRef.current.innerHTML = normalized;
    }
  }

  function clearField() {
    onChange("");
    if (editorRef.current) {
      editorRef.current.innerHTML = "";
    }
  }

  return (
    <section className="paste-field">
      <div className="paste-field__header">
        <div>
          <h2>{label}</h2>
          <p>{description}</p>
        </div>
        {value && (
          <button type="button" className="text-button" onClick={clearField}>
            {t("common.clear")}
          </button>
        )}
      </div>

      <div
        ref={editorRef}
        className="paste-editor"
        contentEditable
        suppressContentEditableWarning
        onPaste={handlePaste}
        onInput={(event) => {
          const current = event.currentTarget;
          onChange(normalizePastedHtml(current.innerHTML, current.innerText));
        }}
        role="textbox"
        aria-multiline="true"
        data-placeholder={t("pasteField.placeholder")}
      />

      {value && (
        <div className="paste-preview">
          <span className="eyebrow">{t("pasteField.previewEyebrow")}</span>
          <RichHtml html={value} />
        </div>
      )}
    </section>
  );
}
