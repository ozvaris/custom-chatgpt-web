const $ = id => document.getElementById(id);

async function getSettings() {
  return chrome.storage.local.get({
    fsPrimaryEnabled: false, fsBackupEnabled: false,
    fsPrimaryName: '', fsBackupName: '',
    fsPrimarySubfolder: '', fsBackupSubfolder: ''
  });
}

async function permissionState(handle) {
  if (!handle) return 'none';
  if (typeof handle.queryPermission !== 'function') return 'unknown';
  try { return await handle.queryPermission({ mode: 'readwrite' }); }
  catch { return 'unknown'; }
}

async function refresh() {
  const s = await getSettings();
  $('primaryEnabled').checked = !!s.fsPrimaryEnabled;
  $('backupEnabled').checked = !!s.fsBackupEnabled;
  $('primarySubfolder').value = s.fsPrimarySubfolder || '';
  $('backupSubfolder').value = s.fsBackupSubfolder || '';
  const p = await CGAFSDB.get('primary');
  const b = await CGAFSDB.get('backup');
  $('primaryStatus').textContent = p ? `Selected folder: ${s.fsPrimaryName || p.name}\nWrite permission: ${await permissionState(p)}\nSubfolder: ${s.fsPrimarySubfolder || '(none)'}` : 'No folder selected.';
  $('backupStatus').textContent = b ? `Selected folder: ${s.fsBackupName || b.name}\nWrite permission: ${await permissionState(b)}\nSubfolder: ${s.fsBackupSubfolder || '(none)'}` : 'No folder selected.';
}

async function choose(key) {
  if (!('showDirectoryPicker' in window)) throw new Error('This browser does not support the folder picker API. Use Chrome or Edge.');
  const handle = await window.showDirectoryPicker({ mode: 'readwrite', id: `cga-${key}` });
  await CGAFSDB.set(key, handle);
  const patch = key === 'primary'
    ? { fsPrimaryEnabled: true, fsPrimaryName: handle.name }
    : { fsBackupEnabled: true, fsBackupName: handle.name };
  await chrome.storage.local.set(patch);
  await refresh();
}

async function renew(key) {
  const handle = await CGAFSDB.get(key);
  if (!handle) throw new Error('Choose a folder first.');
  if (typeof handle.requestPermission === 'function') {
    const state = await handle.requestPermission({ mode: 'readwrite' });
    if (state !== 'granted') throw new Error('Write permission was not granted.');
  }
  await refresh();
}

async function clear(key) {
  await CGAFSDB.del(key);
  if (key === 'primary') await chrome.storage.local.set({ fsPrimaryEnabled:false, fsPrimaryName:'' });
  else await chrome.storage.local.set({ fsBackupEnabled:false, fsBackupName:'' });
  await refresh();
}

async function createSubdir(root, path) {
  let dir = root;
  const parts = String(path || '').replace(/\\/g,'/').split('/').map(x=>x.trim()).filter(x=>x && x!=='.' && x!=='..');
  for (const raw of parts) {
    const part = raw.replace(/[<>:"|?*]/g, '_');
    dir = await dir.getDirectoryHandle(part, { create:true });
  }
  return dir;
}

async function writeTestTarget(key, subfolder) {
  const handle = await CGAFSDB.get(key);
  if (!handle) throw new Error(`${key}: no folder selected.`);
  if (typeof handle.requestPermission === 'function') {
    const state = await handle.requestPermission({mode:'readwrite'});
    if (state !== 'granted') throw new Error(`${key}: write permission was not granted.`);
  }
  const dir = await createSubdir(handle, subfolder);
  const file = await dir.getFileHandle('ChatGPT-Archiver-test.txt', {create:true});
  const w = await file.createWritable();
  await w.write(`ChatGPT Conversation Archiver v0.7 test\n${new Date().toISOString()}\n`);
  await w.close();
  return handle.name + (subfolder ? '/' + subfolder : '');
}

$('choosePrimary').onclick = async () => { try { await choose('primary'); $('globalStatus').textContent='Primary location selected.'; } catch(e){ $('globalStatus').textContent='Error: '+e.message; } };
$('chooseBackup').onclick = async () => { try { await choose('backup'); $('globalStatus').textContent='Backup location selected.'; } catch(e){ $('globalStatus').textContent='Error: '+e.message; } };
$('permissionPrimary').onclick = async () => { try { await renew('primary'); $('globalStatus').textContent='Primary location permission checked.'; } catch(e){ $('globalStatus').textContent='Error: '+e.message; } };
$('permissionBackup').onclick = async () => { try { await renew('backup'); $('globalStatus').textContent='Backup location permission checked.'; } catch(e){ $('globalStatus').textContent='Error: '+e.message; } };
$('clearPrimary').onclick = () => clear('primary');
$('clearBackup').onclick = () => clear('backup');
$('primaryEnabled').onchange = async e => { await chrome.storage.local.set({fsPrimaryEnabled:e.target.checked}); };
$('backupEnabled').onchange = async e => { await chrome.storage.local.set({fsBackupEnabled:e.target.checked}); };
$('savePrimarySub').onclick = async () => { await chrome.storage.local.set({fsPrimarySubfolder:$('primarySubfolder').value.trim()}); await refresh(); $('globalStatus').textContent='Primary subfolder setting saved.'; };
$('saveBackupSub').onclick = async () => { await chrome.storage.local.set({fsBackupSubfolder:$('backupSubfolder').value.trim()}); await refresh(); $('globalStatus').textContent='Backup subfolder setting saved.'; };
$('testWrite').onclick = async () => {
  try {
    const s = await getSettings();
    const out=[];
    if (s.fsPrimaryEnabled) out.push('Primary: '+await writeTestTarget('primary', s.fsPrimarySubfolder));
    if (s.fsBackupEnabled) out.push('Backup: '+await writeTestTarget('backup', s.fsBackupSubfolder));
    if (!out.length) throw new Error('No active custom save location.');
    $('globalStatus').textContent='Test succeeded:\n'+out.join('\n');
    await refresh();
  } catch(e) { $('globalStatus').textContent='Test error: '+e.message; }
};

refresh();
