"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Sidebar } from "@/components/app/sidebar";
import { DocumentView } from "@/components/content/document-view";
import {
  fetchProjects,
  fetchDocuments,
  removeDocument,
  updateDocument,
} from "@/lib/content-api";
import type { ContentProject, ContentDocument } from "@/types/content";

export function ChatBrowserApp() {
  const { t } = useTranslation();
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(() => {
    if (typeof window === "undefined") {
      return null;
    }

    return new URLSearchParams(window.location.search).get("document");
  });
  const [searchTerm, setSearchTerm] = useState("");
  const [documents, setDocuments] = useState<ContentDocument[]>([]);
  const [projects, setProjects] = useState<ContentProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadDocuments() {
      await Promise.resolve();
      if (cancelled) {
        return;
      }

      try {
        const [nextDocuments, nextProjects] = await Promise.all([
          fetchDocuments(),
          fetchProjects(),
        ]);
        if (cancelled) {
          return;
        }

        setDocuments(nextDocuments);
        setProjects(nextProjects);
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

  const resolvedSelectedDocumentId =
    selectedDocumentId && documents.some((document) => document.id === selectedDocumentId)
      ? selectedDocumentId
      : documents[0]?.id;

  const selectedDocument = documents.find(
    (document) => document.id === resolvedSelectedDocumentId,
  );

  function selectDocument(documentId: string) {
    setSelectedDocumentId(documentId);
    const url = new URL(window.location.href);
    url.searchParams.set("document", documentId);
    window.history.replaceState({}, "", url);
  }

  async function handleDeleteDocument(documentId: string) {
    await removeDocument(documentId);
    const nextDocuments = documents.filter(
      (document) => document.id !== documentId,
    );
    const nextSelectedId =
      selectedDocumentId === documentId ? nextDocuments[0]?.id ?? null : selectedDocumentId;

    setDocuments(nextDocuments);
    setSelectedDocumentId(nextSelectedId);

    const url = new URL(window.location.href);
    if (nextSelectedId) {
      url.searchParams.set("document", nextSelectedId);
    } else {
      url.searchParams.delete("document");
    }
    window.history.replaceState({}, "", url);
  }

  async function handleUpdateDocument(input: {
    id: string;
    title: string;
    projectId: string;
    originalSourceUrl?: string | null;
  }) {
    const updated = await updateDocument(input);
    setDocuments((current) =>
      current.map((document) =>
        document.id === updated.id ? updated : document,
      ),
    );
  }

  return (
    <div className="app-shell">
      <Sidebar
        documents={filteredDocuments}
        selectedDocumentId={resolvedSelectedDocumentId}
        searchTerm={searchTerm}
        onSearchTermChange={setSearchTerm}
        onSelectDocument={selectDocument}
        storageLabel={t("sidebar.storageSqlite")}
      />
      <DocumentView
        key={selectedDocument?.id ?? "no-document"}
        document={selectedDocument}
        projects={projects}
        loading={loading}
        error={error}
        onDeleteDocument={handleDeleteDocument}
        onUpdateDocument={handleUpdateDocument}
      />
    </div>
  );
}
