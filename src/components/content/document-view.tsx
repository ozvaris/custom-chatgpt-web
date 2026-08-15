"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MessageCard } from "@/components/content/message-card";
import { formatDateTime } from "@/lib/date";
import type { ContentProject, ContentDocument } from "@/types/content";

interface DocumentViewProps {
  document?: ContentDocument;
  projects: ContentProject[];
  loading?: boolean;
  error?: string;
  onDeleteDocument?: (documentId: string) => Promise<void>;
  onUpdateDocument?: (input: {
    id: string;
    title: string;
    projectId: string;
    originalSourceUrl?: string | null;
  }) => Promise<void>;
}

export function DocumentView({
  document,
  projects,
  loading,
  error,
  onDeleteDocument,
  onUpdateDocument,
}: DocumentViewProps) {
  const { t } = useTranslation();
  const [deleteError, setDeleteError] = useState("");
  const [updateError, setUpdateError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draftTitle, setDraftTitle] = useState(document?.title ?? "");
  const [draftProjectId, setDraftProjectId] = useState(
    document?.projectId ?? projects[0]?.id ?? "",
  );
  const [draftSourceUrl, setDraftSourceUrl] = useState(
    document?.originalSourceUrl ?? "",
  );

  if (loading) {
    return (
      <main className="document-empty">
        <div>
          <span className="eyebrow">{t("document.archiveEyebrow")}</span>
          <h1>{t("document.loadingTitle")}</h1>
          <p>{t("document.loadingDescription")}</p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="document-empty">
        <div>
          <span className="eyebrow">{t("document.archiveEyebrow")}</span>
          <h1>{t("document.loadErrorTitle")}</h1>
          <p>{error}</p>
          <Link href="/import/" className="primary-button">
            {t("document.addContent")}
          </Link>
        </div>
      </main>
    );
  }

  if (!document) {
    return (
      <main className="document-empty">
        <div>
          <span className="eyebrow">{t("document.archiveEyebrow")}</span>
          <h1>{t("document.selectTitle")}</h1>
          <p>{t("document.selectDescription")}</p>
          <Link href="/import/" className="primary-button">
            {t("document.addContent")}
          </Link>
        </div>
      </main>
    );
  }

  const currentDocument = document;

  async function handleDeleteClick() {
    if (!onDeleteDocument) {
      return;
    }

    const confirmed = window.confirm(
      t("document.deleteConfirm", { title: currentDocument.title }),
    );

    if (!confirmed) {
      return;
    }

    setDeleteError("");
    setDeleting(true);

    try {
      await onDeleteDocument(currentDocument.id);
    } catch (caughtError) {
      setDeleteError(
        caughtError instanceof Error
          ? caughtError.message
          : t("document.deleteFallbackError"),
      );
      setDeleting(false);
    }
  }

  async function handleUpdateSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!onUpdateDocument) {
      return;
    }

    setUpdateError("");

    if (!draftTitle.trim()) {
      setUpdateError(t("document.emptyTitleError"));
      return;
    }

    if (!draftProjectId) {
      setUpdateError(t("document.projectRequiredError"));
      return;
    }

    setSaving(true);

    try {
      await onUpdateDocument({
        id: currentDocument.id,
        title: draftTitle,
        projectId: draftProjectId,
        originalSourceUrl: draftSourceUrl || null,
      });
      setEditing(false);
    } catch (caughtError) {
      setUpdateError(
        caughtError instanceof Error
          ? caughtError.message
          : t("document.updateFallbackError"),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="document-view">
      <div className="document-view__inner">
        <header className="document-header">
          <div>
            <span className="eyebrow">{document.project}</span>
            <h1>{currentDocument.title}</h1>
            <p>
              {t("document.metaLine", {
                messages: t("document.messages", {
                  count: currentDocument.messages.length,
                }),
                lastUpdated: t("document.lastUpdated", {
                  date: formatDateTime(currentDocument.updatedAt),
                }),
              })}
            </p>
            {currentDocument.originalSourceUrl && (
              <p className="document-header__link">
                <a
                  href={currentDocument.originalSourceUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("document.originalLink")}
                </a>
              </p>
            )}
          </div>
          <div className="document-header__actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => setEditing((current) => !current)}
            >
              {editing ? t("common.cancel") : t("common.edit")}
            </button>
            <Link
              href={`/import/?document=${encodeURIComponent(currentDocument.id)}`}
              className="secondary-button"
            >
              {t("document.addQa")}
            </Link>
            <button
              type="button"
              className="danger-button"
              onClick={handleDeleteClick}
              disabled={deleting}
            >
              {deleting ? t("common.deleting") : t("document.deleteConversation")}
            </button>
          </div>
        </header>

        {editing && (
          <form className="document-meta-form" onSubmit={handleUpdateSubmit}>
            <div className="form-grid">
              <label className="form-field form-field--wide">
                <span>{t("document.titleLabel")}</span>
                <input
                  value={draftTitle}
                  onChange={(event) => setDraftTitle(event.target.value)}
                />
              </label>
              <label className="form-field">
                <span>{t("document.projectLabel")}</span>
                <select
                  value={draftProjectId}
                  onChange={(event) => setDraftProjectId(event.target.value)}
                >
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>{t("document.originalLinkLabel")}</span>
                <input
                  value={draftSourceUrl}
                  onChange={(event) => setDraftSourceUrl(event.target.value)}
                  placeholder="https://chatgpt.com/share/..."
                />
              </label>
            </div>
            <div className="form-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setEditing(false)}
                disabled={saving}
              >
                {t("common.cancel")}
              </button>
              <button type="submit" className="primary-button" disabled={saving}>
                {saving ? t("common.saving") : t("common.saveChanges")}
              </button>
            </div>
          </form>
        )}

        {updateError && <p className="form-error">{updateError}</p>}
        {deleteError && <p className="form-error">{deleteError}</p>}

        <section className="message-list" aria-label={t("document.messageListAria")}>
          {currentDocument.messages.map((message) => (
            <MessageCard key={message.id} message={message} />
          ))}
        </section>
      </div>
    </main>
  );
}
