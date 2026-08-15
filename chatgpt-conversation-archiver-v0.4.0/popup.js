const statusEl = document.getElementById('status');

function setStatus(text) {
  statusEl.textContent = text;
}

async function send(action) {
  setStatus('Expanding long messages and scanning the conversation in two passes...');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url?.startsWith('https://chatgpt.com/')) {
    setStatus('Open a chatgpt.com conversation tab first.');
    return;
  }

  try {
    const response = await chrome.tabs.sendMessage(tab.id, { action });
    if (!response) {
      setStatus('No response received. Refresh the page and try again.');
      return;
    }
    if (!response.ok) {
      setStatus('Error: ' + (response.error || 'Unknown error'));
      return;
    }

    const lines = [
      'Done.',
      `Messages: ${response.messageCount}`,
      `User: ${response.userCount}`,
      `Assistant: ${response.assistantCount}`,
      response.usedStableIds ? 'Stable message IDs were found.' : 'WARNING: Stable message IDs were not found.',
      response.usedTurnIndices ? 'Real conversation-turn order was used.' : 'WARNING: Turn order was not found; review the output manually.',
      `Added during verification pass: ${response.verificationAdds}`,
      `"Show more" expansions: ${response.showMoreClicks}`
    ];

    if (response.showMoreErrors) {
      lines.push(`WARNING: ${response.showMoreErrors} "Show more" clicks failed.`);
    }

    if (response.sameRoleWarnings) {
      lines.push(`WARNING: Adjacent same-role messages: ${response.sameRoleWarnings}`);
    } else {
      lines.push('USER/ASSISTANT order check is clean.');
    }

    setStatus(lines.join('\n'));
  } catch (err) {
    setStatus('Connection error. Reload the extension and refresh the ChatGPT page.\n' + err.message);
  }
}

document.getElementById('scanJson').addEventListener('click', () => send('scan-json'));
document.getElementById('scanMd').addEventListener('click', () => send('scan-md'));
document.getElementById('scanOdt').addEventListener('click', () => send('scan-odt'));
document.getElementById('inspect').addEventListener('click', () => send('inspect'));
