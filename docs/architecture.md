# Architecture

## Overview

The application is a local content archive built on top of Next.js App Router. It runs on the server with the Node.js runtime, and SQLite is the persistent data store.

Core decisions:

- content is not stored in browser storage
- the source of truth is the server-side SQLite database
- all clients connected to the same database see the same archive
- ChatGPT origin or domain changes do not split the archive data
- the UI behaves like a single-page flow, while data is loaded through route handlers

## Layers

```text
Next.js App Router
        ↓
React client components
        ↓
content-api helpers
        ↓
API route layer
        ↓
repository / data access layer
        ↓
SQLite
```

Main product flows:

```text
Main archive (/)
  → fetch documents
  → group by project
  → show selected document
  → update metadata / delete

New content (/import)
  → receive question HTML
  → receive answer HTML
  → normalize + sanitize
  → create a new document or append to an existing one

JSON import (/import/json)
  → read the JSON file inside the request
  → parse the conversation structure
  → preserve markdown / LaTeX / code blocks
  → write to SQLite

Projects (/projects)
  → list project records
  → create / update / delete
  → update sort_order via reorder
```

## Terminology

In the codebase, the technical table name is still `projects`, but the product language is now mostly presented as `Projects`.

Because of that, there are two layers:

- database and repository layer: `projects`
- user interface and translation copy: `projects` / `project`

This mapping is intentionally preserved in the current product:

- the `documents.project_id` field technically points to a `projects.id` record
- the user sees that relationship as a "project" in the UI
- some older component and type names still use the `project` name

## Data model

### Active tables

```text
projects
documents
document_tags
messages
```

### projects

This is the technical backing table for project records.

Core fields:

- `id`
- `name`
- `slug`
- `sort_order`
- `created_at`
- `updated_at`

Behavior:

- sidebar groups and the `/projects` screen use this table
- records with smaller `sort_order` values appear first
- the default order value is `999`
- seed records are ensured in the repository layer
- deletion is blocked if documents are still linked to the record

### documents

This is the top-level record for a document.

Core fields:

- `id`
- `slug`
- `title`
- `project_id`
- `original_source_url`
- `created_at`
- `updated_at`

Behavior:

- the old text-based `project` column is no longer part of the active schema
- the project name is read by joining `projects.name`
- `original_source_url` stores source links such as ChatGPT share URLs

### messages

This table stores the messages inside each document's conversation flow.

Core fields:

- `id`
- `document_id`
- `sequence_number`
- `role`
- `html`
- `plain_text`
- `created_at`
- `source_type`

Behavior:

- message order is preserved by `sequence_number`
- `html` is the primary rendered content
- `plain_text` is stored separately for search and copy-related flows

### document_tags

Document tags are stored in a separate table.

Core fields:

- `document_id`
- `tag`

## Repository layer

Main data access entry point:

- [src/db/document-repository.ts](/workspace/files/chatgpt-content-browser/src/db/document-repository.ts)

This layer is responsible for:

- reading documents together with their project names
- ensuring seed project records exist
- inserting new documents
- appending new question-answer pairs to an existing document
- saving JSON import results
- updating document metadata
- deleting documents
- handling project CRUD operations
- bulk-updating project order

Important behaviors:

- `listDocuments()` returns the project name, `project_id`, `project_sort_order`, and messages together
- `ensureProjectRecord()` creates a record from a name or returns the existing one
- `ensureSeedProjects()` keeps seed project sort values aligned
- `createProject()` and `updateProject()` are used for project creation and updates in the UI
- `deleteProject()` blocks deletion if linked documents still exist
- `reorderProjects()` expects the full list to be submitted

## SQLite initialization and migrations

SQLite initialization entry point:

- [src/db/sqlite.ts](/workspace/files/chatgpt-content-browser/src/db/sqlite.ts)

This layer:

- determines the database file path
- creates the parent directory if needed
- creates the base tables
- applies migrations from the old schema to the relational schema
- ensures the required indexes exist

Migration details:

1. Create the `projects` table if it does not exist.
2. Add the `projects.sort_order` column if it does not exist.
3. Run the relation migration if the old `documents.project` text column is present.
4. Create `projects` records from distinct project names.
5. Populate `documents.project_id`.
6. Reassign empty projects to the `Genel` record.
7. Rebuild the `documents` table with the new schema.
8. Recreate `messages` and `document_tags` foreign keys if necessary.
9. Add `documents.original_source_url` if it does not exist.

Default database path:

- `data/chatgpt-content-browser.sqlite`

Override:

- `CONTENT_BROWSER_DB_PATH`

## API surface

Active API routes:

- `/api/documents`
- `/api/exchanges`
- `/api/json-import`
- `/api/projects`
- `/api/projects/reorder`

Responsibilities:

- `/api/documents`
  list documents, update metadata, and delete
- `/api/exchanges`
  add manual HTML question-answer entries
- `/api/json-import`
  import rich JSON conversations
- `/api/projects`
  list, create, update, and delete projects
- `/api/projects/reorder`
  persist project order in bulk

All of these routes:

- run with `runtime = "nodejs"`
- are marked as `dynamic = "force-dynamic"`

## Client data layer

Client-side API helpers:

- [src/lib/content-api.ts](/workspace/files/chatgpt-content-browser/src/lib/content-api.ts)

This layer:

- centralizes `fetch` calls
- applies timeouts
- builds useful error messages from response bodies
- treats the projects API as project operations in product language

Important note:

- even though the route name is technically `/api/projects`, the client helper layer treats those records as projects

## Client screen flows

### Main archive

Main page shell:

