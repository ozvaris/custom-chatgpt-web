import "server-only";

import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { cwd } from "node:process";
import { DatabaseSync } from "node:sqlite";

declare global {
  var __contentBrowserDb: DatabaseSync | undefined;
}

const databasePath =
  process.env.CONTENT_BROWSER_DB_PATH ??
  join(cwd(), "data", "chatgpt-content-browser.sqlite");

function createDatabase() {
  mkdirSync(dirname(databasePath), { recursive: true });

  const database = new DatabaseSync(databasePath);
  database.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      sort_order INTEGER NOT NULL DEFAULT 999,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
      original_source_url TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS document_tags (
      document_id TEXT NOT NULL,
      tag TEXT NOT NULL,
      PRIMARY KEY (document_id, tag),
      FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      sequence_number INTEGER NOT NULL,
      role TEXT NOT NULL,
      html TEXT NOT NULL,
      plain_text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      source_type TEXT NOT NULL,
      FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_documents_updated_at
      ON documents(updated_at DESC);

    CREATE INDEX IF NOT EXISTS idx_documents_project_id
      ON documents(project_id);

    CREATE INDEX IF NOT EXISTS idx_messages_document_sequence
      ON messages(document_id, sequence_number);

    CREATE INDEX IF NOT EXISTS idx_projects_name
      ON projects(name COLLATE NOCASE);

    CREATE INDEX IF NOT EXISTS idx_projects_sort_order
      ON projects(sort_order ASC, name COLLATE NOCASE ASC);
  `);

  return database;
}

export function getDatabase() {
  globalThis.__contentBrowserDb ??= createDatabase();
  return globalThis.__contentBrowserDb;
}
