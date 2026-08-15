importScripts('export-utils.js', 'fs-db.js');

const MARKER = '__CGA__';

function cleanFolderName(value) {
  return String(value || 'ChatGPT-Archive')
    .replace(/[<>:"|?*]/g, '_')
    .replace(/\\/g, '/')
    .split('/')
    .filter(part => part && part !== '.' && part !== '..')
    .join('/') || 'ChatGPT-Archive';
}

function cleanFileName(value) {
  return String(value || 'chatgpt-conversation')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180) || 'chatgpt-conversation';
}

chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  const normalized = String(item.filename || '').replace(/\\/g, '/');
  const tentative = normalized.split('/').pop() || '';
  if (!tentative.startsWith(MARKER)) {
    suggest();
    return;
  }

  chrome.storage.local.get({ archiveFolder: 'ChatGPT-Archive' })
    .then(({ archiveFolder }) => {
      const folder = cleanFolderName(archiveFolder);
      const cleanName = tentative.slice(MARKER.length) || 'chatgpt-conversation.md';
      suggest({ filename: `${folder}/${cleanName}`, conflictAction: 'overwrite' });
    })
    .catch(() => {
      const cleanName = tentative.slice(MARKER.length) || 'chatgpt-conversation.md';
      suggest({ filename: cleanName, conflictAction: 'overwrite' });
    });

  return true;
});

async function ensurePermission(handle) {
  if (!handle) return false;
  const opts = { mode: 'readwrite' };
  if (typeof handle.queryPermission === 'function') {
    return (await handle.queryPermission(opts)) === 'granted';
  }
  return true;
}

function normalizeSubfolder(value) {
  return String(value || '')
    .replace(/\\/g, '/')
    .split('/')
    .map(x => x.trim())
    .filter(x => x && x !== '.' && x !== '..')
    .map(x => x.replace(/[<>:"|?*]/g, '_'));
}

async function resolveSubfolder(root, subfolder) {
  let current = root;
  for (const part of normalizeSubfolder(subfolder)) {
    current = await current.getDirectoryHandle(part, { create: true });
  }
  return current;
}

async function writeFile(dir, name, contents) {
  const fileHandle = await dir.getFileHandle(name, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(contents);
  await writable.close();
}

function profileToExportData(profile) {
  const messages = Array.isArray(profile.messages) ? profile.messages : [];
  return {
    schema_version: 4,
    source: 'chatgpt.com',
    title: profile.title || profile.base_name || 'ChatGPT Conversation',
    conversation_id: profile.conversation_id || null,
    source_url: profile.source_url || '',
    exported_at: profile.last_exported_at || profile.updated_at || new Date().toISOString(),
    message_count: messages.length,
    archive_mode: profile.archive_mode || null,
    archive_kind: profile.kind || null,
    archive_id: profile.archive_id || null,
    parent_conversation_id: profile.parent_conversation_id || null,
    anchor_message_id: profile.anchor_message_id || null,
    anchor_turn: Number.isFinite(profile.anchor_turn) ? profile.anchor_turn : null,
    branch_signature: profile.branch_signature || null,
    branch_marker_text: profile.branch_marker_text || null,
    new_message_count: Number.isFinite(profile.new_message_count) ? profile.new_message_count : undefined,
    messages,
    _diagnostics: profile.diagnostics || {}
  };
}

async function configuredTargets() {
  const settings = await chrome.storage.local.get({
    fsPrimaryEnabled: false,
    fsBackupEnabled: false,
    fsPrimaryName: '',
    fsBackupName: '',
    fsPrimarySubfolder: '',
    fsBackupSubfolder: ''
  });
  const targets = [];
  if (settings.fsPrimaryEnabled) targets.push({ key: 'primary', label: 'Primary', name: settings.fsPrimaryName, subfolder: settings.fsPrimarySubfolder });
  if (settings.fsBackupEnabled) targets.push({ key: 'backup', label: 'Backup', name: settings.fsBackupName, subfolder: settings.fsBackupSubfolder });
  return { settings, targets };
}

async function saveBundleFromProfile(profileKey, baseName) {
  const { targets } = await configuredTargets();
  if (!targets.length) {
    return { ok: true, handled: false, saved: [], errors: [], note: 'No custom save location was selected; the Downloads method will be used.' };
  }

  const got = await chrome.storage.local.get(profileKey);
  const profile = got[profileKey];
  if (!profile?.messages) throw new Error('Archive profile was not found; the file could not be written.');
  const data = profileToExportData(profile);
  const base = cleanFileName(baseName || profile.base_name || data.title);
  const json = JSON.stringify(data, null, 2);
  const md = CGAExport.makeMarkdown(data);
  const odt = CGAExport.makeOdtBlob(data);
  const saved = [];
  const errors = [];
  const resolved = [];

  for (const target of targets) {
    try {
      const handle = await CGAFSDB.get(target.key);
      if (!handle) throw new Error('No folder selected.');
      if (!(await ensurePermission(handle))) throw new Error('No write permission. Use "Renew permission" on the Save Locations page.');
      const dir = await resolveSubfolder(handle, target.subfolder);

      // Skip the second write if the same folder was chosen for both targets.
      let duplicate = false;
      for (const r of resolved) {
        if (typeof dir.isSameEntry === 'function' && await dir.isSameEntry(r.dir)) {
          duplicate = true;
          break;
        }
      }
      if (duplicate) {
        saved.push(`${target.label}: same folder (second write skipped)`);
        continue;
      }
      resolved.push({ dir, target });

      await writeFile(dir, `${base}.json`, new Blob([json], { type: 'application/json;charset=utf-8' }));
      await writeFile(dir, `${base}.md`, new Blob([md], { type: 'text/markdown;charset=utf-8' }));
      await writeFile(dir, `${base}.odt`, odt);
      saved.push(`${target.label}: ${target.name || handle.name}${target.subfolder ? '/' + target.subfolder : ''}`);
    } catch (err) {
      errors.push(`${target.label}: ${err?.message || String(err)}`);
    }
  }

  if (!saved.length) {
    return { ok: false, handled: true, saved, errors, error: errors.join(' | ') || 'Could not write to the selected folders.' };
  }
  return {
    ok: true,
    handled: true,
    saved,
    errors,
    note: errors.length
      ? `Archive written to ${saved.join(' + ')}. Warning: ${errors.join(' | ')}`
      : `Archive written to ${saved.join(' + ')}.`
  };
}

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request?.action !== 'CGA_SAVE_PROFILE_BUNDLE') return;
  (async () => {
    try {
      const result = await saveBundleFromProfile(request.profileKey, request.baseName);
      sendResponse(result);
    } catch (err) {
      sendResponse({ ok: false, handled: true, error: err?.message || String(err) });
    }
  })();
  return true;
});
