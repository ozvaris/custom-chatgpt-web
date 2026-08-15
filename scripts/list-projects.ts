import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { cwd, exit } from "node:process";

interface ProjectRow {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  document_count: number;
}

const databasePath =
  process.env.CONTENT_BROWSER_DB_PATH ??
  join(cwd(), "data", "chatgpt-content-browser.sqlite");

try {
  const database = new DatabaseSync(databasePath);
  const rows = database
    .prepare(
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
    )
    .all() as unknown as ProjectRow[];

  console.log(`Database: ${databasePath}`);
  console.log(`Projects: ${rows.length}`);
  console.log("");

  for (const row of rows) {
    console.log(`- ${row.name}`);
    console.log(`  id: ${row.id}`);
    console.log(`  slug: ${row.slug}`);
    console.log(`  sort_order: ${row.sort_order}`);
    console.log(`  documents: ${row.document_count}`);
    console.log(`  created_at: ${row.created_at}`);
    console.log(`  updated_at: ${row.updated_at}`);
    console.log("");
  }
} catch (error) {
  console.error("Project list could not be read.");
  console.error(error instanceof Error ? error.message : String(error));
  exit(1);
}
