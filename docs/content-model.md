# Content Model

The active content model treats a document not as a single HTML fragment, but as a conversation record made of ordered messages.

Main types:

- `ContentDocument`
- `ContentMessage`
- `ContentProject`
- `SaveExchangeInput`
- `UpdateDocumentInput`

Source type definitions:

- [src/types/content.ts](/workspace/files/chatgpt-content-browser/src/types/content.ts)

## Model summary

```text
ContentProject
├── id
├── name
├── slug
├── sortOrder
├── createdAt
├── updatedAt
└── documentCount

ContentDocument
├── id
├── slug
├── title
├── project
├── projectId?
├── projectSortOrder?
├── originalSourceUrl?
├── tags[]
├── createdAt
├── updatedAt
└── messages[]
    └── ContentMessage[]
        ├── id
        ├── role
        ├── html
        ├── plainText
        ├── createdAt
        └── sourceType
```

## ContentMessage

Represents a single message in a conversation.

Fields:

- `id`: unique message identifier
- `role`: `user` or `assistant`
- `html`: sanitized rich content that will be rendered
- `plainText`: plain-text counterpart used for search, copy, and summary flows
- `createdAt`: ISO timestamp
- `sourceType`: the kind of input source the message came from

`sourceType` values:

- `chatgpt`
- `manual`
- `other`

Notes:

- user and assistant messages share the same model
- the primary displayed content is the `html` field
- `plainText` is a derived field, especially useful for search

## ContentDocument

This is the top-level record for a conversation document.

Fields:

- `id`: document identifier
- `slug`: readable identifier for URLs and internal references
- `title`: user-visible title
- `project`: joined project name
- `projectId`: technical identifier of the linked project record
- `projectSortOrder`: ordering value used for sidebar grouping
- `originalSourceUrl`: optional ChatGPT share link or other source URL
- `tags`: free-form tag list
- `createdAt`: creation time
- `updatedAt`: last update time
- `messages`: ordered list of messages

Behavior:

- a document can contain more than one question-answer pair
- message order is preserved inside `messages[]`
- sidebar grouping depends on `project` and `projectSortOrder`
- the edit screen can update the title, project, and source link

Important terminology note:

- the model still uses the names `project` and `projectId`
- the same concept is now shown mostly as `project` in the UI

## ContentProject

This is the client-side model for a project record.

Fields:

- `id`: unique identifier
- `name`: user-visible name
- `slug`: normalized unique short name
- `sortOrder`: ordering value
- `createdAt`: creation time
- `updatedAt`: update time
- `documentCount`: number of documents linked to the project

Behavior:

- the `/projects` screen works with this model
- the project selector in the document edit form is populated from these records
- sorting is applied from smallest to largest
- the default sort value is usually treated as `999`

## Input models

### SaveExchangeInput

Input model for the manual HTML import flow.

Fields:

- `documentId?`: target document when appending to an existing document
- `title?`: title when creating a new document
- `project?`: project name when creating a new document
- `tags?`: tags to attach to the new document
- `questionHtml`: HTML content of the user message
- `answerHtml`: HTML content of the assistant message
- `sourceType?`: source type

Behavior:

- if `documentId` exists, content is appended to an existing document
- if `documentId` is missing, a new document is created
- `questionHtml` and `answerHtml` are required

### UpdateDocumentInput

Used for document metadata updates.

Fields:

- `id`: document to update
- `title`: new title
- `projectId`: selected project record
- `originalSourceUrl?`: optional source link

This model updates top-level metadata only, not message content.

## Storage mapping

Client-side models are distributed across the database like this:

- `ContentProject` → `projects`
- `ContentDocument` → `documents`
- `ContentMessage` → `messages`
- `tags` → `document_tags`

Approximate mapping:

```text
projects.id           → ContentDocument.projectId / ContentProject.id
projects.name         → ContentDocument.project / ContentProject.name
projects.sort_order   → ContentDocument.projectSortOrder / ContentProject.sortOrder
documents.original_source_url → ContentDocument.originalSourceUrl
messages.html           → ContentMessage.html
messages.plain_text     → ContentMessage.plainText
messages.source_type    → ContentMessage.sourceType
```

## Flow-based model usage

### Main archive

- `ContentDocument[]` is loaded
- the sidebar groups those records by the `project` field
- `projectSortOrder` determines group order

### Manual HTML import

- the input model is `SaveExchangeInput`
- the question and answer become separate `ContentMessage` records

### JSON import

- parsed conversation messages are produced as `ContentMessage[]`
- the result is saved under a new `ContentDocument`
- the optional source link is written to `originalSourceUrl`

### Project management

- the `/projects` screen works with `ContentProject[]`
- the number of documents is shown via `documentCount`

## Design decisions

- the model represents a conversation, not a flat document
- HTML and plain text are stored together; one is for rendering, the other is for search
- project information lives in a separate table, but the document model also carries the resolved name
- the user-facing `project` language and the technical `project` fields intentionally coexist
