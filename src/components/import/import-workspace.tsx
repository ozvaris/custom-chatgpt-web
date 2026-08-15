"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Sidebar } from "@/components/app/sidebar";
import { HtmlPasteField } from "@/components/import/html-paste-field";
import { createExchange, fetchDocuments } from "@/lib/content-api";
import type { ContentDocument } from "@/types/content";

type DestinationMode = "existing" | "new";

export function ImportWorkspace() {
  const { t } = useTranslation();
  const [documents, setDocuments] = useState<ContentDocument[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const hasDocuments = documents.length > 0;

  const [mode, setMode] = useState<DestinationMode>("existing");
  const [documentId, setDocumentId] = useState(() => {
    if (typeof window === "undefined") {
      return "";
    }

    return new URLSearchParams(window.location.search).get("document") ?? "";
  });
  const [title, setTitle] = useState("");
  const [project, setProject] = useState("General");
  const [tags, setTags] = useState("");
  const [questionHtml, setQuestionHtml] = useState("");
  const [answerHtml, setAnswerHtml] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadDocuments() {
      try {
        const nextDocuments = await fetchDocuments();
        if (cancelled) {
          return;
        }

        setDocuments(nextDocuments);
        setError("");
      } catch (caughtError) {
        if (cancelled) {
          return;
        }

        setError(
          caughtError instanceof Error
            ? caughtError.message
            : t("errors.documentLoadFailed"),
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadDocuments();

    return () => {
      cancelled = true;
    };
  }, [t]);

  const effectiveMode: DestinationMode =
    mode === "existing" && !hasDocuments ? "new" : mode;
  const resolvedDocumentId =
    documentId && documents.some((document) => document.id === documentId)
      ? documentId
      : documents[0]?.id ?? "";

  const selectedDocument = useMemo(
    () => documents.find((document) => document.id === resolvedDocumentId),
    [documents, resolvedDocumentId],
  );

  const filteredDocuments = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase("tr-TR");
    if (!query) {
      return documents;
    }

    return documents.filter((document) => {
      const searchable = [
        document.title,
        document.project,
        document.tags.join(" "),
        document.messages.map((message) => message.plainText).join(" "),
      ]
        .join(" ")
        .toLocaleLowerCase("tr-TR");

      return searchable.includes(query);
    });
  }, [documents, searchTerm]);

  function selectDocument(nextDocumentId: string) {
    const target = new URL("/", window.location.origin);
    target.searchParams.set("document", nextDocumentId);
    window.location.assign(target.toString());
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!questionHtml || !answerHtml) {
      setError(t("htmlImport.contentRequiredError"));
      return;
    }

    if (effectiveMode === "existing" && !resolvedDocumentId) {
      setError(t("htmlImport.targetRequiredError"));
      return;
    }

    if (effectiveMode === "new" && !title.trim()) {
      setError(t("htmlImport.titleRequiredError"));
      return;
    }

    setSaving(true);

    try {
      const saved = await createExchange({
        documentId: effectiveMode === "existing" ? resolvedDocumentId : undefined,
        title: effectiveMode === "new" ? title : undefined,
        project: effectiveMode === "new" ? project : undefined,
        tags:
          effectiveMode === "new"
            ? tags
                .split(",")
                .map((tag) => tag.trim())
                .filter(Boolean)
            : undefined,
        questionHtml,
        answerHtml,
        sourceType: "chatgpt",
      });

      const target = new URL("../", window.location.href);
      target.searchParams.set("document", saved.id);
      window.location.assign(target.toString());
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : t("htmlImport.saveFallbackError"),
      );
      setSaving(false);
    }
  }

  return (
    <div className="app-shell">
      <Sidebar
        documents={filteredDocuments}
        selectedDocumentId={resolvedDocumentId || undefined}
        searchTerm={searchTerm}
        onSearchTermChange={setSearchTerm}
        onSelectDocument={selectDocument}
        storageLabel={
          error || loading
            ? t("sidebar.storageLoading")
            : t("sidebar.storageReady")
        }
      />

      <main className="import-shell-main">
        <header className="import-header">
          <div>
            <span className="eyebrow">{t("htmlImport.eyebrow")}</span>
            <h1>{t("htmlImport.title")}</h1>
            <p>{t("htmlImport.description")}</p>
          </div>
          <Link href="/" className="secondary-button">
            {t("common.backToArchive")}
          </Link>
        </header>

        <form onSubmit={submit} className="import-form">
          <section className="destination-card">
            <h2>{t("htmlImport.targetDocument")}</h2>
            <div className="segmented-control" role="group" aria-label={t("htmlImport.targetTypeAria")}>
              <button
                type="button"
                className={effectiveMode === "existing" ? "is-active" : ""}
                onClick={() => setMode("existing")}
                disabled={!hasDocuments || loading}
              >
                {t("htmlImport.appendExisting")}
              </button>
              <button
                type="button"
                className={effectiveMode === "new" ? "is-active" : ""}
                onClick={() => setMode("new")}
              >
                {t("htmlImport.createNew")}
              </button>
            </div>

            {effectiveMode === "existing" ? (
              <label className="form-field">
                <span>{t("htmlImport.documentLabel")}</span>
                <select
                  value={documentId}
                  onChange={(event) => setDocumentId(event.target.value)}
                  disabled={loading}
                >
                  {documents.map((document) => (
                    <option key={document.id} value={document.id}>
                      {document.title}
                    </option>
                  ))}
                </select>
                {loading && <small>{t("htmlImport.loadingDocuments")}</small>}
                {selectedDocument && (
                  <small>
                    {t("htmlImport.appendInfo", {
                      count: selectedDocument.messages.length / 2,
                    })}
                  </small>
                )}
              </label>
            ) : (
              <div className="form-grid">
                <label className="form-field form-field--wide">
                  <span>{t("htmlImport.titleLabel")}</span>
                  <input
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder={t("htmlImport.titlePlaceholder")}
                  />
                </label>
                <label className="form-field">
                  <span>{t("htmlImport.projectLabel")}</span>
                  <input
                    value={project}
                    onChange={(event) => setProject(event.target.value)}
                  />
                </label>
                <label className="form-field">
                  <span>{t("htmlImport.tagsLabel")}</span>
                  <input
                    value={tags}
                    onChange={(event) => setTags(event.target.value)}
                    placeholder="nextjs, react, html"
                  />
                </label>
              </div>
            )}
          </section>

          <HtmlPasteField
            label={t("htmlImport.questionLabel")}
            description={t("htmlImport.questionDescription")}
            value={questionHtml}
            onChange={setQuestionHtml}
          />

          <HtmlPasteField
            label={t("htmlImport.answerLabel")}
            description={t("htmlImport.answerDescription")}
            value={answerHtml}
            onChange={setAnswerHtml}
          />

          {error && <p className="form-error">{error}</p>}

          <div className="form-actions">
            <Link href="/" className="secondary-button">
              {t("common.cancel")}
            </Link>
            <button type="submit" className="primary-button" disabled={saving}>
              {saving
                ? t("common.saving")
                : effectiveMode === "existing"
                  ? t("htmlImport.appendButton")
                  : t("common.createDocument")}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
