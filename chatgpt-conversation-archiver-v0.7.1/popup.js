const statusEl = document.getElementById('status');
const archiveStateEl = document.getElementById('archiveState');
const updateButton = document.getElementById('updateArchive');
const toggleButton = document.getElementById('toggleAnchors');
const folderInput = document.getElementById('archiveFolder');
const archiveSelect = document.getElementById('archiveSelect');
const storageStateEl = document.getElementById('storageState');

function setStatus(text) { statusEl.textContent = text; }

async function currentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url?.startsWith('https://chatgpt.com/')) return null;
  return tab;
}

function kindLabel(kind) {
  if (kind === 'main') return 'MAIN';
  if (kind === 'branch') return 'BRANCH';
  return 'PARTIAL';
}

function formatResponse(response) {
  const lines = [];
  if (response.mode) lines.push(`Mode: ${response.mode}`);
  if (Number.isFinite(response.messageCount)) lines.push(`Total messages: ${response.messageCount}`);
  if (Number.isFinite(response.newMessageCount)) lines.push(`Newly added: ${response.newMessageCount}`);
  if (Number.isFinite(response.userCount)) lines.push(`User: ${response.userCount}`);
  if (Number.isFinite(response.assistantCount)) lines.push(`Assistant: ${response.assistantCount}`);
  if (Number.isFinite(response.lastTurn)) lines.push(`Last turn: ${response.lastTurn}`);
  if (Number.isFinite(response.showMoreClicks)) lines.push(`Expanded "Show more": ${response.showMoreClicks}`);
  if (Number.isFinite(response.verificationAdds)) lines.push(`Added during verification pass: ${response.verificationAdds}`);
  if (response.branchFileBase) lines.push(`File: ${response.branchFileBase}`);
  if (response.note) lines.push(response.note);
  return lines.join('\n');
}

async function send(action, payload = {}) {
  const tab = await currentTab();
  if (!tab) {
    setStatus('Open a chatgpt.com conversation tab first.');
    return null;
  }
  try {
    const response = await chrome.tabs.sendMessage(tab.id, { action, ...payload });
    if (!response?.ok) {
      setStatus('Error: ' + (response?.error || 'No response received. Refresh the page and try again.'));
      return response;
    }
    setStatus(formatResponse(response) || 'Done.');
    await refreshState(response.archiveId || null);
    return response;
  } catch (err) {
    setStatus('Connection error. Reload the extension and refresh the ChatGPT page.\n' + err.message);
    return null;
  }
}

function fillArchiveSelect(profiles, activeId, preferredId = null) {
  const keep = preferredId || archiveSelect.value || activeId;
  archiveSelect.innerHTML = '';
  if (!profiles?.length) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'No saved archive';
    archiveSelect.appendChild(opt);
    archiveSelect.disabled = true;
    updateButton.disabled = true;
    return;
  }

  archiveSelect.disabled = false;
  for (const p of profiles) {
    const opt = document.createElement('option');
    opt.value = p.archive_id;
    const turn = Number.isFinite(p.last_turn_index) ? `last t${p.last_turn_index}` : 'turn ?';
    const anchor = Number.isFinite(p.anchor_turn) ? ` · start t${p.anchor_turn}` : '';
    opt.textContent = `[${kindLabel(p.kind)}] ${p.base_name} · ${p.message_count} messages · ${turn}${anchor}`;
    archiveSelect.appendChild(opt);
  }
  if ([...archiveSelect.options].some(o => o.value === keep)) archiveSelect.value = keep;
  else if ([...archiveSelect.options].some(o => o.value === activeId)) archiveSelect.value = activeId;
  updateButton.disabled = false;
}

async function refreshState(preferredId = null) {
  const tab = await currentTab();
  if (!tab) {
    archiveStateEl.textContent = 'A ChatGPT conversation tab is not open.';
    updateButton.disabled = true;
    return;
  }
  try {
    const response = await chrome.tabs.sendMessage(tab.id, { action: 'archive-status' });
    if (!response?.ok) throw new Error(response?.error || 'Status could not be loaded');
    fillArchiveSelect(response.profiles || [], response.activeArchiveId, preferredId);
    if (response.archived) {
      archiveStateEl.textContent = `There are ${response.profiles.length} saved archives for this open thread.\nSelected/active archive: ${response.activeArchiveId || '—'}\nLast turn: ${response.lastTurn ?? '—'}\nLast updated: ${response.updatedAt || '—'}`;
    } else {
      archiveStateEl.textContent = 'This open conversation/branch does not have a saved archive yet.';
    }
    toggleButton.textContent = response.anchorUiEnabled
      ? 'Disable "Archive from here" buttons'
      : 'Enable "Archive from here" buttons on USER messages';
  } catch (err) {
    archiveStateEl.textContent = 'Status could not be loaded. Refresh the page.';
    updateButton.disabled = true;
  }
}


async function refreshStorageState() {
  const s = await chrome.storage.local.get({
    fsPrimaryEnabled:false, fsBackupEnabled:false,
    fsPrimaryName:'', fsBackupName:'',
    fsPrimarySubfolder:'', fsBackupSubfolder:''
  });
  const parts=[];
  if (s.fsPrimaryEnabled) parts.push(`Primary: ${s.fsPrimaryName || 'selected folder'}${s.fsPrimarySubfolder ? '/' + s.fsPrimarySubfolder : ''}`);
  if (s.fsBackupEnabled) parts.push(`Backup: ${s.fsBackupName || 'selected folder'}${s.fsBackupSubfolder ? '/' + s.fsBackupSubfolder : ''}`);
  storageStateEl.textContent = parts.length ? parts.join('\n') : 'No custom folder enabled -> Downloads/ChatGPT-Archive will be used.';
}

async function refreshFolder() {
  const { archiveFolder = 'ChatGPT-Archive' } = await chrome.storage.local.get({ archiveFolder: 'ChatGPT-Archive' });
  folderInput.value = archiveFolder;
}

document.getElementById('fullArchive').addEventListener('click', () => {
  setStatus('Scanning the full conversation in both directions; expanding long messages...');
  send('archive-full');
});

document.getElementById('autoBranch').addEventListener('click', () => {
  setStatus('Looking for ChatGPT’s branch marker and archiving everything below it...');
  send('archive-auto-branch');
});

document.getElementById('updateArchive').addEventListener('click', () => {
  const archiveId = archiveSelect.value;
  if (!archiveId) {
    setStatus('Select a saved archive to update first.');
    return;
  }
  setStatus('Scanning backward from the end only until the selected archive’s last saved message...');
  send('archive-update', { archiveId });
});

toggleButton.addEventListener('click', () => send('toggle-anchor-ui'));

document.getElementById('inspect').addEventListener('click', () => {
  setStatus('Running an inspection scan of the full conversation...');
  send('inspect');
});

document.getElementById('resetState').addEventListener('click', () => send('reset-archive-state'));

document.getElementById('openStorageSettings').addEventListener('click', async () => {
  await chrome.runtime.openOptionsPage();
});

document.getElementById('saveFolder').addEventListener('click', async () => {
  const value = folderInput.value.trim() || 'ChatGPT-Archive';
  await chrome.storage.local.set({ archiveFolder: value });
  setStatus(`Archive subfolder: ${value}`);
});

refreshFolder();
refreshStorageState();
refreshState();
