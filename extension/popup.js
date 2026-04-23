/**
 * BookmarkVault Extension - Popup Controller
 * Handles UI state, sends messages to content script, and renders progress.
 */

const btnExtract = document.getElementById('btn-extract');
const statusBanner = document.getElementById('status-banner');
const progressSection = document.getElementById('progress-section');
const progressFill = document.getElementById('progress-fill');
const progressStatus = document.getElementById('progress-status');
const progressCount = document.getElementById('progress-count');
const dateFrom = document.getElementById('date-from');
const dateTo = document.getElementById('date-to');

let extracting = false;
let stopping = false;

function setStatus(message, type) {
  statusBanner.textContent = message;
  statusBanner.className = 'status-banner ' + type;
}

function clearStatus() {
  statusBanner.className = 'status-banner';
  statusBanner.textContent = '';
}

function setProgress(pct, status, count) {
  progressSection.classList.add('visible');
  progressFill.style.width = Math.min(pct, 100) + '%';
  if (status) progressStatus.textContent = status;
  if (count !== undefined) progressCount.textContent = count + ' captured';
}

function setExtracting(active, isStopping) {
  extracting = active;
  stopping = !!(active && isStopping);
  btnExtract.disabled = false;

  if (active) {
    if (stopping) {
      btnExtract.innerHTML = '<span>...</span><span>Stopping...</span>';
      btnExtract.disabled = true;
    } else {
      btnExtract.innerHTML = '<span>Stop</span><span>Stop Extraction</span>';
    }
    btnExtract.className = 'btn btn-stop';
    return;
  }

  btnExtract.innerHTML = '<span>Go</span><span>Extract Bookmarks</span>';
  btnExtract.className = 'btn btn-primary';
  progressSection.classList.remove('visible');
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'BV_PROGRESS') {
    setProgress(msg.percent, msg.status, msg.count);
  } else if (msg.type === 'BV_DONE') {
    setExtracting(false, false);
    if (msg.partial) {
      setStatus('Saved partial export with ' + msg.count + ' bookmarks.', 'success');
      setProgress(100, 'Stopped and saved.', msg.count);
    } else {
      setStatus('Exported ' + msg.count + ' bookmarks!', 'success');
      setProgress(100, 'Complete!', msg.count);
    }
  } else if (msg.type === 'BV_ERROR') {
    setExtracting(false, false);
    setStatus(msg.message, 'error');
  } else if (msg.type === 'BV_STATUS') {
    setStatus(msg.message, msg.level || 'info');
  }
});

btnExtract.addEventListener('click', async () => {
  if (extracting) {
    if (stopping) return;

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      chrome.tabs.sendMessage(tab.id, { type: 'BV_STOP' });
    }
    setExtracting(true, true);
    setStatus('Stopping extraction. The captured bookmarks will be downloaded as valid JSON.', 'info');
    return;
  }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) {
    setStatus('No active tab found.', 'error');
    return;
  }

  const url = tab.url || '';
  if (!url.includes('x.com') && !url.includes('twitter.com')) {
    setStatus('Navigate to x.com/i/bookmarks first.', 'error');
    return;
  }

  const options = {};
  if (dateFrom.value) options.dateFrom = dateFrom.value;
  if (dateTo.value) options.dateTo = dateTo.value;

  if (options.dateFrom && options.dateTo && options.dateFrom > options.dateTo) {
    setStatus('"From" date must be before "To" date.', 'error');
    return;
  }

  setExtracting(true, false);
  clearStatus();
  setProgress(2, 'Starting...', 0);

  if (!url.includes('/bookmarks')) {
    setStatus('Navigating to bookmarks page...', 'info');
    await chrome.tabs.update(tab.id, { url: 'https://x.com/i/bookmarks' });

    chrome.tabs.onUpdated.addListener(function listener(tabId, changeInfo) {
      if (tabId === tab.id && changeInfo.status === 'complete') {
        chrome.tabs.onUpdated.removeListener(listener);
        setTimeout(() => {
          chrome.tabs.sendMessage(tab.id, { type: 'BV_START', options });
        }, 2000);
      }
    });
    return;
  }

  try {
    chrome.tabs.sendMessage(tab.id, { type: 'BV_START', options });
  } catch (e) {
    setStatus('Failed to connect. Refresh the page and try again.', 'error');
    setExtracting(false, false);
  }
});
