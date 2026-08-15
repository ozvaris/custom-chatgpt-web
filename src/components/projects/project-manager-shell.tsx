"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Sidebar } from "@/components/app/sidebar";
import {
  createProjectRecord,
  deleteProjectRecord,
  fetchProjects,
  fetchDocuments,
  reorderProjectRecords,
  updateProjectRecord,
} from "@/lib/content-api";
import type { ContentProject, ContentDocument } from "@/types/content";

export function ProjectManagerShell() {
  const { t } = useTranslation();
  const [documents, setDocuments] = useState<ContentDocument[]>([]);
  const [projects, setProjects] = useState<ContentProject[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [createName, setCreateName] = useState("");
  const [createSortOrder, setCreateSortOrder] = useState("999");
  const [submitError, setSubmitError] = useState("");
  const [creating, setCreating] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [orderDirty, setOrderDirty] = useState(false);
  const [draftNames, setDraftNames] = useState<Record<string, string>>({});
  const [draftSortOrders, setDraftSortOrders] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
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
        setDraftNames(
          Object.fromEntries(
            nextProjects.map((project) => [project.id, project.name]),
          ),
        );
        setDraftSortOrders(
          Object.fromEntries(
            nextProjects.map((project) => [
              project.id,
              String(project.sortOrder),
            ]),
          ),
        );
        setOrderDirty(false);
        setError("");
      } catch (caughtError) {
        if (cancelled) {
          return;
        }

        setError(
          caughtError instanceof Error
            ? caughtError.message
            : t("projectsPage.loadFallbackError"),
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadData();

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

  function openDocument(documentId: string) {
    const target = new URL("/", window.location.origin);
    target.searchParams.set("document", documentId);
    window.location.assign(target.toString());
  }

  async function handleCreateProject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");

    const nextName = createName.trim();
    const nextSortOrder = Number.parseInt(createSortOrder.trim() || "999", 10);
    if (!nextName) {
      setSubmitError(t("projectsPage.nameRequiredError"));
      return;
    }

    setCreating(true);

    try {
      const created = await createProjectRecord(
        nextName,
        Number.isFinite(nextSortOrder) ? nextSortOrder : 999,
      );
      const nextProjects = [...projects, created].sort(
        (left, right) =>
          left.sortOrder - right.sortOrder ||
          left.name.localeCompare(right.name, "tr-TR"),
      );
      setProjects(nextProjects);
      setDraftNames((current) => ({
        ...current,
        [created.id]: created.name,
      }));
      setDraftSortOrders((current) => ({
        ...current,
        [created.id]: String(created.sortOrder),
      }));
      setCreateName("");
      setCreateSortOrder("999");
      setOrderDirty(false);
    } catch (caughtError) {
      setSubmitError(
        caughtError instanceof Error
          ? caughtError.message
          : t("projectsPage.createFallbackError"),
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveProject(projectId: string) {
    setSubmitError("");
    const nextName = draftNames[projectId]?.trim() ?? "";
    const nextSortOrder = Number.parseInt(
      draftSortOrders[projectId]?.trim() || "999",
      10,
    );
    if (!nextName) {
      setSubmitError(t("projectsPage.nameEmptyError"));
      return;
    }

    setSavingId(projectId);

    try {
      const updated = await updateProjectRecord(
        projectId,
        nextName,
        Number.isFinite(nextSortOrder) ? nextSortOrder : 999,
      );
      setProjects((current) =>
        current
          .map((project) => (project.id === projectId ? updated : project))
          .sort(
            (left, right) =>
              left.sortOrder - right.sortOrder ||
              left.name.localeCompare(right.name, "tr-TR"),
          ),
      );
      setDraftNames((current) => ({
        ...current,
        [projectId]: updated.name,
      }));
      setDraftSortOrders((current) => ({
        ...current,
        [projectId]: String(updated.sortOrder),
      }));
      setOrderDirty(false);
    } catch (caughtError) {
      setSubmitError(
        caughtError instanceof Error
          ? caughtError.message
          : t("projectsPage.updateFallbackError"),
      );
    } finally {
      setSavingId(null);
    }
  }

  async function handleDeleteProject(project: ContentProject) {
    const confirmed = window.confirm(
      t("projectsPage.deleteConfirm", { name: project.name }),
    );

    if (!confirmed) {
      return;
    }

    setSubmitError("");
    setDeletingId(project.id);

    try {
      await deleteProjectRecord(project.id);
      setProjects((current) =>
        current.filter((entry) => entry.id !== project.id),
      );
      setDraftNames((current) => {
        const next = { ...current };
        delete next[project.id];
        return next;
      });
      setDraftSortOrders((current) => {
        const next = { ...current };
        delete next[project.id];
        return next;
      });
      setOrderDirty(false);
    } catch (caughtError) {
      setSubmitError(
        caughtError instanceof Error
          ? caughtError.message
          : t("projectsPage.deleteFallbackError"),
      );
    } finally {
      setDeletingId(null);
    }
  }

  function moveProject(projectId: string, direction: "up" | "down") {
    setProjects((current) => {
      const index = current.findIndex((project) => project.id === projectId);
      if (index === -1) {
        return current;
      }

      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= current.length) {
        return current;
      }

      const next = [...current];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      setDraftSortOrders(
        Object.fromEntries(
          next.map((project, orderIndex) => [
            project.id,
            String(orderIndex + 1),
          ]),
        ),
      );
      setOrderDirty(true);
      return next;
    });
  }

  async function handleSaveOrder() {
    setSubmitError("");
    setReordering(true);

    try {
      const nextProjects = await reorderProjectRecords(
        projects.map((project) => project.id),
      );
      setProjects(nextProjects);
      setDraftSortOrders(
        Object.fromEntries(
          nextProjects.map((project) => [
            project.id,
            String(project.sortOrder),
          ]),
        ),
      );
      setOrderDirty(false);
    } catch (caughtError) {
      setSubmitError(
        caughtError instanceof Error
          ? caughtError.message
          : t("projectsPage.saveOrderFallbackError"),
      );
    } finally {
      setReordering(false);
    }
  }

  return (
    <div className="app-shell">
      <Sidebar
        documents={filteredDocuments}
        searchTerm={searchTerm}
        onSearchTermChange={setSearchTerm}
        onSelectDocument={openDocument}
        storageLabel={
          error || loading
            ? t("sidebar.storageProjectsLoading")
            : t("sidebar.storageProjectsReady")
        }
      />

      <main className="import-shell-main">
        <section className="download-card">
          <header className="import-header">
            <div>
              <span className="eyebrow">{t("projectsPage.eyebrow")}</span>
              <h1>{t("projectsPage.title")}</h1>
              <p>{t("projectsPage.description")}</p>
            </div>
            <Link href="/" className="secondary-button">
              {t("common.backToArchive")}
            </Link>
          </header>

          <div className="import-form">
            <section className="destination-card">
              <h2>{t("projectsPage.newProject")}</h2>
              <form className="form-grid form-grid--actions" onSubmit={handleCreateProject}>
                <label className="form-field form-field--wide">
                  <span>{t("projectsPage.projectName")}</span>
                  <input
                    value={createName}
                    onChange={(event) => setCreateName(event.target.value)}
                    placeholder={t("projectsPage.projectNamePlaceholder")}
                  />
                </label>
                <label className="form-field">
                  <span>{t("projectsPage.sortNumber")}</span>
                  <input
                    inputMode="numeric"
                    value={createSortOrder}
                    onChange={(event) => setCreateSortOrder(event.target.value)}
                    placeholder="999"
                  />
                </label>
                <div className="form-actions form-actions--inline">
                  <button type="submit" className="primary-button" disabled={creating}>
                    {creating ? t("common.saving") : t("common.create")}
                  </button>
                </div>
              </form>
            </section>

            {submitError && <p className="form-error">{submitError}</p>}
            {error && <p className="form-error">{error}</p>}

            <section className="result-card">
              <span className="eyebrow">{t("projectsPage.existingProjects")}</span>
              <h2>{t("projectsPage.projectCount", { count: projects.length })}</h2>
              <div className="form-actions form-actions--inline">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => void handleSaveOrder()}
                  disabled={!orderDirty || reordering}
                >
                  {reordering ? t("projectsPage.savingOrder") : t("projectsPage.saveOrder")}
                </button>
              </div>
              <div className="project-list" aria-live="polite">
                {projects.map((project, index) => (
                  <article key={project.id} className="project-card">
                    <div className="project-card__reorder">
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => moveProject(project.id, "up")}
                        disabled={index === 0 || reordering}
                      >
                        {t("common.up")}
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => moveProject(project.id, "down")}
                        disabled={index === projects.length - 1 || reordering}
                      >
                        {t("common.down")}
                      </button>
                    </div>
                    <label className="form-field form-field--wide">
                      <span>{t("projectsPage.projectName")}</span>
                      <input
                        value={draftNames[project.id] ?? project.name}
                        onChange={(event) =>
                          setDraftNames((current) => ({
                            ...current,
                            [project.id]: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label className="form-field">
                      <span>Sort number</span>
                      <input
                        inputMode="numeric"
                        value={draftSortOrders[project.id] ?? String(project.sortOrder)}
                        onChange={(event) =>
                          setDraftSortOrders((current) => ({
                            ...current,
                            [project.id]: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <div className="project-card__meta">
                      <code>{project.slug}</code>
                      <span>{t("projectsPage.panelOrder", { count: index + 1 })}</span>
                      <span>{t("projectsPage.documents", { count: project.documentCount })}</span>
                    </div>
                    <div className="form-actions form-actions--inline">
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => void handleSaveProject(project.id)}
                        disabled={savingId === project.id}
                      >
                        {savingId === project.id ? t("common.saving") : t("common.save")}
                      </button>
                      <button
                        type="button"
                        className="danger-button"
                        onClick={() => void handleDeleteProject(project)}
                        disabled={deletingId === project.id}
                      >
                        {deletingId === project.id ? t("common.deleting") : t("common.delete")}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>
        </section>
      </main>
    </div>
  );
}
