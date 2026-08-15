(() => {
  if (window.__chatgptConversationArchiverLoaded) return;
  window.__chatgptConversationArchiverLoaded = true;

  const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  function sanitizeFileName(name) {
    return (name || 'chatgpt-conversation')
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120) || 'chatgpt-conversation';
  }

  function getConversationId() {
    const conversation = location.pathname.match(/\/c\/([^/?#]+)/);
    if (conversation) return conversation[1];
    const shared = location.pathname.match(/\/share\/([^/?#]+)/);
    return shared ? shared[1] : null;
  }

  function getTitle() {
    let title = document.title || 'ChatGPT Conversation';
    title = title.replace(/\s*[|\-–—]\s*ChatGPT\s*$/i, '').trim();
    return title || 'ChatGPT Conversation';
  }

  function findScrollableContainer() {
    const firstMessage = document.querySelector('[data-message-author-role]');
    let el = firstMessage;
    while (el && el !== document.body) {
      const style = getComputedStyle(el);
      if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 100) {
        return el;
      }
      el = el.parentElement;
    }

    const candidates = [...document.querySelectorAll('main, main *')]
      .filter(el => {
        const style = getComputedStyle(el);
        return (style.overflowY === 'auto' || style.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 300;
      })
      .sort((a, b) => b.scrollHeight - a.scrollHeight);

    return candidates[0] || document.scrollingElement || document.documentElement;
  }


  function normalizeUiLabel(text) {
    return (text || '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLocaleLowerCase('tr-TR');
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.bottom >= -40 && rect.top <= innerHeight + 40;
  }

  function isShowMoreControl(el) {
    const labels = [
      'daha fazla göster',
      'devamını göster',
      'show more',
      'read more',
      'continue reading'
    ];
    const candidates = [
      el.innerText,
      el.textContent,
      el.getAttribute?.('aria-label'),
      el.getAttribute?.('title')
    ].map(normalizeUiLabel).filter(Boolean);

    return candidates.some(value => labels.some(label => value === label || value.startsWith(label + ' ')));
  }

  function getConversationTurnForControl(el) {
    return el.closest?.('[data-testid^="conversation-turn-"]') ||
           el.closest?.('article') ||
           null;
  }

  async function expandVisibleTruncatedMessages(state) {
    // ChatGPT can collapse long messages behind "Show more" style controls.
    // Only expand visible controls inside conversation turns so we do not touch
    // similar buttons in the sidebar or elsewhere in the UI.
    const maxRounds = 12;
    let totalClickedThisCall = 0;

    for (let round = 0; round < maxRounds; round++) {
      const controls = [...document.querySelectorAll('button, [role="button"]')]
        .filter(el => isElementVisible(el) && isShowMoreControl(el))
        .filter(el => {
          const turn = getConversationTurnForControl(el);
          return Boolean(turn?.querySelector?.('[data-message-author-role]'));
        });

      if (!controls.length) break;

      let clickedThisRound = 0;
      for (const control of controls) {
        if (!control.isConnected || !isElementVisible(control) || !isShowMoreControl(control)) continue;
        try {
          control.click();
          clickedThisRound++;
          totalClickedThisCall++;
          state.showMoreClicks++;
          await sleep(90);
        } catch (err) {
          state.showMoreErrors++;
        }
      }

      if (!clickedThisRound) break;
      state.showMoreRounds++;
      // Wait for React to commit the expanded content to the DOM.
      await sleep(180);
    }

    return totalClickedThisCall;
  }

  function normalizeText(text) {
    return (text || '')
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function cleanTrailingUiText(text) {
    let value = normalizeText(text);
    const labels = [
      'Daha fazla göster', 'Daha az göster',
      'Devamını göster', 'Daha azını göster',
      'Show more', 'Show less'
    ];
    const escaped = labels.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    const rx = new RegExp(`(?:\\s*(?:${escaped}))+\\s*$`, 'giu');
    value = value.replace(rx, '').trim();
    return value;
  }

  function cloneWithoutUi(root) {
    const clone = root.cloneNode(true);
    clone.querySelectorAll([
      'button', '[role="button"]', 'textarea', 'input', 'select',
      'svg', '[data-testid*="copy"]', '[data-testid*="feedback"]',
      '[aria-label*="Copy"]', '[aria-label*="Kopyala"]'
    ].join(',')).forEach(el => el.remove());
    return clone;
  }

  function basicMarkdown(node) {
    if (!node) return '';
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || '';
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const tag = node.tagName.toLowerCase();
    const children = () => [...node.childNodes].map(basicMarkdown).join('');

    if (['button', 'textarea', 'input', 'select', 'svg'].includes(tag)) return '';
    if (tag === 'br') return '\n';
    if (tag === 'p') return children().trim() + '\n\n';
    if (/^h[1-6]$/.test(tag)) return `${'#'.repeat(Number(tag[1]))} ${children().trim()}\n\n`;
    if (tag === 'strong' || tag === 'b') return `**${children()}**`;
    if (tag === 'em' || tag === 'i') return `*${children()}*`;
    if (tag === 'blockquote') return children().trim().split('\n').map(x => `> ${x}`).join('\n') + '\n\n';
    if (tag === 'code' && node.parentElement?.tagName.toLowerCase() !== 'pre') return `\`${node.textContent || ''}\``;
    if (tag === 'pre') {
      const code = node.textContent || '';
      return `\n\n\`\`\`\n${code.replace(/\n$/, '')}\n\`\`\`\n\n`;
    }
    if (tag === 'li') return `- ${children().trim()}\n`;
    if (tag === 'ul' || tag === 'ol') return '\n' + children() + '\n';
    if (tag === 'a') {
      const href = node.getAttribute('href');
      const label = children().trim() || href || '';
      return href ? `[${label}](${href})` : label;
    }
    return children();
  }

  function getMessageId(node) {
    const candidates = [
      node,
      node.closest('[data-message-id]'),
      node.querySelector('[data-message-id]'),
      node.closest('article')
    ].filter(Boolean);

    for (const el of candidates) {
      const id = el.getAttribute?.('data-message-id') || el.id;
      if (id) return id;
    }
    return null;
  }

  function getTurnInfo(node) {
    const turnEl = node.closest('[data-testid^="conversation-turn-"]') ||
                   node.querySelector('[data-testid^="conversation-turn-"]') ||
                   node.closest('article');
    const testId = turnEl?.getAttribute?.('data-testid') || null;
    const match = testId?.match(/conversation-turn-(\d+)/i);
    return {
      turn_index: match ? Number(match[1]) : null,
      turn_testid: testId
    };
  }

  function findContentRoot(roleNode) {
    const selectors = [
      '.markdown',
      '[class*="markdown"]',
      '.whitespace-pre-wrap',
      '[class*="whitespace-pre-wrap"]',
      '[class*="prose"]'
    ];
    for (const selector of selectors) {
      const found = roleNode.querySelector(selector);
      if (found) return found;
    }
    return roleNode;
  }

  function collectCurrentDom(found, state) {
    const nodes = [...document.querySelectorAll('[data-message-author-role]')];

    for (const node of nodes) {
      const role = node.getAttribute('data-message-author-role');
      if (!['user', 'assistant', 'system', 'tool'].includes(role)) continue;

      const contentRoot = findContentRoot(node);
      const cleanRoot = cloneWithoutUi(contentRoot);
      const text = cleanTrailingUiText(cleanRoot.innerText || cleanRoot.textContent || '');
      if (!text) continue;

      const stableId = getMessageId(node);
      const turn = getTurnInfo(node);
      if (stableId) state.usedStableIds = true;
      if (turn.turn_index !== null) state.usedTurnIndices = true;

      const fallbackKey = `${role}::${text}`;
      const key = stableId
        ? `id:${stableId}`
        : turn.turn_index !== null
          ? `turn:${turn.turn_index}:${role}`
          : `fallback:${fallbackKey}`;

      const markdown = cleanTrailingUiText(normalizeText(basicMarkdown(cleanRoot))) || text;

      if (!found.has(key)) {
        found.set(key, {
          id: stableId,
          turn_index: turn.turn_index,
          turn_testid: turn.turn_testid,
          role,
          content_text: text,
          content_markdown: markdown,
          discovered_at: Date.now(),
          _first_seen_order: state.sequence++
        });
      }
    }
  }

  async function sweep(scroller, found, state, direction) {
    const maxTopNow = () => Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    scroller.scrollTop = direction === 'down' ? 0 : maxTopNow();
    await sleep(900);

    let stuck = 0;
    let iterations = 0;
    const maxIterations = 8000;

    while (iterations++ < maxIterations) {
      const beforeCount = found.size;
      await expandVisibleTruncatedMessages(state);
      collectCurrentDom(found, state);

      const maxTop = maxTopNow();
      const currentTop = scroller.scrollTop;
      const atEdge = direction === 'down'
        ? currentTop >= maxTop - 8
        : currentTop <= 8;

      if (atEdge) {
        await sleep(450);
        await expandVisibleTruncatedMessages(state);
        collectCurrentDom(found, state);
        if (found.size === beforeCount) stuck++;
        else stuck = 0;
        if (stuck >= 3) break;
      } else {
        stuck = 0;
      }

      const step = Math.max(280, Math.floor(scroller.clientHeight * 0.58));
      const nextTop = direction === 'down'
        ? Math.min(maxTop, currentTop + step)
        : Math.max(0, currentTop - step);

      scroller.scrollTop = nextTop;
      await sleep(240);
    }

    await expandVisibleTruncatedMessages(state);
    collectCurrentDom(found, state);
    return iterations;
  }

  function sortMessages(messages) {
    return [...messages].sort((a, b) => {
      const ai = a.turn_index;
      const bi = b.turn_index;
      if (Number.isFinite(ai) && Number.isFinite(bi) && ai !== bi) return ai - bi;
      if (Number.isFinite(ai) && !Number.isFinite(bi)) return -1;
      if (!Number.isFinite(ai) && Number.isFinite(bi)) return 1;
      return a._first_seen_order - b._first_seen_order;
    });
  }

  function buildDiagnostics(messages, state, sweepDownIterations, sweepUpIterations, beforeReverseCount) {
    const turnIndices = messages.map(m => m.turn_index).filter(Number.isFinite);
    const uniqueTurns = new Set(turnIndices);
    const duplicateTurnIndices = turnIndices.filter((x, i, arr) => arr.indexOf(x) !== i);
    const consecutiveSameRole = [];

    for (let i = 1; i < messages.length; i++) {
      const prev = messages[i - 1];
      const cur = messages[i];
      if (['user', 'assistant'].includes(prev.role) && prev.role === cur.role) {
        consecutiveSameRole.push({
          position_1_based: i + 1,
          role: cur.role,
          previous_turn_index: prev.turn_index,
          turn_index: cur.turn_index
        });
      }
    }

    return {
      used_stable_message_ids: state.usedStableIds,
      used_turn_indices: state.usedTurnIndices,
      sorted_by: state.usedTurnIndices ? 'conversation-turn index' : 'first-seen DOM order',
      scan_passes: 2,
      down_scan_iterations: sweepDownIterations,
      up_scan_iterations: sweepUpIterations,
      messages_after_first_pass: beforeReverseCount,
      messages_added_by_verification_pass: messages.length - beforeReverseCount,
      show_more_clicks: state.showMoreClicks,
      show_more_expansion_rounds: state.showMoreRounds,
      show_more_errors: state.showMoreErrors,
      turn_index_count: turnIndices.length,
      unique_turn_index_count: uniqueTurns.size,
      duplicate_turn_indices: [...new Set(duplicateTurnIndices)],
      consecutive_same_role_warnings: consecutiveSameRole,
      selector: '[data-message-author-role]'
    };
  }

  async function scanConversation() {
    const scroller = findScrollableContainer();
    const found = new Map();
    const state = { usedStableIds: false, usedTurnIndices: false, sequence: 0, showMoreClicks: 0, showMoreRounds: 0, showMoreErrors: 0 };

    const originalTop = scroller.scrollTop;
    const originalBehavior = scroller.style?.scrollBehavior;
    if (scroller.style) scroller.style.scrollBehavior = 'auto';

    const downIterations = await sweep(scroller, found, state, 'down');
    const beforeReverseCount = found.size;
    const upIterations = await sweep(scroller, found, state, 'up');

    const sorted = sortMessages([...found.values()]);
    const diagnostics = buildDiagnostics(sorted, state, downIterations, upIterations, beforeReverseCount);

    scroller.scrollTop = Math.min(originalTop, Math.max(0, scroller.scrollHeight - scroller.clientHeight));
    if (scroller.style) scroller.style.scrollBehavior = originalBehavior || '';

    const messages = sorted.map(({ _first_seen_order, ...m }) => m);

    return {
      schema_version: 3,
      source: 'chatgpt.com',
      title: getTitle(),
      conversation_id: getConversationId(),
      source_url: location.href,
      exported_at: new Date().toISOString(),
      message_count: messages.length,
      messages,
      _diagnostics: diagnostics
    };
  }


  function archiveScopeId() {
    return getConversationId() || location.href;
  }

  function legacyArchiveStorageKey() {
    return `cga:archive:${archiveScopeId()}`;
  }

  function archiveRegistryKey() {
    return `cga:registry:${archiveScopeId()}`;
  }

  function archiveProfileKey(archiveId) {
    return `cga:profile:${archiveScopeId()}:${archiveId}`;
  }

  function safeArchiveId(value) {
    return String(value || 'archive')
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 120) || 'archive';
  }

  function profileSummary(profile) {
    return {
      archive_id: profile.archive_id,
      kind: profile.kind || 'partial',
      base_name: profile.base_name || profile.title || 'ChatGPT Conversation',
      message_count: profile.message_count || profile.messages?.length || 0,
      last_turn_index: profile.last_turn_index ?? null,
      anchor_turn: profile.anchor_turn ?? null,
      updated_at: profile.updated_at || null
    };
  }

  async function ensureArchiveRegistry() {
    const key = archiveRegistryKey();
    const result = await chrome.storage.local.get([key, legacyArchiveStorageKey()]);
    let registry = result[key];
    if (!registry) {
      registry = { schema_version: 1, active_archive_id: null, profiles: {} };
    }

    // Silently migrate the v0.5 main archive record into the v0.6 profile system.
    const legacy = result[legacyArchiveStorageKey()];
    if (legacy?.messages?.length && !registry.profiles?.main) {
      const last = legacy.messages[legacy.messages.length - 1] || null;
      const profile = {
        ...legacy,
        schema_version: 2,
        archive_id: 'main',
        kind: 'main',
        base_name: legacy.title || getTitle(),
        created_at: legacy.created_at || new Date().toISOString(),
        updated_at: legacy.updated_at || new Date().toISOString(),
        last_message_id: legacy.last_message_id || last?.id || null,
        last_turn_index: legacy.last_turn_index ?? (Number.isFinite(last?.turn_index) ? last.turn_index : null)
      };
      registry.profiles = registry.profiles || {};
      registry.profiles.main = profileSummary(profile);
      registry.active_archive_id = registry.active_archive_id || 'main';
      await chrome.storage.local.set({
        [archiveProfileKey('main')]: profile,
        [key]: registry
      });
    } else {
      registry.profiles = registry.profiles || {};
      await chrome.storage.local.set({ [key]: registry });
    }
    return registry;
  }

  async function listArchiveProfiles() {
    const registry = await ensureArchiveRegistry();
    return {
      active_archive_id: registry.active_archive_id || null,
      profiles: Object.values(registry.profiles || {})
        .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')))
    };
  }

  async function getArchiveProfile(archiveId = null) {
    const registry = await ensureArchiveRegistry();
    const id = safeArchiveId(archiveId || registry.active_archive_id || 'main');
    const result = await chrome.storage.local.get(archiveProfileKey(id));
    return result[archiveProfileKey(id)] || null;
  }

  async function setActiveArchiveProfile(archiveId) {
    const registry = await ensureArchiveRegistry();
    const id = safeArchiveId(archiveId);
    if (!registry.profiles?.[id]) return false;
    registry.active_archive_id = id;
    await chrome.storage.local.set({ [archiveRegistryKey()]: registry });
    return true;
  }

  async function saveArchiveProfile(data, options = {}) {
    const registry = await ensureArchiveRegistry();
    const archiveId = safeArchiveId(options.archiveId || data.archive_id || 'main');
    const previousResult = await chrome.storage.local.get(archiveProfileKey(archiveId));
    const previous = previousResult[archiveProfileKey(archiveId)] || null;
    const last = data.messages[data.messages.length - 1] || null;
    const profile = {
      schema_version: 2,
      archive_id: archiveId,
      kind: options.kind || previous?.kind || data.archive_kind || (archiveId === 'main' ? 'main' : 'partial'),
      base_name: options.baseName || previous?.base_name || sanitizeFileName(data.title),
      title: data.title,
      conversation_id: data.conversation_id,
      source_url: data.source_url,
      archive_mode: data.archive_mode || previous?.archive_mode || null,
      parent_conversation_id: data.parent_conversation_id || previous?.parent_conversation_id || null,
      anchor_message_id: data.anchor_message_id ?? previous?.anchor_message_id ?? null,
      anchor_turn: data.anchor_turn ?? previous?.anchor_turn ?? null,
      branch_signature: data.branch_signature || previous?.branch_signature || null,
      branch_marker_text: data.branch_marker_text || previous?.branch_marker_text || null,
      created_at: previous?.created_at || data.exported_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
      last_exported_at: data.exported_at || new Date().toISOString(),
      diagnostics: data._diagnostics || previous?.diagnostics || {},
      new_message_count: Number.isFinite(data.new_message_count) ? data.new_message_count : null,
      messages: data.messages,
      message_count: data.messages.length,
      last_message_id: last?.id || null,
      last_turn_index: Number.isFinite(last?.turn_index) ? last.turn_index : null
    };

    registry.profiles = registry.profiles || {};
    registry.profiles[archiveId] = profileSummary(profile);
    registry.active_archive_id = archiveId;
    await chrome.storage.local.set({
      [archiveProfileKey(archiveId)]: profile,
      [archiveRegistryKey()]: registry
    });
    return profile;
  }

  async function resetArchiveState() {
    const registry = await ensureArchiveRegistry();
    const keys = Object.keys(registry.profiles || {}).map(id => archiveProfileKey(id));
    keys.push(archiveRegistryKey(), legacyArchiveStorageKey());
    await chrome.storage.local.remove(keys);
  }

  function messageKey(m) {
    if (m?.id) return `id:${m.id}`;
    if (Number.isFinite(m?.turn_index)) return `turn:${m.turn_index}:${m.role}`;
    return `fallback:${m?.role || ''}:${m?.content_text || ''}`;
  }

  function mergeMessages(existing, incoming) {
    const map = new Map();
    for (const m of existing || []) map.set(messageKey(m), m);
    for (const m of incoming || []) map.set(messageKey(m), m);
    return sortMessages([...map.values()].map((m, i) => ({ ...m, _first_seen_order: i })))
      .map(({ _first_seen_order, ...m }) => m);
  }

  function makeDataFromMessages(messages, extra = {}) {
    return {
      schema_version: 4,
      source: 'chatgpt.com',
      title: getTitle(),
      conversation_id: getConversationId(),
      source_url: location.href,
      exported_at: new Date().toISOString(),
      message_count: messages.length,
      messages,
      ...extra
    };
  }

  function anchorReached(found, anchor) {
    const values = [...found.values()];
    if (anchor?.id) return values.some(m => m.id === anchor.id);
    if (Number.isFinite(anchor?.turn_index)) return values.some(m => Number.isFinite(m.turn_index) && m.turn_index <= anchor.turn_index);
    return false;
  }

  async function scanUpFromBottomUntilAnchor(scroller, found, state, anchor) {
    const maxTopNow = () => Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    scroller.scrollTop = maxTopNow();
    await sleep(700);
    let iterations = 0;
    let stuck = 0;
    while (iterations++ < 8000) {
      const before = found.size;
      await expandVisibleTruncatedMessages(state);
      collectCurrentDom(found, state);
      if (anchorReached(found, anchor)) return { foundAnchor: true, iterations };

      const currentTop = scroller.scrollTop;
      if (currentTop <= 8) {
        if (found.size === before) stuck++; else stuck = 0;
        if (stuck >= 3) break;
      }
      const step = Math.max(300, Math.floor(scroller.clientHeight * 0.62));
      scroller.scrollTop = Math.max(0, currentTop - step);
      await sleep(220);
    }
    await expandVisibleTruncatedMessages(state);
    collectCurrentDom(found, state);
    return { foundAnchor: anchorReached(found, anchor), iterations };
  }

  async function scanDownFromCurrent(scroller, found, state) {
    const maxTopNow = () => Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    let iterations = 0;
    let stuck = 0;
    while (iterations++ < 8000) {
      const before = found.size;
      await expandVisibleTruncatedMessages(state);
      collectCurrentDom(found, state);
      const maxTop = maxTopNow();
      const currentTop = scroller.scrollTop;
      if (currentTop >= maxTop - 8) {
        if (found.size === before) stuck++; else stuck = 0;
        if (stuck >= 3) break;
      } else {
        stuck = 0;
      }
      const step = Math.max(300, Math.floor(scroller.clientHeight * 0.62));
      scroller.scrollTop = Math.min(maxTop, currentTop + step);
      await sleep(220);
    }
    await expandVisibleTruncatedMessages(state);
    collectCurrentDom(found, state);
    return iterations;
  }

  async function scanIncremental(archive) {
    if (!archive?.messages?.length) throw new Error('Use "Save full conversation as main archive" for this conversation first.');
    const anchor = { id: archive.last_message_id, turn_index: archive.last_turn_index };
    if (!anchor.id && !Number.isFinite(anchor.turn_index)) throw new Error('The previous archive has no reliable last-message marker. A full scan is required.');

    const scroller = findScrollableContainer();
    const found = new Map();
    const state = { usedStableIds: false, usedTurnIndices: false, sequence: 0, showMoreClicks: 0, showMoreRounds: 0, showMoreErrors: 0 };
    const originalTop = scroller.scrollTop;
    const originalBehavior = scroller.style?.scrollBehavior;
    if (scroller.style) scroller.style.scrollBehavior = 'auto';

    const up = await scanUpFromBottomUntilAnchor(scroller, found, state, anchor);
    if (!up.foundAnchor) {
      scroller.scrollTop = originalTop;
      if (scroller.style) scroller.style.scrollBehavior = originalBehavior || '';
      if (anchor.id) throw new Error('The last saved message could not be found in this open thread. You are probably on a different branch; use the "Archive from here" button on the relevant USER message.');
      throw new Error('The last saved turn could not be found. A full scan may be required.');
    }

    const beforeVerify = found.size;
    const downIterations = await scanDownFromCurrent(scroller, found, state);
    const sorted = sortMessages([...found.values()]);
    let newMessages;
    if (anchor.id) {
      const idx = sorted.findIndex(m => m.id === anchor.id);
      newMessages = idx >= 0 ? sorted.slice(idx + 1) : [];
    } else {
      newMessages = sorted.filter(m => Number.isFinite(m.turn_index) && m.turn_index > anchor.turn_index);
    }
    const cleanedNew = newMessages.map(({ _first_seen_order, ...m }) => m);
    const merged = mergeMessages(archive.messages, cleanedNew);

    scroller.scrollTop = Math.min(originalTop, Math.max(0, scroller.scrollHeight - scroller.clientHeight));
    if (scroller.style) scroller.style.scrollBehavior = originalBehavior || '';

    return makeDataFromMessages(merged, {
      archive_mode: 'incremental-update',
      new_message_count: cleanedNew.length,
      _diagnostics: {
        used_stable_message_ids: state.usedStableIds,
        used_turn_indices: state.usedTurnIndices,
        scan_passes: 2,
        update_anchor_message_id: anchor.id,
        update_anchor_turn: anchor.turn_index,
        upward_scan_iterations: up.iterations,
        downward_verification_iterations: downIterations,
        messages_added_by_verification_pass: found.size - beforeVerify,
        show_more_clicks: state.showMoreClicks,
        show_more_errors: state.showMoreErrors,
        consecutive_same_role_warnings: []
      }
    });
  }

  function getTurnElementFromRoleNode(roleNode) {
    return roleNode?.closest?.('[data-testid^="conversation-turn-"]') || roleNode?.closest?.('article') || roleNode;
  }

  function getAnchorInfoFromUserNode(roleNode) {
    const turn = getTurnInfo(roleNode);
    return {
      id: getMessageId(roleNode),
      turn_index: turn.turn_index,
      turn_testid: turn.turn_testid
    };
  }

  async function scanFromAnchor(anchor, turnElement, options = {}) {
    const scroller = findScrollableContainer();
    const found = new Map();
    const state = { usedStableIds: false, usedTurnIndices: false, sequence: 0, showMoreClicks: 0, showMoreRounds: 0, showMoreErrors: 0 };
    const originalTop = scroller.scrollTop;
    const originalBehavior = scroller.style?.scrollBehavior;
    if (scroller.style) scroller.style.scrollBehavior = 'auto';

    turnElement?.scrollIntoView?.({ block: 'start', behavior: 'auto' });
    await sleep(500);
    await expandVisibleTruncatedMessages(state);
    collectCurrentDom(found, state);
    const downIterations = await scanDownFromCurrent(scroller, found, state);
    const beforeVerify = found.size;
    const up = await scanUpFromBottomUntilAnchor(scroller, found, state, anchor);
    if (!up.foundAnchor) {
      scroller.scrollTop = originalTop;
      if (scroller.style) scroller.style.scrollBehavior = originalBehavior || '';
      throw new Error('The selected start message could not be found during the verification pass.');
    }

    const sorted = sortMessages([...found.values()]);
    let idx = -1;
    if (anchor.id) idx = sorted.findIndex(m => m.id === anchor.id);
    if (idx < 0 && Number.isFinite(anchor.turn_index)) {
      idx = sorted.findIndex(m => m.turn_index === anchor.turn_index && (!options.requireUser || m.role === 'user'));
    }
    if (idx < 0) throw new Error('The start message could not be found in the scanned content.');
    if (options.requireUser && sorted[idx]?.role !== 'user') throw new Error('A manual start point can only be a USER message.');

    const branchMessages = sorted.slice(idx).map(({ _first_seen_order, ...m }) => m);
    const firstAssistant = branchMessages.find((m, i) => i > 0 && m.role === 'assistant');
    const signatureSource = firstAssistant?.id || branchMessages[0]?.id || branchMessages[branchMessages.length - 1]?.id || `turn-${anchor.turn_index ?? 'x'}`;
    const signature = String(signatureSource).replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'branch';

    scroller.scrollTop = Math.min(originalTop, Math.max(0, scroller.scrollHeight - scroller.clientHeight));
    if (scroller.style) scroller.style.scrollBehavior = originalBehavior || '';

    return makeDataFromMessages(branchMessages, {
      archive_mode: options.archiveMode || 'partial-from-anchor',
      archive_kind: options.archiveKind || 'partial',
      parent_conversation_id: getConversationId(),
      anchor_message_id: anchor.id || null,
      anchor_turn: anchor.turn_index,
      branch_signature: signature,
      branch_marker_text: options.branchMarkerText || null,
      _diagnostics: {
        used_stable_message_ids: state.usedStableIds,
        used_turn_indices: state.usedTurnIndices,
        scan_passes: 2,
        downward_scan_iterations: downIterations,
        upward_verification_iterations: up.iterations,
        messages_added_by_verification_pass: found.size - beforeVerify,
        show_more_clicks: state.showMoreClicks,
        show_more_errors: state.showMoreErrors,
        consecutive_same_role_warnings: []
      }
    });
  }

  function normalizeBranchMarkerText(text) {
    return normalizeUiLabel(text).replace(/\s+/g, ' ');
  }

  function isBranchMarkerText(text) {
    const value = normalizeBranchMarkerText(text);
    if (!value || value.length > 260) return false;
    const patterns = [
      /üzerinden branch oluşturuldu/i,
      /branch oluşturuldu/i,
      /branched from/i,
      /branch created from/i,
      /created a branch from/i
    ];
    return patterns.some(rx => rx.test(value));
  }

  function findBranchMarkerElement() {
    const main = document.querySelector('main') || document.body;
    const candidates = [...main.querySelectorAll('div, section, p, span')]
      .filter(el => !el.closest('[data-message-author-role]'))
      .filter(el => isBranchMarkerText(el.innerText || el.textContent || ''))
      .filter(el => {
        const text = normalizeBranchMarkerText(el.innerText || el.textContent || '');
        return text.length > 0 && text.length <= 260;
      });

    if (!candidates.length) return null;
    // Prefer the narrowest container and the last marker in the DOM to reduce
    // repeated matches from parent containers.
    const minimal = candidates.filter(el => !candidates.some(other => other !== el && el.contains(other)));
    return (minimal.length ? minimal : candidates).at(-1) || null;
  }

  function firstMessageAfterElement(marker) {
    const messages = [...document.querySelectorAll('[data-message-author-role]')];
    for (const node of messages) {
      const turnEl = getTurnElementFromRoleNode(node);
      if (!turnEl) continue;
      const pos = marker.compareDocumentPosition(turnEl);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return { roleNode: node, turnEl };
    }
    return null;
  }

  async function scanFromAutomaticBranchMarker() {
    let marker = findBranchMarkerElement();
    if (!marker) {
      // The marker may be virtualized in older content; probe upward briefly.
      const scroller = findScrollableContainer();
      const originalTop = scroller.scrollTop;
      const originalBehavior = scroller.style?.scrollBehavior;
      if (scroller.style) scroller.style.scrollBehavior = 'auto';
      let iterations = 0;
      while (!marker && iterations++ < 80 && scroller.scrollTop > 8) {
        scroller.scrollTop = Math.max(0, scroller.scrollTop - Math.max(500, Math.floor(scroller.clientHeight * 0.9)));
        await sleep(180);
        marker = findBranchMarkerElement();
      }
      if (!marker) {
        scroller.scrollTop = originalTop;
        if (scroller.style) scroller.style.scrollBehavior = originalBehavior || '';
        throw new Error('No automatic branch marker was found in this open conversation. You can use the manual "Archive from here" action instead.');
      }
      if (scroller.style) scroller.style.scrollBehavior = originalBehavior || '';
    }

    marker.scrollIntoView?.({ block: 'center', behavior: 'auto' });
    await sleep(350);
    const next = firstMessageAfterElement(marker);
    if (!next) throw new Error('No archivable message was found below the branch marker.');
    const anchor = getAnchorInfoFromUserNode(next.roleNode);
    const markerText = normalizeText(marker.innerText || marker.textContent || '');
    const data = await scanFromAnchor(anchor, next.turnEl, {
      requireUser: false,
      archiveMode: 'branch-from-marker',
      archiveKind: 'branch',
      branchMarkerText: markerText
    });
    return data;
  }

  function archiveDownloadName(filename) {
    return `__CGA__${filename}`;
  }

  async function downloadArchiveBundle(data, baseOverride = null, archiveIdOverride = null) {
    const base = sanitizeFileName(baseOverride || data.title);
    const archiveId = archiveIdOverride || data.archive_id || 'main';
    const profileKey = archiveProfileKey(archiveId);
    let result = null;
    try {
      result = await chrome.runtime.sendMessage({
        action: 'CGA_SAVE_PROFILE_BUNDLE',
        profileKey,
        baseName: base
      });
    } catch (_) {
      result = null;
    }

    if (result?.handled) {
      if (!result.ok) throw new Error(result.error || 'Could not write to the selected save location.');
      data._save_note = result.note || '';
      return { base, storageNote: result.note || '' };
    }

    // If no custom folder is selected, keep using the legacy Downloads method for backward compatibility.
    downloadText(archiveDownloadName(`${base}.json`), JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
    downloadText(archiveDownloadName(`${base}.md`), makeMarkdown(data), 'text/markdown;charset=utf-8');
    downloadBlob(archiveDownloadName(`${base}.odt`), makeOdtBlob(data));
    return { base, storageNote: 'No custom save location was selected; saved to the Downloads folder.' };
  }

  function branchBaseName(data) {
    const turn = Number.isFinite(data.anchor_turn) ? `t${data.anchor_turn}` : 'tX';
    return `${data.title} - branch-${turn}-${data.branch_signature || 'branch'}`;
  }

  function branchArchiveId(data, prefix = 'branch') {
    const turn = Number.isFinite(data.anchor_turn) ? `t${data.anchor_turn}` : 'tX';
    return safeArchiveId(`${prefix}-${turn}-${data.branch_signature || 'branch'}`);
  }

  let anchorUiEnabled = false;

  function removeAnchorButtons() {
    document.querySelectorAll('.cga-anchor-button').forEach(el => el.remove());
  }

  function addAnchorButtons() {
    if (!anchorUiEnabled) return;
    const users = [...document.querySelectorAll('[data-message-author-role="user"]')];
    for (const roleNode of users) {
      const turnEl = getTurnElementFromRoleNode(roleNode);
      if (!turnEl || turnEl.querySelector('.cga-anchor-button')) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'cga-anchor-button';
      button.textContent = '↳ Archive from here';
      button.title = 'Save everything below the current branch, including this USER message, as JSON + Markdown + ODT';
      Object.assign(button.style, {
        margin: '6px 0 4px 8px', padding: '4px 8px', fontSize: '11px', borderRadius: '999px',
        border: '1px solid rgba(120,120,120,.55)', background: 'rgba(255,255,255,.92)', color: '#333', cursor: 'pointer', zIndex: 4
      });
      button.addEventListener('click', async (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (button.disabled) return;
        button.disabled = true;
        const old = button.textContent;
        button.textContent = 'Scanning...';
        try {
          const anchor = getAnchorInfoFromUserNode(roleNode);
          const data = await scanFromAnchor(anchor, turnEl, { requireUser: true, archiveMode: 'partial-from-user-message', archiveKind: 'partial' });
          const base = branchBaseName(data);
          const archiveId = `partial-${Number.isFinite(data.anchor_turn) ? `t${data.anchor_turn}` : 'tX'}-${data.branch_signature || 'branch'}`;
          data.archive_id = archiveId;
          await saveArchiveProfile(data, { archiveId, kind: 'partial', baseName: base });
          const saveResult = await downloadArchiveBundle(data, base, archiveId);
          button.title = saveResult.storageNote || button.title;
          button.textContent = 'Archived ✓';
          setTimeout(() => { button.textContent = old; button.disabled = false; }, 1800);
        } catch (err) {
          button.textContent = 'Error';
          button.title = err?.message || String(err);
          setTimeout(() => { button.textContent = old; button.disabled = false; }, 2500);
        }
      });
      const host = roleNode.parentElement || roleNode;
      host.appendChild(button);
    }
  }

  const anchorObserver = new MutationObserver(() => {
    if (anchorUiEnabled) addAnchorButtons();
  });
  anchorObserver.observe(document.documentElement, { childList: true, subtree: true });

  chrome.storage.local.get({ anchorUiEnabled: false }).then(({ anchorUiEnabled: enabled }) => {
    anchorUiEnabled = Boolean(enabled);
    if (anchorUiEnabled) addAnchorButtons();
  });

  function makeMarkdown(data) {
    const lines = [];
    lines.push(`# ${data.title}`);
    lines.push('');
    lines.push(`- Source: ${data.source_url}`);
    lines.push(`- Conversation ID: ${data.conversation_id || 'none'}`);
    lines.push(`- Exported at: ${data.exported_at}`);
    lines.push(`- Message count: ${data.message_count}`);
    if (data.archive_mode) lines.push(`- Archive mode: ${data.archive_mode}`);
    if (data.archive_id) lines.push(`- Archive ID: ${data.archive_id}`);
    if (Number.isFinite(data.anchor_turn)) lines.push(`- Anchor turn: ${data.anchor_turn}`);
    if (data.anchor_message_id) lines.push(`- Anchor message ID: ${data.anchor_message_id}`);
    if (data.branch_marker_text) lines.push(`- Branch marker: ${data.branch_marker_text.replace(/\s+/g, ' ').trim()}`);
    lines.push('');

    data.messages.forEach((m, i) => {
      const turn = Number.isFinite(m.turn_index) ? ` · turn ${m.turn_index}` : '';
      lines.push(`## ${String(i + 1).padStart(4, '0')} — ${m.role.toUpperCase()}${turn}`);
      lines.push('');
      lines.push(m.content_markdown || m.content_text);
      lines.push('');
    });

    return lines.join('\n');
  }


  function escapeXml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function safeHref(href) {
    try {
      const u = new URL(href, location.href);
      if (!['http:', 'https:', 'mailto:'].includes(u.protocol)) return null;
      return u.href;
    } catch {
      return null;
    }
  }

  function inlineMarkdownToOdt(text) {
    const src = String(text || '');
    let out = '';
    let i = 0;

    const emitPlain = (value) => {
      if (!value) return;
      const escaped = escapeXml(value).replace(/\n/g, '<text:line-break/>');
      out += escaped;
    };

    while (i < src.length) {
      if (src.startsWith('**', i)) {
        const end = src.indexOf('**', i + 2);
        if (end !== -1) {
          out += `<text:span text:style-name="BoldText">${escapeXml(src.slice(i + 2, end))}</text:span>`;
          i = end + 2;
          continue;
        }
      }

      if (src[i] === '`') {
        const end = src.indexOf('`', i + 1);
        if (end !== -1) {
          out += `<text:span text:style-name="CodeText">${escapeXml(src.slice(i + 1, end))}</text:span>`;
          i = end + 1;
          continue;
        }
      }

      if (src[i] === '[') {
        const close = src.indexOf('](', i + 1);
        if (close !== -1) {
          const end = src.indexOf(')', close + 2);
          if (end !== -1) {
            const label = src.slice(i + 1, close);
            const href = safeHref(src.slice(close + 2, end));
            if (href) {
              out += `<text:a xlink:type="simple" xlink:href="${escapeXml(href)}">${escapeXml(label)}</text:a>`;
              i = end + 1;
              continue;
            }
          }
        }
      }

      if (src[i] === '*' && src[i + 1] !== '*') {
        const end = src.indexOf('*', i + 1);
        if (end !== -1) {
          out += `<text:span text:style-name="ItalicText">${escapeXml(src.slice(i + 1, end))}</text:span>`;
          i = end + 1;
          continue;
        }
      }

      let next = src.length;
      for (const token of ['**', '`', '[', '*']) {
        const pos = src.indexOf(token, i + 1);
        if (pos !== -1) next = Math.min(next, pos);
      }
      emitPlain(src.slice(i, next));
      i = next;
    }

    return out;
  }

  function markdownToOdtBlocks(markdown) {
    const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
    const blocks = [];
    let paragraph = [];
    let listItems = [];
    let inCode = false;
    let codeLines = [];

    const flushParagraph = () => {
      if (!paragraph.length) return;
      const text = paragraph.join('\n').trim();
      if (text) blocks.push(`<text:p text:style-name="BodyText">${inlineMarkdownToOdt(text)}</text:p>`);
      paragraph = [];
    };

    const flushList = () => {
      if (!listItems.length) return;
      blocks.push(`<text:list text:style-name="BulletList">${listItems.map(item => `<text:list-item><text:p text:style-name="BodyText">${inlineMarkdownToOdt(item)}</text:p></text:list-item>`).join('')}</text:list>`);
      listItems = [];
    };

    const flushCode = () => {
      if (!codeLines.length) return;
      blocks.push(`<text:p text:style-name="CodeBlock">${escapeXml(codeLines.join('\n')).replace(/\n/g, '<text:line-break/>')}</text:p>`);
      codeLines = [];
    };

    for (const rawLine of lines) {
      const line = rawLine ?? '';
      if (/^```/.test(line.trim())) {
        if (inCode) {
          flushCode();
          inCode = false;
        } else {
          flushParagraph();
          flushList();
          inCode = true;
        }
        continue;
      }
      if (inCode) {
        codeLines.push(line);
        continue;
      }

      const heading = line.match(/^(#{1,6})\s+(.*)$/);
      if (heading) {
        flushParagraph();
        flushList();
        const level = Math.min(6, heading[1].length);
        blocks.push(`<text:h text:outline-level="${level}" text:style-name="ContentHeading${level}">${inlineMarkdownToOdt(heading[2].trim())}</text:h>`);
        continue;
      }

      const quote = line.match(/^>\s?(.*)$/);
      if (quote) {
        flushParagraph();
        flushList();
        blocks.push(`<text:p text:style-name="QuoteText">${inlineMarkdownToOdt(quote[1])}</text:p>`);
        continue;
      }

      const bullet = line.match(/^\s*[-*+]\s+(.*)$/);
      if (bullet) {
        flushParagraph();
        listItems.push(bullet[1]);
        continue;
      }

      if (!line.trim()) {
        flushParagraph();
        flushList();
        continue;
      }

      flushList();
      paragraph.push(line);
    }

    if (inCode) flushCode();
    flushParagraph();
    flushList();
    return blocks.join('');
  }

  function makeOdtContentXml(data) {
    const body = [];
    body.push(`<text:h text:outline-level="1" text:style-name="DocumentTitle">${escapeXml(data.title)}</text:h>`);
    body.push(`<text:p text:style-name="MetaText">Source: ${escapeXml(data.source_url)}</text:p>`);
    body.push(`<text:p text:style-name="MetaText">Conversation ID: ${escapeXml(data.conversation_id || 'none')}</text:p>`);
    body.push(`<text:p text:style-name="MetaText">Exported at: ${escapeXml(data.exported_at)}</text:p>`);
    body.push(`<text:p text:style-name="MetaText">Message count: ${data.message_count}</text:p>`);

    data.messages.forEach((m, i) => {
      const turn = Number.isFinite(m.turn_index) ? ` · turn ${m.turn_index}` : '';
      const style = m.role === 'user' ? 'UserHeader' : m.role === 'assistant' ? 'AssistantHeader' : 'OtherHeader';
      body.push(`<text:h text:outline-level="2" text:style-name="${style}">${escapeXml(`${String(i + 1).padStart(4, '0')} — ${m.role.toUpperCase()}${turn}`)}</text:h>`);
      body.push(markdownToOdtBlocks(m.content_markdown || m.content_text));
    });

    return `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
  xmlns:xlink="http://www.w3.org/1999/xlink"
  office:version="1.3">
  <office:automatic-styles>
    <style:style style:name="DocumentTitle" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.25in"/><style:text-properties fo:font-size="20pt" fo:font-weight="bold"/></style:style>
    <style:style style:name="MetaText" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.04in"/><style:text-properties fo:font-size="9pt" fo:color="#666666"/></style:style>
    <style:style style:name="UserHeader" style:family="paragraph"><style:paragraph-properties fo:margin-top="0.28in" fo:margin-bottom="0.10in" fo:padding="0.05in" fo:background-color="#F2F2F2"/><style:text-properties fo:font-size="13pt" fo:font-weight="bold"/></style:style>
    <style:style style:name="AssistantHeader" style:family="paragraph"><style:paragraph-properties fo:margin-top="0.28in" fo:margin-bottom="0.10in"/><style:text-properties fo:font-size="13pt" fo:font-weight="bold"/></style:style>
    <style:style style:name="OtherHeader" style:family="paragraph"><style:paragraph-properties fo:margin-top="0.28in" fo:margin-bottom="0.10in"/><style:text-properties fo:font-size="12pt" fo:font-weight="bold"/></style:style>
    <style:style style:name="BodyText" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.10in" fo:line-height="115%"/><style:text-properties fo:font-size="11pt"/></style:style>
    <style:style style:name="QuoteText" style:family="paragraph"><style:paragraph-properties fo:margin-left="0.25in" fo:border-left="0.03in solid #999999" fo:padding-left="0.12in" fo:margin-bottom="0.10in"/><style:text-properties fo:font-size="11pt" fo:font-style="italic" fo:color="#444444"/></style:style>
    <style:style style:name="CodeBlock" style:family="paragraph"><style:paragraph-properties fo:margin-left="0.15in" fo:margin-right="0.15in" fo:padding="0.08in" fo:background-color="#F5F5F5" fo:margin-bottom="0.10in"/><style:text-properties fo:font-family="monospace" fo:font-size="9pt"/></style:style>
    <style:style style:name="BoldText" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>
    <style:style style:name="ItalicText" style:family="text"><style:text-properties fo:font-style="italic"/></style:style>
    <style:style style:name="CodeText" style:family="text"><style:text-properties fo:font-family="monospace" fo:background-color="#F5F5F5"/></style:style>
    ${[1,2,3,4,5,6].map(n => `<style:style style:name="ContentHeading${n}" style:family="paragraph"><style:paragraph-properties fo:margin-top="${n <= 2 ? '0.20in' : '0.14in'}" fo:margin-bottom="0.08in"/><style:text-properties fo:font-size="${[18,16,14,13,12,11][n-1]}pt" fo:font-weight="bold"/></style:style>`).join('')}
    <text:list-style style:name="BulletList"><text:list-level-style-bullet text:level="1" text:bullet-char="•"><style:list-level-properties text:space-before="0.25in" text:min-label-width="0.20in"/></text:list-level-style-bullet></text:list-style>
  </office:automatic-styles>
  <office:body><office:text>${body.join('')}</office:text></office:body>
</office:document-content>`;
  }

  function makeOdtStylesXml() {
    return `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles
 xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
 xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
 xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
 xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
 office:version="1.3">
 <office:styles>
  <style:default-style style:family="paragraph"><style:paragraph-properties fo:orphans="2" fo:widows="2"/><style:text-properties fo:font-size="11pt"/></style:default-style>
 </office:styles>
</office:document-styles>`;
  }

  function makeOdtMetaXml(data) {
    return `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta
 xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
 xmlns:dc="http://purl.org/dc/elements/1.1/"
 xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"
 office:version="1.3">
 <office:meta><dc:title>${escapeXml(data.title)}</dc:title><meta:creation-date>${escapeXml(data.exported_at)}</meta:creation-date><meta:generator>ChatGPT Conversation Archiver v0.6.0</meta:generator></office:meta>
</office:document-meta>`;
  }

  function makeOdtManifestXml() {
    return `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest
 xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"
 manifest:version="1.3">
 <manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/>
 <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
 <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
 <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`;
  }

  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function le16(value) {
    const a = new Uint8Array(2);
    new DataView(a.buffer).setUint16(0, value, true);
    return a;
  }

  function le32(value) {
    const a = new Uint8Array(4);
    new DataView(a.buffer).setUint32(0, value >>> 0, true);
    return a;
  }

  function concatBytes(parts) {
    const total = parts.reduce((n, p) => n + p.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const p of parts) { out.set(p, offset); offset += p.length; }
    return out;
  }

  function dosDateTime(date = new Date()) {
    const year = Math.max(1980, date.getFullYear());
    const time = ((date.getHours() & 31) << 11) | ((date.getMinutes() & 63) << 5) | ((Math.floor(date.getSeconds() / 2)) & 31);
    const day = ((year - 1980) << 9) | (((date.getMonth() + 1) & 15) << 5) | (date.getDate() & 31);
    return { time, date: day };
  }

  function makeStoredZip(entries) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    const stamp = dosDateTime(new Date());

    for (const entry of entries) {
      const nameBytes = encoder.encode(entry.name);
      const dataBytes = entry.bytes instanceof Uint8Array ? entry.bytes : encoder.encode(entry.data || '');
      const crc = crc32(dataBytes);
      const localHeader = concatBytes([
        le32(0x04034b50), le16(20), le16(0x0800), le16(0), le16(stamp.time), le16(stamp.date),
        le32(crc), le32(dataBytes.length), le32(dataBytes.length), le16(nameBytes.length), le16(0), nameBytes
      ]);
      localParts.push(localHeader, dataBytes);

      const centralHeader = concatBytes([
        le32(0x02014b50), le16(20), le16(20), le16(0x0800), le16(0), le16(stamp.time), le16(stamp.date),
        le32(crc), le32(dataBytes.length), le32(dataBytes.length), le16(nameBytes.length), le16(0), le16(0),
        le16(0), le16(0), le32(0), le32(offset), nameBytes
      ]);
      centralParts.push(centralHeader);
      offset += localHeader.length + dataBytes.length;
    }

    const central = concatBytes(centralParts);
    const end = concatBytes([
      le32(0x06054b50), le16(0), le16(0), le16(entries.length), le16(entries.length),
      le32(central.length), le32(offset), le16(0)
    ]);
    return concatBytes([...localParts, central, end]);
  }

  function makeOdtBlob(data) {
    const encoder = new TextEncoder();
    const entries = [
      { name: 'mimetype', bytes: encoder.encode('application/vnd.oasis.opendocument.text') },
      { name: 'content.xml', data: makeOdtContentXml(data) },
      { name: 'styles.xml', data: makeOdtStylesXml() },
      { name: 'meta.xml', data: makeOdtMetaXml(data) },
      { name: 'META-INF/manifest.xml', data: makeOdtManifestXml() }
    ];
    return new Blob([makeStoredZip(entries)], { type: 'application/vnd.oasis.opendocument.text' });
  }

  function downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.documentElement.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function downloadText(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.documentElement.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function counts(data, extra = {}) {
    const diagnostics = data._diagnostics || {};
    const last = data.messages[data.messages.length - 1] || null;
    return {
      messageCount: data.messages.length,
      userCount: data.messages.filter(x => x.role === 'user').length,
      assistantCount: data.messages.filter(x => x.role === 'assistant').length,
      lastTurn: Number.isFinite(last?.turn_index) ? last.turn_index : null,
      usedStableIds: Boolean(diagnostics.used_stable_message_ids),
      usedTurnIndices: Boolean(diagnostics.used_turn_indices),
      sameRoleWarnings: diagnostics.consecutive_same_role_warnings?.length || 0,
      verificationAdds: diagnostics.messages_added_by_verification_pass ?? 0,
      showMoreClicks: diagnostics.show_more_clicks ?? 0,
      showMoreErrors: diagnostics.show_more_errors ?? 0,
      newMessageCount: data.new_message_count,
      ...extra
    };
  }

  chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
    const allowed = [
      'archive-full', 'archive-update', 'archive-status', 'archive-auto-branch',
      'toggle-anchor-ui', 'reset-archive-state', 'inspect',
      'scan-json', 'scan-md', 'scan-odt'
    ];
    if (!allowed.includes(request.action)) return;

    (async () => {
      try {
        if (request.action === 'archive-status') {
          const listing = await listArchiveProfiles();
          const settings = await chrome.storage.local.get({ anchorUiEnabled: false });
          const active = listing.profiles.find(p => p.archive_id === listing.active_archive_id) || listing.profiles[0] || null;
          sendResponse({
            ok: true,
            archived: listing.profiles.length > 0,
            messageCount: active?.message_count || 0,
            lastTurn: active?.last_turn_index ?? null,
            updatedAt: active?.updated_at || null,
            activeArchiveId: listing.active_archive_id || active?.archive_id || null,
            profiles: listing.profiles,
            anchorUiEnabled: Boolean(settings.anchorUiEnabled)
          });
          return;
        }

        if (request.action === 'toggle-anchor-ui') {
          anchorUiEnabled = !anchorUiEnabled;
          await chrome.storage.local.set({ anchorUiEnabled });
          if (anchorUiEnabled) addAnchorButtons(); else removeAnchorButtons();
          sendResponse({ ok: true, mode: 'Partial archive buttons', note: anchorUiEnabled ? '"Archive from here" was enabled on USER messages.' : 'Partial archive buttons were disabled.' });
          return;
        }

        if (request.action === 'reset-archive-state') {
          await resetArchiveState();
          sendResponse({ ok: true, mode: 'Reset', note: 'All archive records stored by the extension for this open conversation/branch were deleted. Exported files were not touched.' });
          return;
        }

        if (request.action === 'archive-auto-branch') {
          const data = await scanFromAutomaticBranchMarker();
          if (!data.messages.length) throw new Error('No messages were found below the branch marker.');
          const base = branchBaseName(data);
          const archiveId = branchArchiveId(data, 'auto');
          data.archive_id = archiveId;
          const profile = await saveArchiveProfile(data, { archiveId, kind: 'branch', baseName: base });
          const saveResult = await downloadArchiveBundle(data, base, archiveId);
          sendResponse({
            ok: true,
            mode: 'Automatic branch archive',
            ...counts(data),
            branchFileBase: base,
            archiveId,
            note: `Everything below the branch marker was saved as a separate updatable archive. Last saved turn: ${profile.last_turn_index ?? '—'}. ${saveResult.storageNote || ''}`
          });
          return;
        }

        if (request.action === 'archive-update') {
          const archive = await getArchiveProfile(request.archiveId || null);
          if (!archive?.messages?.length) throw new Error('No saved archive was found to update. Create a full, partial, or branch archive first.');
          let data = await scanIncremental(archive);
          data = {
            ...data,
            archive_id: archive.archive_id,
            archive_kind: archive.kind,
            archive_mode: 'incremental-update',
            parent_conversation_id: archive.parent_conversation_id || null,
            anchor_message_id: archive.anchor_message_id || null,
            anchor_turn: archive.anchor_turn ?? null,
            branch_signature: archive.branch_signature || null,
            branch_marker_text: archive.branch_marker_text || null
          };
          const profile = await saveArchiveProfile(data, {
            archiveId: archive.archive_id,
            kind: archive.kind,
            baseName: archive.base_name
          });
          const saveResult = await downloadArchiveBundle(data, archive.base_name, archive.archive_id);
          sendResponse({
            ok: true,
            mode: `${archive.kind === 'main' ? 'Main' : archive.kind === 'branch' ? 'Branch' : 'Partial'} archive update`,
            ...counts(data),
            archiveId: archive.archive_id,
            branchFileBase: archive.kind === 'main' ? null : archive.base_name,
            note: `Only the content after the last saved message was scanned; "${archive.base_name}" was updated using the same filenames. Last saved turn: ${profile.last_turn_index ?? '—'}. ${saveResult.storageNote || ''}`
          });
          return;
        }

        let data;
        data = await scanConversation();
        if (!data.messages.length) throw new Error('No messages were found. This version may not recognize the selectors in the current ChatGPT UI.');

        if (request.action === 'archive-full') {
          data.archive_mode = 'full';
          data.archive_kind = 'main';
          data.archive_id = 'main';
          const base = sanitizeFileName(data.title);
          const profile = await saveArchiveProfile(data, { archiveId: 'main', kind: 'main', baseName: base });
          const saveResult = await downloadArchiveBundle(data, base, 'main');
          sendResponse({ ok: true, mode: 'Full main archive', ...counts(data), archiveId: 'main', note: `The main archive was saved. Last saved turn: ${profile.last_turn_index ?? '—'}. ${saveResult.storageNote || ''}` });
        } else if (request.action === 'scan-json') {
          downloadText(`${sanitizeFileName(data.title)}.json`, JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
          sendResponse({ ok: true, mode: 'JSON', ...counts(data) });
        } else if (request.action === 'scan-md') {
          downloadText(`${sanitizeFileName(data.title)}.md`, makeMarkdown(data), 'text/markdown;charset=utf-8');
          sendResponse({ ok: true, mode: 'Markdown', ...counts(data) });
        } else if (request.action === 'scan-odt') {
          downloadBlob(`${sanitizeFileName(data.title)}.odt`, makeOdtBlob(data));
          sendResponse({ ok: true, mode: 'ODT', ...counts(data) });
        } else {
          sendResponse({ ok: true, mode: 'Inspect', ...counts(data) });
        }
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();

    return true;
  });

})();
