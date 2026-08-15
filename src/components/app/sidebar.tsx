"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import type { ContentDocument } from "@/types/content";

interface SidebarProps {
  documents: ContentDocument[];
  selectedDocumentId?: string;
  searchTerm: string;
  onSearchTermChange: (value: string) => void;
  onSelectDocument: (documentId: string) => void;
  storageLabel: string;
}

export function Sidebar({
  documents,
  selectedDocumentId,
  searchTerm,
  onSearchTermChange,
  onSelectDocument,
  storageLabel,
}: SidebarProps) {
  const { t } = useTranslation();
  const groupedDocuments = useMemo(() => {
    const groups = new Map<string, ContentDocument[]>();

    for (const document of documents) {
      const key = document.project.trim() || t("common.unassignedProject");
      const current = groups.get(key) ?? [];
      current.push(document);
      groups.set(key, current);
    }

    return Array.from(groups.entries())
      .map(([project, items]) => ({
        project,
        items,
        sortOrder: items[0]?.projectSortOrder ?? 999,
      }))
      .sort(
        (left, right) =>
          left.sortOrder - right.sortOrder ||
          left.project.localeCompare(right.project, "tr-TR"),
      );
  }, [documents, t]);

  const [openProjects, setOpenProjects] = useState<Record<string, boolean>>({});

  function toggleProject(project: string) {
    const group = groupedDocuments.find((entry) => entry.project === project);
    const hasSelected = group?.items.some(
      (document) => document.id === selectedDocumentId,
    ) ?? false;
    const currentValue = openProjects[project] ?? hasSelected;

    setOpenProjects((current) => ({
      ...current,
      [project]: !currentValue,
    }));
  }

  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand__mark">C</span>
        <div>
          <strong>Content Browser</strong>
          <small>{t("brand.localArchive")}</small>
        </div>
      </div>

      <div className="sidebar-actions">
        <Link href="/import/" className="primary-button primary-button--full">
          {t("common.newContent")}
        </Link>
        <Link href="/import/json/" className="secondary-button primary-button--full">
          + Import From JSON
        </Link>
      </div>

      <label className="search-field">
        <span className="sr-only">{t("common.searchDocuments")}</span>
        <input
          type="search"
          value={searchTerm}
          onChange={(event) => onSearchTermChange(event.target.value)}
          placeholder={t("common.searchDocuments")}
        />
      </label>

      <nav className="document-nav" aria-label={t("sidebar.documentsAria")}>
        {documents.length === 0 ? (
          <p className="sidebar-empty">{t("sidebar.noMatchingDocuments")}</p>
        ) : (
          groupedDocuments.map((group) => (
            <section key={group.project} className="document-group">
              {(() => {
                const hasSelected = group.items.some(
                  (document) => document.id === selectedDocumentId,
                );
                const isOpen = openProjects[group.project] ?? hasSelected;

                return (
                  <>
              <button
                type="button"
                className="document-group__toggle"
                onClick={() => toggleProject(group.project)}
                aria-expanded={isOpen ? "true" : "false"}
              >
                <strong>{group.project}</strong>
                <span>{group.items.length}</span>
              </button>

              {isOpen && (
                <div className="document-group__items">
                  {group.items.map((document) => (
                    <button
                      type="button"
                      key={document.id}
                      className={
                        document.id === selectedDocumentId
                          ? "document-nav__item document-nav__item--active"
                          : "document-nav__item"
                      }
                      onClick={() => onSelectDocument(document.id)}
                    >
                      <strong>{document.title}</strong>
                      <span>{t("sidebar.entries", { count: document.messages.length / 2 })}</span>
                    </button>
                  ))}
                </div>
              )}
                  </>
                );
              })()}
            </section>
          ))
        )}
      </nav>

      <div className="sidebar__footer">
        <Link href="/projects/" className="secondary-button primary-button--full">
          Projects
        </Link>
        <ThemeToggle />
        <span>{storageLabel}</span>
      </div>
    </aside>
  );
}
