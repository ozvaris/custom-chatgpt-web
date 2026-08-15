import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { cwd, exit } from "node:process";

interface DocumentRow {
  id: string;
  slug: string;
  title: string;
  project_id: string;
  project_name: string;
  created_at: string;
  updated_at: string;
}

const databasePath =
  process.env.CONTENT_BROWSER_DB_PATH ??
  join(cwd(), "data", "chatgpt-content-browser.sqlite");

try {
  const database = new DatabaseSync(databasePath);
  const rows = database
    .prepare(
      `SELECT documents.id,
              documents.slug,
              documents.title,
              documents.project_id,
              projects.name AS project_name,
              documents.created_at,
              documents.updated_at
       FROM documents
      INNER JOIN projects ON projects.id = documents.project_id
       ORDER BY documents.updated_at DESC`,
    )
    .all() as unknown as DocumentRow[];

  console.log(`Database: ${databasePath}`);
  console.log(`Documents: ${rows.length}`);
  console.log("");

  for (const row of rows) {
    console.log(`- ${row.title}`);
    console.log(`  id: ${row.id}`);
    console.log(`  slug: ${row.slug}`);
    console.log(`  project_id: ${row.project_id}`);
    console.log(`  project: ${row.project_name}`);
    console.log(`  created_at: ${row.created_at}`);
    console.log(`  updated_at: ${row.updated_at}`);
    console.log("");
  }
} catch (error) {
  console.error("Document listesi okunamadi.");
  console.error(error instanceof Error ? error.message : String(error));
  exit(1);
}
