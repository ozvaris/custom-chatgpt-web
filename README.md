# ChatGPT Content Browser

A `Next.js + React + SQLite + pnpm` application for storing rich ChatGPT-derived content as structured conversation documents.

Instead of saving content in browser storage, the app keeps everything in a server-side SQLite database. That makes the archive shared across all clients connected to the same database file and avoids data splits between `localhost` and different domains.

## Highlights

- ChatGPT-style sidebar and conversation reading experience
- Create new documents or append new question-answer pairs to existing ones
- Capture rich `text/html` content copied from the browser
- Sanitize HTML with DOMPurify
- Render LaTeX with KaTeX
- Render syntax-highlighted code blocks with highlight.js
- Responsive rendering for tables, lists, quotes, and code blocks
- Search by title, project, tag, and content
- Light and dark theme support
- Persistent SQLite-backed archive
- Project-based grouping and ordering across the archive

## Tech stack

- `Next.js`
- `React`
- `SQLite`
- `pnpm`
- `DOMPurify`
- `KaTeX`
- `highlight.js`

## Requirements

- Node.js `22+`
- pnpm `11.18+`

## Setup

```bash
chmod +x setup.sh
./setup.sh
pnpm dev
```

Open:

```text
http://localhost:3000
```

## Production

```bash
pnpm build
pnpm preview
```

The default preview server runs at `http://localhost:4173`.

For production deployment you can also run:

```bash
pnpm start
```

and place Nginx or Caddy in front of the Next.js server.

## Main flows

```text
Copy from ChatGPT
        ↓
Paste into the /import screen
        ↓
HTML sanitization + normalization
        ↓
Create a new document or append to an existing one
        ↓
SQLite + API routes
        ↓
ChatGPT-style archived conversation view
```

## URL import

The `/import/url` screen supports two fetch modes:

- `Static page`: the server downloads the raw HTML response with `fetch()`
- `Dynamic content`: the app opens the page with Playwright/Chromium and captures the final DOM after JavaScript execution

Dynamic mode supports two browser behaviors:

- `headless`: Chromium runs invisibly
- `headful`: Chromium opens a visible browser window

Dynamic mode also supports scroll strategies:

- `No scroll`: save the currently rendered view
- `Scroll down`: try to load more content in downward infinite-scroll layouts
- `Scroll up`: try to load older content above the current viewport

Read strategies:

- `Do nothing`: only download the HTML
- `Read from stream`: target stream-like data in embedded payloads
- `Read from DOM`: target the rendered visible HTML content

To use dynamic import, install the Playwright browser binary:

```bash
pnpm exec playwright install chromium
```

## Storage

Imported documents are not written into project source files. They are stored in the SQLite database on the server side:

```text
File: data/chatgpt-content-browser.sqlite
Tables: projects, documents, document_tags, messages
```

This means:

- all clients connected to the same server/database see the same archive
- content persists as long as the same database file is used
- the database path can be overridden with `CONTENT_BROWSER_DB_PATH`

## Projects model

The archive now uses `projects` consistently across the active schema, API surface, and seed data.

Current project-related behavior:

- documents belong to a `project_id`
- projects are listed and reordered from `/projects`
- the active API endpoints are `/api/projects` and `/api/projects/reorder`
- sidebar grouping and ordering are driven by project records instead of a legacy text category field

## Documentation

Updated architecture and data-model docs are available here:

- [Architecture](docs/architecture.md)
- [Content Model](docs/content-model.md)
- [JSON Import Protocol](docs/import-from-json-protocol.md)

These documents describe:

- the layered app structure
- the SQLite-backed project/document/message model
- repository responsibilities
- the active API routes
- the `ContentDocument`, `ContentMessage`, and `ContentProject` types
- JSON import behavior and storage mapping

## ChatGPT Conversation Archiver builds

The repository also includes unpacked Chrome/Edge extension builds for archiving ChatGPT conversations.

### v0.4.0

Folder:

- [chatgpt-conversation-archiver-v0.4.0](chatgpt-conversation-archiver-v0.4.0/README.md)

Key points:

- exports the open ChatGPT conversation as `JSON`, `Markdown`, and `ODT`
- expands visible `Show more` controls
- scans long conversations in multiple passes
- preserves `conversation-turn-N` ordering more reliably
- includes diagnostic output for scan quality

### v0.7.1

Folder:

- [chatgpt-conversation-archiver-v0.7.1](chatgpt-conversation-archiver-v0.7.1/README.md)

Key points:

- supports main, branch, and partial archives
- remembers saved archive profiles per conversation/branch context
- supports incremental archive updates
- can write directly to one or two selected folders
- exports each archive as `JSON`, `Markdown`, and `ODT`

## Important directories

```text
src/app/                 Next.js pages
src/app/api/             API routes for SQLite-backed reads and writes
src/components/          React UI components
src/content/             example starter content
src/db/                  SQLite setup and repository layer
src/features/html/       pasted HTML sanitization and normalization
src/lib/                 client-side API helpers
src/types/               document, message, and project data types
docs/                    architecture and data-model documentation
chatgpt-conversation-archiver-v0.4.0/  unpacked extension build
chatgpt-conversation-archiver-v0.7.1/  unpacked extension build
```

## Notes

- This app is designed around a shared server-side archive, not per-browser local storage.
- The active relational model uses `projects`, not the old category naming.
- If you are importing dynamic pages, Playwright/Chromium must be available locally.
