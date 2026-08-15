"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Sidebar } from "@/components/app/sidebar";
import {
  fetchProjects,
  fetchDocuments,
  importChatJson,
  type ImportChatJsonResult,
} from "@/lib/content-api";
import type { ContentProject, ContentDocument } from "@/types/content";

export function JsonImportShell() {
  const { t } = useTranslation();
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [documents, setDocuments] = useState<ContentDocument[]>([]);
  const [projects, setProjects] = useState<ContentProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [selectedProject, setSelectedProject] = useState("JSON Import");
  const [originalSourceUrl, setOriginalSourceUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [result, setResult] = useState<ImportChatJsonResult | null>(null);
  const [projectError, setProjectError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadDocuments() {
      let nextDocuments: ContentDocument[] = [];

      try {
        nextDocuments = await fetchDocuments();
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
      }

      try {
        const nextProjects = await fetchProjects();
        if (cancelled) {
          return;
        }

        setProjects(nextProjects);
        setProjectError("");
        setSelectedProject((current) => {
          if (current && nextProjects.some((project) => project.name === current)) {
            return current;
          }

          const jsonImportProject = nextProjects.find(
            (project) => project.name === "JSON Import",
          );

          return jsonImportProject?.name ?? nextProjects[0]?.name ?? "JSON Import";
        });
      } catch (caughtError) {
        if (cancelled) {
          return;
        }

        const message =
          caughtError instanceof Error
            ? caughtError.message
            : t("errors.projectsLoadFailed");
        setProjectError(message);
        setSelectedProject((current) => current || "JSON Import");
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

  const projectOptions = useMemo(() => {
    const names = new Set<string>();
    const orderedNames: string[] = [];

    for (const project of projects) {
      const normalizedName = project.name.trim();
      if (!normalizedName || names.has(normalizedName)) {
        continue;
      }

      names.add(normalizedName);
      orderedNames.push(normalizedName);
    }

    for (const document of documents) {
      const normalizedName = document.project.trim();
      if (!normalizedName || names.has(normalizedName)) {
        continue;
      }

      names.add(normalizedName);
      orderedNames.push(normalizedName);
    }

    if (!names.has("JSON Import")) {
      orderedNames.unshift("JSON Import");
    }

    return orderedNames;
  }, [projects, documents]);

  function selectDocument(documentId: string) {
    setSelectedDocumentId(documentId);
    const target = new URL("/", window.location.origin);
    target.searchParams.set("document", documentId);
    window.location.assign(target.toString());
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");
    setResult(null);

    if (!file) {
      setSubmitError(t("jsonImport.singleFileError"));
      return;
    }

    setSubmitting(true);

    try {
      const imported = await importChatJson(
        file,
        originalSourceUrl,
        selectedProject,
      );
      setResult(imported);
      setSelectedDocumentId(imported.document.id);
      const nextDocuments = await fetchDocuments();
      setDocuments(nextDocuments);
    } catch (caughtError) {
      setSubmitError(
        caughtError instanceof Error
          ? caughtError.message
          : t("jsonImport.fallbackError"),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="app-shell">
      <Sidebar
        documents={filteredDocuments}
        selectedDocumentId={selectedDocumentId ?? undefined}
        searchTerm={searchTerm}
        onSearchTermChange={setSearchTerm}
        onSelectDocument={selectDocument}
        storageLabel={
          error || loading
            ? t("sidebar.storageJsonLoading")
            : t("sidebar.storageJsonReady")
        }
      />

      <main className="import-shell-main">
        <section className="download-card">
          <header className="import-header">
            <div>
              <span className="eyebrow">Import From JSON</span>
              <h1>{t("jsonImport.title")}</h1>
              <p>{t("jsonImport.description")}</p>
            </div>
            <Link href="/" className="secondary-button">
              {t("common.backToArchive")}
            </Link>
          </header>

          <form onSubmit={handleSubmit} className="import-form">
            <section className="destination-card">
              <label className="form-field form-field--wide">
                <span>{t("jsonImport.fileLabel")}</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                />
                <small className="helper-text">
                  {t("jsonImport.fileHelp")}
                </small>
              </label>

              <label className="form-field form-field--wide">
                <span>{t("jsonImport.originalLinkLabel")}</span>
                <input
                  type="url"
                  inputMode="url"
                  placeholder="https://chatgpt.com/share/..."
                  value={originalSourceUrl}
                  onChange={(event) => setOriginalSourceUrl(event.target.value)}
                />
                <small className="helper-text">
                  {t("jsonImport.originalLinkHelp")}
                </small>
              </label>

              <label className="form-field form-field--wide">
                <span>{t("jsonImport.projectLabel")}</span>
                <select
                  value={selectedProject}
                  onChange={(event) => setSelectedProject(event.target.value)}
                >
                  {projectOptions.map((projectName) => (
                    <option key={projectName} value={projectName}>
                      {projectName}
                    </option>
                  ))}
                </select>
                <small className="helper-text">
                  {t("jsonImport.projectHelp")}
                </small>
                {projectError && (
                  <small className="helper-text">
                    {t("jsonImport.projectFallbackHelp")}
                  </small>
                )}
              </label>

              {file && (
                <p className="path-list__item">
                  <code>
                    {file.name} · {(file.size / 1024).toFixed(1)} KB
                  </code>
                </p>
              )}
            </section>

            {submitError && <p className="form-error">{submitError}</p>}

            {result && (
              <section className="result-card" aria-live="polite">
                <span className="eyebrow">{t("jsonImport.resultEyebrow")}</span>
                <h2>{result.document.title}</h2>
                <p>{t("jsonImport.importedMessages", {
                  count: result.importedMessageCount,
                })}</p>
                <p>
                  {t("jsonImport.skippedMessages", {
                    count: result.skippedMessageCount,
                  })}
                </p>
                <p>
                  {t("jsonImport.sourceFile", { name: result.importedFromFile })}
                </p>
                {result.document.originalSourceUrl && (
                  <p>
                    {t("jsonImport.originalLink", {
                      url: result.document.originalSourceUrl,
                    })}
                  </p>
                )}
                <p>
                  {t("jsonImport.project", { name: result.document.project })}
                </p>
                <p className="helper-text">
                  {t("jsonImport.resultHelp")}
                </p>
              </section>
            )}

            <div className="form-actions">
              <Link href="/" className="secondary-button">
                {t("common.cancel")}
              </Link>
              <button type="submit" className="primary-button" disabled={submitting}>
                {submitting
                  ? t("common.importingConversation")
                  : t("common.importConversation")}
              </button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}
