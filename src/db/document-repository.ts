import "server-only";

import { SEED_PROJECTS } from "@/content/seed-projects";
import { getDatabase } from "@/db/sqlite";
import { SEED_DOCUMENTS } from "@/content/seed-documents";
import { htmlToPlainText } from "@/features/html/normalize-pasted-html";
import { slugify } from "@/lib/slug";
import type {
  ContentProject,
  ContentDocument,
  ContentMessage,
  SaveExchangeInput,
  UpdateDocumentInput,
} from "@/types/content";

interface DocumentRow {
  id: string;
  slug: string;
  title: string;
  project: string;
  project_id: string;
  project_sort_order: number;
  original_source_url: string | null;
  created_at: string;
  updated_at: string;
}

interface TagRow {
  document_id: string;
  tag: string;
}

interface ProjectRow {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  document_count?: number;
}

interface MessageRow {
  id: string;
  document_id: string;
  sequence_number: number;
  role: ContentMessage["role"];
  html: string;
  plain_text: string;
  created_at: string;
  source_type: ContentMessage["sourceType"];
}

function typedAll<T>(query: string): T[] {
  return getDatabase().prepare(query).all() as unknown as T[];
}

function typedGet<T>(query: string, ...parameters: string[]): T | undefined {
  return getDatabase().prepare(query).get(...parameters) as unknown as
    | T
    | undefined;
}

