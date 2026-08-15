# ChatGPT Conversation Archiver v0.7.1

An advanced Chrome/Edge extension for archiving ChatGPT conversations as `JSON`, `Markdown`, and `ODT`.

This version goes beyond one-click export. It supports persistent archive profiles, incremental updates, branch-aware archiving, partial archiving from a chosen user message, and direct writing to one or two user-selected folders.

## Highlights

- Save a full ChatGPT conversation as a main archive
- Detect a ChatGPT branch marker and archive that branch separately
- Create partial archives starting from a chosen user message
- Remember saved archives per conversation / branch context
- Update a previously saved archive incrementally from its last saved message
- Export every archive as:
  - `.json`
  - `.md`
  - `.odt`
- Write files directly to one or two selected folders
- Optionally write into custom subfolders under each selected location
- Overwrite existing archive files instead of creating `(1)`, `(2)`, and similar duplicates

## What makes v0.7.x different

Compared with earlier versions, `v0.7.x` adds a real archive workflow instead of just one-time exports.

It keeps track of:

- main archives
- branch archives
- partial archives
- the last saved turn/message position for each archive

That allows you to reopen the same ChatGPT thread later and update only what is new.

## v0.7.1 fix

This release includes a fix for the incremental update flow:

- fixed the `messageKey is not defined` error during `Update selected archive`
- restored ID/turn-based merge logic for combining existing and newly scanned messages

## Archive types

### Main archive

Stores the full conversation as the primary archive profile.

### Branch archive

Automatically finds the ChatGPT branch marker and archives the branch below it as a separate archive profile.

### Partial archive

Can be started manually from a chosen user message using the injected archive anchor UI.

This is not treated as a disposable export. It becomes a saved archive profile that can be updated later.

## Export formats

Each archive writes the same base name in multiple formats:

- `.json` for structured raw archive data
- `.md` for readable/editable text workflows
- `.odt` for office-document style reading and editing

## Direct save locations

One of the biggest improvements in this version is direct writing to user-selected folders.

You can configure:

- one primary save location
- one backup save location
- optional subfolders for each location

Examples:

- local folder on your computer
- synced Google Drive for Desktop folder
- two different archive targets at once

If both locations are enabled, the extension writes the same up-to-date archive bundle to both destinations.

If no custom location is enabled, it falls back to the browser download flow and uses the archive download folder behavior.

## File writing behavior

- Existing archive files are updated in place
- Duplicate numbered copies are not created during updates
- Missing subfolders are created automatically
- If both targets resolve to the same folder, duplicate writing is skipped safely

## Installation

1. Extract this folder.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Enable `Developer mode`.
4. Click `Load unpacked`.
5. Select the `chatgpt-conversation-archiver-v0.7.1` folder.
6. Open a conversation on `https://chatgpt.com/`.
7. Refresh the ChatGPT tab after loading the extension.

## First-time setup

After installation:

1. Open the extension popup.
2. Click `Choose / change save locations`.
3. Select your primary and/or backup folders.
4. Optionally set subfolder paths.
5. Use the test write action on the settings page to confirm permissions.

If browser file-system permission is later reset, you only need to renew permission from the storage/settings page.

## How to use

### Create a new archive

From the popup you can:

- save the full conversation as the main archive
- auto-detect a branch and archive it
- enable per-user-message archive anchors for manual partial archiving

### Update an existing archive

1. Open the same ChatGPT conversation or branch context.
2. Open the popup.
3. Select a saved archive profile.
4. Click `Update selected archive`.

The extension scans only from that archive’s last saved point onward.

## Popup actions

The popup supports actions equivalent to:

- create full main archive
- create auto branch archive
- toggle archive anchors on user messages
- update a selected saved archive
- inspect only
- reset saved archive state for the current conversation/branch

## Diagnostics and status

The extension reports archive and scan status such as:

- archive mode
- total message count
- newly added message count
- user / assistant counts
- last turn index
- number of expanded `Show more` controls
- extra messages found during verification
- active archive/profile state

## Long conversation support

Like the earlier builds, this version still includes the robust scan behavior for long ChatGPT threads:

- expands visible `Show more`
- scans in multiple passes
- preserves `conversation-turn-N` ordering
- removes UI leftovers from exported content
- stores message metadata such as turn index and turn test id

## Options page

The extension includes an options/storage page for managing:

- primary folder handle
- backup folder handle
- permission refresh
- subfolder settings
- write-access test files

Folder handles are persisted locally so you do not need to reselect them every time, unless the browser revokes permission.

## Permissions

This extension uses:

- `activeTab`
- `storage`
- `unlimitedStorage`
- `downloads`
- host permission for `https://chatgpt.com/*`

It also uses the browser file system access flow through stored directory handles for direct writing.

## Limitations

- Works on `https://chatgpt.com/*`
- Depends on ChatGPT’s current DOM structure
- Branch detection depends on the visible branch marker behavior in ChatGPT
- Browser security may hide the full absolute path of selected folders from the extension UI
- If ChatGPT changes its markup, selectors and scan rules may need updates

## Repository notes

- `content.js` handles scanning, archive state, and page-side logic
- `background.js` manages download naming and direct bundle writing
- `storage.js` and `fs-db.js` handle folder selection and persisted directory handles
- `export-utils.js` builds Markdown and ODT outputs

## Intended use

This build is well suited for:

- long-running research threads
- story/worldbuilding archives
- branch-based exploration
- incremental knowledge capture
- mirrored local + cloud-synced backups