- [src/components/app/chat-browser-app.tsx](/workspace/files/chatgpt-content-browser/src/components/app/chat-browser-app.tsx)

Sidebar:

- [src/components/app/sidebar.tsx](/workspace/files/chatgpt-content-browser/src/components/app/sidebar.tsx)

Content view:

- [src/components/content/document-view.tsx](/workspace/files/chatgpt-content-browser/src/components/content/document-view.tsx)

Behavior:

- on startup, the app loads both documents and the project list
- the selected document is stored in the `?document=<id>` query parameter
- the sidebar groups documents by `document.project`
- group order is driven by `projectSortOrder`
- the document view shows the title, project, source link, and message flow
- document metadata can be edited in place

### HTML-based manual import

Page:

- [src/app/import/page.tsx](/workspace/files/chatgpt-content-browser/src/app/import/page.tsx)

Component:

- [src/components/import/import-workspace.tsx](/workspace/files/chatgpt-content-browser/src/components/import/import-workspace.tsx)

Purpose:

- the user pastes question HTML
- the user pastes answer HTML
- the content is normalized
- the content is sanitized
- a new document is created or content is appended to an existing one

### JSON import

Page:

- [src/app/import/json/page.tsx](/workspace/files/chatgpt-content-browser/src/app/import/json/page.tsx)

Component:

- [src/components/import/json-import-shell.tsx](/workspace/files/chatgpt-content-browser/src/components/import/json-import-shell.tsx)

API:

- [src/app/api/json-import/route.ts](/workspace/files/chatgpt-content-browser/src/app/api/json-import/route.ts)

Parser pipeline:

- [src/features/json-import/parse-chat-json.ts](/workspace/files/chatgpt-content-browser/src/features/json-import/parse-chat-json.ts)
- [src/features/json-import/markdown-to-html.ts](/workspace/files/chatgpt-content-browser/src/features/json-import/markdown-to-html.ts)

Behavior:

- the JSON file is not stored permanently on the server
- the file is read from `multipart/form-data`
- content is parsed in memory
- a fallback title can be derived from the filename
- project information can come either from the form or from the parse result
- the result is written directly to SQLite

### Projects / project management

Page:

- [src/app/projects/page.tsx](/workspace/files/chatgpt-content-browser/src/app/projects/page.tsx)

Component:

- [src/components/projects/project-manager-shell.tsx](/workspace/files/chatgpt-content-browser/src/components/projects/project-manager-shell.tsx)

This screen provides:

- create a new project
- update the project name
- edit the `sort number`
- move project panels up / down
- save the order in bulk
- delete a project if it is not linked to any document

## HTML processing and rendering pipeline

```text
Clipboard text/html
        ↓
normalize / plain-text helpers
        ↓
sanitize
        ↓
ContentMessage.html
        ↓
RichHtml renderer
        ├── KaTeX auto-render
        └── highlight.js
```

Related files:

- [src/features/html/normalize-pasted-html.ts](/workspace/files/chatgpt-content-browser/src/features/html/normalize-pasted-html.ts)
- [src/features/html/sanitize-html.ts](/workspace/files/chatgpt-content-browser/src/features/html/sanitize-html.ts)
- [src/components/content/rich-html.tsx](/workspace/files/chatgpt-content-browser/src/components/content/rich-html.tsx)

The goal of this pipeline is to:

- preserve rich HTML copied from ChatGPT
- remove dangerous or unnecessary markup
- enrich LaTeX and code blocks at render time

## Language and i18n architecture

With the latest updates, the application now includes built-in multilingual support.

Main files:

- [src/i18n/settings.ts](/workspace/files/chatgpt-content-browser/src/i18n/settings.ts)
- [src/i18n/resources.ts](/workspace/files/chatgpt-content-browser/src/i18n/resources.ts)
- [src/i18n/client.ts](/workspace/files/chatgpt-content-browser/src/i18n/client.ts)
- [src/components/providers/i18n-provider.tsx](/workspace/files/chatgpt-content-browser/src/components/providers/i18n-provider.tsx)
- [src/components/ui/theme-toggle.tsx](/workspace/files/chatgpt-content-browser/src/components/ui/theme-toggle.tsx)
- [src/locales/tr/common.json](/workspace/files/chatgpt-content-browser/src/locales/tr/common.json)
- [src/locales/en/common.json](/workspace/files/chatgpt-content-browser/src/locales/en/common.json)

Supported locales:

- `tr`
- `en`

Behavior:

- the default locale can be overridden with `NEXT_PUBLIC_DEFAULT_LOCALE`
- invalid locale values fall back safely
- the selected locale is stored in `localStorage` under `content-browser-locale`
- `I18nProvider` resolves the initial locale and applies it to the i18n instance on first load
- the `storage` event is used to sync language changes across browser tabs
- theme and language controls are presented in the same UI block

Product impact of the language updates:

- core UI text now comes from Turkish and English locale resource files
- the archive, import, JSON import, and project management screens use translation keys
- user-facing terminology has shifted from "project" toward "project"

Current-state note:

- the technical route and data layer still use the name `projects`
- translations and buttons use the `Projects` language
- because of that, there is a controlled transition between code terminology and user terminology

## Why there is no dynamic `[slug]` route

Documents are created at runtime and updated frequently.

Because of that, the selected document is managed through a query parameter instead of a route segment:

```text
/?document=<document-id>
```

This approach:

- makes newly created documents visible without a rebuild
- keeps the sidebar and content area in a single-page flow
- keeps client state simpler
- works well with the project-based archive view

## Current product surface

The active product surface includes:

- main archive screen
- manual HTML import
- JSON import
- project management
- theme and language settings

Older import experiments and protocol notes are not part of the active runtime architecture.