function runInTransaction<T>(work: () => T): T {
  const database = getDatabase();
  database.exec("BEGIN IMMEDIATE");

  try {
    const result = work();
    database.exec("COMMIT");
    return result;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

function insertDocument(document: ContentDocument) {
  const database = getDatabase();
  const projectRecord = ensureProjectRecord(document.project);

  database
    .prepare(
      `INSERT INTO documents (id, slug, title, project_id, original_source_url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      document.id,
      document.slug,
      document.title,
      projectRecord.id,
      document.originalSourceUrl ?? null,
      document.createdAt,
      document.updatedAt,
    );

  const insertTag = database.prepare(
    `INSERT INTO document_tags (document_id, tag) VALUES (?, ?)`,
  );
  for (const tag of document.tags) {
    insertTag.run(document.id, tag);
  }

  const insertMessage = database.prepare(
    `INSERT INTO messages
      (id, document_id, sequence_number, role, html, plain_text, created_at, source_type)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  document.messages.forEach((message, index) => {
    insertMessage.run(
      message.id,
      document.id,
      index,
      message.role,
      message.html,
      message.plainText,
      message.createdAt,
      message.sourceType,
    );
  });
}

function slugifyProjectName(name: string): string {
  const slug = slugify(name);
  if (slug) {
    return slug;
  }

  return crypto.randomUUID();
}

function ensureProjectRecord(name: string): { id: string; name: string } {
  const normalizedName = name.trim() || "Genel";
  const existing = typedGet<{ id: string; name: string }>(
    `SELECT id, name
     FROM projects
     WHERE name = ?`,
    normalizedName,
  );

  if (existing) {
    return existing;
  }

  const now = new Date().toISOString();
  const insertId = crypto.randomUUID();
  let candidateSlug = slugifyProjectName(normalizedName);
  let suffix = 2;

  while (
    typedGet<{ id: string }>(
      `SELECT id
       FROM projects
       WHERE slug = ?`,
      candidateSlug,
    )
  ) {
    candidateSlug = `${slugifyProjectName(normalizedName)}-${suffix}`;
    suffix += 1;
  }

  getDatabase()
    .prepare(
      `INSERT INTO projects (id, name, slug, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(insertId, normalizedName, candidateSlug, now, now);

  return {
    id: insertId,
    name: normalizedName,
  };
}

function ensureSeedProjects(): void {
  const now = new Date().toISOString();
  const updateSortOrder = getDatabase().prepare(
    `UPDATE projects
     SET sort_order = ?, updated_at = ?
     WHERE id = ?`,
  );

  for (const seedProject of SEED_PROJECTS) {
    const record = ensureProjectRecord(seedProject.name);
    const existing = typedGet<{ sort_order: number }>(
      `SELECT sort_order
       FROM projects
       WHERE id = ?`,
      record.id,
    );

    if ((existing?.sort_order ?? 999) !== seedProject.sortOrder) {
      updateSortOrder.run(seedProject.sortOrder, now, record.id);
    }
  }
}

function mapProjectRow(row: ProjectRow): ContentProject {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    documentCount: row.document_count ?? 0,
  };
}

function mapDocuments(
  documentRows: DocumentRow[],
  tagRows: TagRow[],
  messageRows: MessageRow[],
): ContentDocument[] {
  const documents = new Map<string, ContentDocument>();

  for (const row of documentRows) {
    documents.set(row.id, {
      id: row.id,
      slug: row.slug,
      title: row.title,
      project: row.project,
      projectId: row.project_id,
      projectSortOrder: row.project_sort_order,
      originalSourceUrl: row.original_source_url,
      tags: [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      messages: [],
    });
  }

  for (const row of tagRows) {
    documents.get(row.document_id)?.tags.push(row.tag);
  }

  for (const row of messageRows) {
    documents.get(row.document_id)?.messages.push({
      id: row.id,
      role: row.role,
      html: row.html,
      plainText: row.plain_text,
      createdAt: row.created_at,
      sourceType: row.source_type,
    });
  }

  return documentRows
    .map((row) => documents.get(row.id))
    .filter((document): document is ContentDocument => Boolean(document));
}

export function listDocuments(): ContentDocument[] {
  const documentRows = typedAll<DocumentRow>(
    `SELECT documents.id,
            documents.slug,
            documents.title,
            projects.name AS project,
            documents.project_id,
            sort_order AS project_sort_order,
            documents.original_source_url,
            documents.created_at,
            documents.updated_at
     FROM documents
     INNER JOIN projects ON projects.id = documents.project_id
     ORDER BY sort_order ASC, projects.name COLLATE NOCASE ASC, documents.updated_at DESC`,
  );

  const tagRows = typedAll<TagRow>(
    `SELECT document_id, tag
     FROM document_tags
     ORDER BY tag COLLATE NOCASE ASC`,
  );

  const messageRows = typedAll<MessageRow>(
    `SELECT id, document_id, sequence_number, role, html, plain_text, created_at, source_type
     FROM messages
     ORDER BY document_id ASC, sequence_number ASC`,
  );

  return mapDocuments(documentRows, tagRows, messageRows);
}

export function listProjects(): ContentProject[] {
  ensureSeedProjects();

  const rows = typedAll<ProjectRow>(
    `SELECT projects.id,
            projects.name,
            projects.slug,
            sort_order,
            projects.created_at,
            projects.updated_at,
            COUNT(documents.id) AS document_count
     FROM projects
     LEFT JOIN documents ON documents.project_id = projects.id
     GROUP BY
       projects.id,
       projects.name,
       projects.slug,
       sort_order,
       projects.created_at,
       projects.updated_at
     ORDER BY sort_order ASC, projects.name COLLATE NOCASE ASC`,
  );

  return rows.map(mapProjectRow);
}

export function createProject(name: string, sortOrder?: number): ContentProject {
  const normalizedName = name.trim();
  if (!normalizedName) {
    throw new Error("Project name is required.");
  }

  const normalizedSortOrder = Number.isFinite(sortOrder) ? Number(sortOrder) : 999;

  const existing = typedGet<{ id: string }>(
    `SELECT id
     FROM projects
     WHERE name = ?`,
    normalizedName,
  );

  if (existing) {
    throw new Error("This project already exists.");
  }

  const record = ensureProjectRecord(normalizedName);
  getDatabase()
    .prepare(
      `UPDATE projects
       SET sort_order = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(normalizedSortOrder, new Date().toISOString(), record.id);
  return listProjects().find((project) => project.id === record.id)!;
}

export function updateProject(
  projectId: string,
  name: string,
  sortOrder?: number,
): ContentProject {
  const normalizedName = name.trim();
  if (!normalizedName) {
    throw new Error("Project name is required.");
  }

  const normalizedSortOrder = Number.isFinite(sortOrder) ? Number(sortOrder) : 999;

  return runInTransaction(() => {
    const existing = typedGet<{ id: string; slug: string }>(
      `SELECT id, slug
       FROM projects
       WHERE id = ?`,
      projectId,
    );

    if (!existing) {
      throw new Error("The project to update could not be found.");
    }

    const duplicate = typedGet<{ id: string }>(
      `SELECT id
       FROM projects
       WHERE name = ?
         AND id <> ?`,
      normalizedName,
      projectId,
    );

    if (duplicate) {
      throw new Error("This project name is already in use.");
    }

    const now = new Date().toISOString();
    let candidateSlug = slugifyProjectName(normalizedName);
    let suffix = 2;

    while (
      typedGet<{ id: string }>(
        `SELECT id
         FROM projects
         WHERE slug = ?
           AND id <> ?`,
        candidateSlug,
        projectId,
      )
    ) {
      candidateSlug = `${slugifyProjectName(normalizedName)}-${suffix}`;
      suffix += 1;
    }

    getDatabase()
      .prepare(
        `UPDATE projects
         SET name = ?, slug = ?, sort_order = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(normalizedName, candidateSlug, normalizedSortOrder, now, projectId);

    return listProjects().find((project) => project.id === projectId)!;
  });
}

export function deleteProject(projectId: string): void {
  runInTransaction(() => {
    const existing = typedGet<{ id: string }>(
      `SELECT id
       FROM projects
       WHERE id = ?`,
      projectId,
    );

    if (!existing) {
      throw new Error("The project to delete could not be found.");
    }

    const linkedDocuments = typedGet<{ count: number }>(
      `SELECT COUNT(*) AS count
       FROM documents
       WHERE project_id = ?`,
      projectId,
    );

    if ((linkedDocuments?.count ?? 0) > 0) {
      throw new Error("There are documents linked to this project. Move those documents first.");
    }

    getDatabase()
      .prepare(`DELETE FROM projects WHERE id = ?`)
      .run(projectId);
  });
}

export function reorderProjects(projectIds: string[]): ContentProject[] {
  if (projectIds.length === 0) {
    return listProjects();
  }

  return runInTransaction(() => {
    const existing = typedAll<{ id: string }>(
      `SELECT id
       FROM projects`,
    );

    if (existing.length !== projectIds.length) {
      throw new Error("The project order list is incomplete or invalid.");
    }

    const existingIds = new Set(existing.map((row) => row.id));
    if (projectIds.some((id) => !existingIds.has(id))) {
      throw new Error("The project order list contains an unknown record.");
    }

    const updateStatement = getDatabase().prepare(
      `UPDATE projects
       SET sort_order = ?, updated_at = ?
       WHERE id = ?`,
    );
    const now = new Date().toISOString();

    projectIds.forEach((projectId, index) => {
      updateStatement.run(index + 1, now, projectId);
    });

    return listProjects();
  });
}

export function ensureSeedDocuments(): void {
  ensureSeedProjects();

  const row = typedGet<{ count: number }>(
    `SELECT COUNT(*) AS count FROM documents`,
  );

  if ((row?.count ?? 0) > 0) {
    return;
  }

  runInTransaction(() => {
    for (const document of structuredClone(SEED_DOCUMENTS)) {
      insertDocument(document);
    }
  });
}

function createMessage(
  role: "user" | "assistant",
  html: string,
  sourceType: SaveExchangeInput["sourceType"],
  createdAt: string,
): ContentMessage {
  return {
    id: crypto.randomUUID(),
    role,
    html,
    plainText: htmlToPlainText(html),
    sourceType: sourceType ?? "chatgpt",
    createdAt,
  };
}

function createUniqueSlug(title: string, excludedDocumentId?: string): string {
  const baseSlug = slugify(title);
  let candidate = baseSlug;
  let suffix = 2;

  while (
    (
      excludedDocumentId
        ? (typedGet<{ count: number }>(
            `SELECT COUNT(*) AS count
             FROM documents
             WHERE slug = ?
               AND id <> ?`,
            candidate,
            excludedDocumentId,
          )?.count ?? 0)
        : (typedGet<{ count: number }>(
            `SELECT COUNT(*) AS count FROM documents WHERE slug = ?`,
            candidate,
          )?.count ?? 0)
    ) > 0
  ) {
    candidate = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  return candidate;
}

export function saveExchange(input: SaveExchangeInput): ContentDocument {
  ensureSeedDocuments();

  const now = new Date().toISOString();
  const question = createMessage("user", input.questionHtml, input.sourceType, now);
  const answer = createMessage(
    "assistant",
    input.answerHtml,
    input.sourceType,
    new Date(Date.now() + 1).toISOString(),
  );
  const database = getDatabase();
  const documentId = input.documentId;

  if (documentId) {
    return runInTransaction(() => {
      const existing = typedGet<DocumentRow>(
        `SELECT documents.id,
                documents.slug,
                documents.title,
                projects.name AS project,
                documents.project_id,
                sort_order AS project_sort_order,
                documents.original_source_url,
                documents.created_at,
                documents.updated_at
         FROM documents
         INNER JOIN projects ON projects.id = documents.project_id
         WHERE documents.id = ?`,
        documentId,
      );

      if (!existing) {
        throw new Error("The selected document could not be found.");
      }

      const nextSequence =
        typedGet<{ next_sequence: number }>(
          `SELECT COALESCE(MAX(sequence_number), -1) + 1 AS next_sequence
           FROM messages
           WHERE document_id = ?`,
          documentId,
        )?.next_sequence ?? 0;

      database
        .prepare(`UPDATE documents SET updated_at = ? WHERE id = ?`)
        .run(now, documentId);

      const insertMessage = database.prepare(
        `INSERT INTO messages
          (id, document_id, sequence_number, role, html, plain_text, created_at, source_type)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );

      [question, answer].forEach((message, index) => {
        insertMessage.run(
          message.id,
          documentId,
          nextSequence + index,
          message.role,
          message.html,
          message.plainText,
          message.createdAt,
          message.sourceType,
        );
      });

      return listDocuments().find((document) => document.id === existing.id)!;
    });
  }

  const title = input.title?.trim();
  if (!title) {
    throw new Error("A title is required for a new document.");
  }

  const document: ContentDocument = {
    id: crypto.randomUUID(),
    slug: createUniqueSlug(title),
    title,
    project: input.project?.trim() || "General",
    originalSourceUrl: null,
    tags: input.tags ?? [],
    createdAt: now,
    updatedAt: now,
    messages: [question, answer],
  };

  return runInTransaction(() => {
    insertDocument(document);
    return document;
  });
}

interface ImportedMessageInput {
  role: ContentMessage["role"];
  html: string;
  createdAt?: string;
}

interface SaveImportedDocumentInput {
  title: string;
  project?: string;
  tags?: string[];
  messages: ImportedMessageInput[];
  sourceType?: SaveExchangeInput["sourceType"];
  originalSourceUrl?: string | null;
}

export function saveImportedDocument(
  input: SaveImportedDocumentInput,
): ContentDocument {
  ensureSeedDocuments();

  const title = input.title.trim();
  if (!title) {
    throw new Error("A title is required for the document being imported.");
  }

  if (input.messages.length === 0) {
    throw new Error("At least one message is required for import.");
  }

  const normalizedSourceUrl = input.originalSourceUrl?.trim() || null;
  if (normalizedSourceUrl && !/^https?:\/\//i.test(normalizedSourceUrl)) {
    throw new Error("The original conversation link must start with http:// or https://.");
  }

  const now = new Date().toISOString();
  const baseTime = Date.now();
  const messages = input.messages.map((message, index) =>
    createMessage(
      message.role,
      message.html,
      input.sourceType,
      message.createdAt ?? new Date(baseTime + index).toISOString(),
    ),
  );

  const document: ContentDocument = {
    id: crypto.randomUUID(),
    slug: createUniqueSlug(title),
    title,
    project: input.project?.trim() || "Import",
    originalSourceUrl: normalizedSourceUrl,
    tags: input.tags ?? [],
    createdAt: now,
    updatedAt: now,
    messages,
  };

  return runInTransaction(() => {
    insertDocument(document);
    return document;
  });
}

export function updateDocumentMetadata(
  input: UpdateDocumentInput,
): ContentDocument {
  const normalizedTitle = input.title.trim();
  if (!normalizedTitle) {
    throw new Error("Document title is required.");
  }

  const normalizedProjectId = input.projectId.trim();
  if (!normalizedProjectId) {
    throw new Error("You must select a project.");
  }

  const normalizedSourceUrl = input.originalSourceUrl?.trim() || null;
  if (
    normalizedSourceUrl &&
    !/^https?:\/\//i.test(normalizedSourceUrl)
  ) {
    throw new Error("The original conversation link must start with http:// or https://.");
  }

  return runInTransaction(() => {
    const existing = typedGet<{ id: string }>(
      `SELECT id
       FROM documents
       WHERE id = ?`,
      input.id,
    );

    if (!existing) {
      throw new Error("The document to update could not be found.");
    }

    const project = typedGet<{ id: string }>(
      `SELECT id
       FROM projects
       WHERE id = ?`,
      normalizedProjectId,
    );

    if (!project) {
      throw new Error("The selected project could not be found.");
    }

    const nextSlug = createUniqueSlug(normalizedTitle, input.id);
    const now = new Date().toISOString();

    getDatabase()
      .prepare(
        `UPDATE documents
         SET title = ?,
             slug = ?,
             project_id = ?,
             original_source_url = ?,
             updated_at = ?
         WHERE id = ?`,
      )
      .run(
        normalizedTitle,
        nextSlug,
        normalizedProjectId,
        normalizedSourceUrl,
        now,
        input.id,
      );

    return listDocuments().find((document) => document.id === input.id)!;
  });
}

export function deleteDocument(documentId: string): void {
  runInTransaction(() => {
    const existing = typedGet<{ id: string }>(
      `SELECT id FROM documents WHERE id = ?`,
      documentId,
    );

    if (!existing) {
      throw new Error("The document to delete could not be found.");
    }

    getDatabase().prepare(`DELETE FROM documents WHERE id = ?`).run(documentId);
  });
}
