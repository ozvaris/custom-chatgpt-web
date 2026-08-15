# Import From JSON Protocol

## Purpose

This protocol defines how a conversation export file in the `json-chats/...json` format, uploaded by the user, is imported safely and consistently into the application's SQLite archive.

This flow does not use PNG, cropping, question maps, or slices.

The goal of this protocol is:

- a single JSON file is uploaded
- the file is read
- conversation messages are extracted
- rich content is preserved
- image-based messages are skipped
- the conversation is imported into SQLite

## Source format

The input to this protocol is a JSON export file with a structure like this:

```json
{
  "schema_version": 3,
  "source": "chatgpt.com",
  "title": "Bernoulli and Euler transition from n to x",
  "conversation_id": "6a7b12d9-66e4-83eb-a5ed-f97faf696007",
  "source_url": "https://chatgpt.com/share/6a7b12d9-66e4-83eb-a5ed-f97faf696007",
  "exported_at": "2026-08-14T15:24:23.391Z",
  "message_count": 43,
  "messages": [
    {
      "id": "uuid",
      "turn_index": 1,
      "turn_testid": "conversation-turn-1",
      "role": "user",
      "content_text": "plain text",
      "content_markdown": "markdown or rich text",
      "discovered_at": 1786721013016
    }
  ]
}
```

This protocol specifically targets this family of JSON files.

## Core principle

In this import flow:

- a file is uploaded, not a file path
- the source data is the `messages[]` array
- `content_markdown` is the primary source when present
- `content_text` is a helper and fallback source
- image or chart content is not added to the archive as a message

In other words, this is not an OCR flow.
This flow converts an already textual conversation export into the application's content model.

## Supported input

For a file to comply with this protocol, the following conditions are expected:

- it must be a root object
- `schema_version` must exist
- `messages` must be an array
- each message should contain, in a meaningful way, at least:
  - `role`
  - one of `content_text` or `content_markdown`

## Unsupported or skipped content

The following content must not be added to the archive:

- image-only messages
- screenshot-like chart or graph captures
- UI text
- technical diagnostic metadata inside the export
- empty messages

Examples of content that should be skipped:

- `Uploaded an image`
- image-only content with no explanatory text
- `Give Feedback`
- similar UI leftovers

## Message selection rule

Not every record in `messages[]` is automatically imported.

For a record to be included:

- `role` must be `user` or `assistant`
- the content field that generates the message must not be empty
- it must not be image-only or pure UI residue

## Role rule

Only these roles are supported:

- `user`
- `assistant`

Other roles may:

- be ignored
- or be treated as an error

For the initial implementation, the preferred behavior is:

- invalid role = skip the record
- but mention it in the import report

## Content source selection

For each message, content is selected in this order:

1. `content_markdown`
2. `content_text`

Rules:

- if `content_markdown` is not empty, it is the primary source
- if `content_markdown` is not meaningful, `content_text` is used
- if both fields are empty, the message is skipped

## Why markdown is the primary source

The main goal of this protocol is to preserve:

- formulas
- heading structure
- bold and italic emphasis
- code blocks

The field that usually carries this best is `content_markdown`.

Because of that, it is the main interpretation source for writing into SQLite.

## Rich content preservation rules

### Heading preservation

The following should be preserved:

- `#`
- `##`
- `###`

If heading structure exists in the markdown field, it should be converted into the appropriate heading tags during HTML generation.

### Bold and italic preservation

The following should be preserved:

- `**bold**`
- `*italic*`
- inline code where applicable

### List preservation

The following structures should be preserved:

- `-`
- `1.`
- bullet and ordered lists

### Code blocks

The following should be preserved:

- fenced code blocks
- inline code

A code block must never be flattened into a plain paragraph.

### Math and LaTeX

Mathematical content should be preserved carefully in this protocol.

Rules:

- clearly mathematical expressions may be normalized into LaTeX form
- the quality target should match the seed documents
- inline math should remain inline when appropriate
- display equations should remain block-level when appropriate

Example:

- `e = lim (1 + 1/n)^n`
  may be normalized appropriately as
  `\( e = \lim_{n \to \infty} (1 + 1/n)^n \)`

- `dy/dt = ky`
  may be preserved appropriately as
  `\[ \frac{dy}{dt} = ky \]`

Important note:

- the mathematical meaning must not change
- no fabricated OCR-style guessing should be introduced
- but if the source markdown is messy, normalizing it into cleaner LaTeX is acceptable

## Visual content rule

Image-based messages are not a target of this protocol.

If a message:

- contains a graph image reference
- or is only an image-upload event
- or is visually meaningful in the conversation but has no text

then it should be handled like this:

- it is not added to the archive as a normal message
- if needed, a note may record that it was skipped

## Conversion target

The source JSON is not written directly into SQLite.

It is first converted into the application's internal message model:

- `document.title`
- `document.project`
- `document.tags`
- `messages[]`

Then it is written into SQLite through the existing persistence layer.

## Document metadata

When creating a new SQLite document:

- use the source JSON `title` first for the title
- use a fixed import project for the project
- add tags that describe the source type

Recommended values:

- `title`: source JSON `title`
- `project`: `JSON Import`
- `tags`:
  - `chatgpt-json`
  - `rich-import`
  - `json-upload`

## Message format

On the application side, each message stores:

- `role`
- `html`

Because of that, the import layer must:

- convert markdown into safe HTML
- preserve richness during that conversion

## Markdown to HTML rule

The conversion has these goals:

- safe HTML
- a minimal but meaningful tag set
- no risky tags such as script or style

Expected HTML types to preserve:

- `<p>`
- `<h1>` `<h2>` `<h3>`
- `<strong>`
- `<em>`
- `<code>`
- `<pre><code>`
- `<ul>` `<ol>` `<li>`
- `<blockquote>` where appropriate

When converting math into HTML:

- if the current rich content pipeline supports LaTeX,
  LaTeX notation may be preserved
- in other words, it should not remain as raw plain text,
  but be stored in a format the application can process

## Message ordering

Messages should preserve the logical order from the source JSON.

Core rule:

- iterate in array order
- when some messages are skipped, the relative order of the remaining ones must stay intact

## Paired message logic is not required

In this JSON format, the conversation flow may not always be a strict user-assistant-user-assistant pattern.

Because of that:

- the importer should simply follow the existing order
- it should not force artificial pairing

Still, in the typical case:

- user
- assistant

order is preserved.

## Error conditions

The following situations should be treated as errors:

- the file cannot be parsed as JSON
- the `messages` array is missing
- no importable messages remain
- all messages consist only of image or UI content

## Warning conditions

The following situations do not have to stop the import completely:

- some messages were skipped
- some messages had to fall back to `content_text`
- some formulas could not be fully normalized

These situations should be reported, but the file may still be imported.

## Application flow

The page implementing this protocol should follow this flow:

1. the user selects a single `.json` file
2. the file is uploaded
3. the server parses the JSON
4. the source format is validated
5. importable messages are selected
6. markdown and math are normalized
7. safe HTML is generated
8. the conversation is saved into SQLite
9. the created document is returned to the client

## Protocol boundary

This protocol is not:

- a ChatGPT share HTML import
- a PNG OCR import
- a crop or slice flow

This protocol only defines how:

- an uploaded rich ChatGPT JSON export
- is converted into the application's conversation model
- and then written to SQLite

## Summary

The main idea of this protocol is:

- source = export JSON from the `json-chats` family
- transport field = `content_markdown` first
- target = rich conversation import that preserves LaTeX, headings, code, and core formatting
- images = skipped
- result = a new conversation saved into the SQLite archive
