# ChatGPT Conversation Archiver v0.4.0

A lightweight Chrome/Edge extension that saves the currently open ChatGPT conversation as `JSON`, `Markdown`, or `ODT`.

This version is focused on long conversations and long messages. It expands visible "Show more" sections, scans the page in both directions, and preserves the real conversation turn order as accurately as possible.

## Features

- Export the current ChatGPT conversation as `JSON`
- Export the current ChatGPT conversation as `Markdown`
- Export the current ChatGPT conversation as `ODT`
- Preserve the real `conversation-turn-N` order instead of relying only on DOM discovery order
- Scan long or virtualized conversations top-to-bottom and bottom-to-top
- Expand visible `Show more` buttons while scanning
- Remove UI leftovers such as `Show more`, `Show less`, and similar controls from exported content
- Include `turn_index` and `turn_testid` metadata for each message
- Report diagnostics when adjacent messages have the same role

## What v0.4.0 improves

- More reliable ordering based on `conversation-turn-N`
- Two-pass verification for long conversations
- Better support for truncated long messages
- Export diagnostics for verification additions and expansion clicks
- ODT export support with basic formatting conversion

## Supported export formats

### JSON

Best if you want structured data for later processing.

Includes fields such as:

- role
- plain text content
- markdown-like content
- discovered timestamp
- turn metadata

### Markdown

Useful for reading, archiving, or importing into note-taking tools.

### ODT

Useful for opening the conversation in LibreOffice or similar word processors.

The ODT export keeps a basic document structure and converts common formatting such as:

- headings
- bold / italic
- blockquotes
- lists
- code blocks
- links

## Installation

1. Download or extract this folder to your computer.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Enable `Developer mode`.
4. Click `Load unpacked`.
5. Select the `chatgpt-conversation-archiver-v0.4.0` folder.
6. Open a conversation on `https://chatgpt.com/`.
7. Refresh the ChatGPT tab after loading the extension.

## How to use

1. Open a ChatGPT conversation page.
2. Click the extension icon.
3. Choose one of these actions:
   - `Scan and download JSON`
   - `Scan and download Markdown`
   - `Scan and download ODT`
   - `Inspect only`

During scanning, the extension may scroll through the conversation and expand visible long-message controls. It is best not to interact heavily with the tab while the scan is running.

## Recommended quick test

Before exporting, use `Inspect only`.

The ideal result is to see messages equivalent to:

- stable message IDs were found
- real conversation-turn order was used
- user/assistant order check is clean

## Diagnostics

The popup reports useful scan details, including:

- total message count
- user count
- assistant count
- whether stable message IDs were found
- whether real turn order was used
- how many extra messages were added during verification
- how many `Show more` expansions were clicked
- whether same-role adjacency warnings were detected

## Limitations

- Works on `https://chatgpt.com/*`
- Depends on the current ChatGPT DOM structure
- Very large or actively changing conversations may still require manual review
- ODT export is intentionally basic and not meant to preserve every visual detail

## Permissions

This extension uses:

- `activeTab`
- host permission for `https://chatgpt.com/*`

It runs a content script on ChatGPT pages in order to read the visible conversation content and trigger downloads.

## Notes

- This is an unpacked extension build intended for local use or development-style installation.
- If ChatGPT changes its markup, selectors may need to be updated in `content.js`.
