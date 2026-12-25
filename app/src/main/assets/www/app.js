(function () {
  'use strict';

  const STORAGE_KEY = 'spotless_mobile_prefs_v1';
  const SAMPLES = {
    java: `import java.util.List;\nimport java.io.File;\nimport java.util.ArrayList;\n\npublic class Demo {\npublic static void main(String[] args) {   \nList<String> items = new ArrayList<>();\nif (items.isEmpty()) {\nSystem.out.println("Spotless!");   \n}\n}\n\n\n}`,
    json: `{"name":"Spotless","mobile":true,"languages":["java","js","json","xml","css","sql"],"meta":{"offline":true,"version":"1.0.0"}}`,
    sql: `select u.id, u.name from users u inner join orders o on u.id = o.user_id where o.status = 'paid' and u.active = 1 order by u.name desc limit 20`,
    xml: `<app><header><title>Spotless</title></header><main><p>Clean code anywhere.</p><br/><button>Apply</button></main></app>`,
    css: `.card{background:#fff;color:#111;padding:12px;}.card h1{font-size:18px;margin:0;}`
  };

  const els = {
    statusBadge: document.getElementById('statusBadge'),
    themeBtn: document.getElementById('themeBtn'),
    settingsBtn: document.getElementById('settingsBtn'),
    closeSettingsBtn: document.getElementById('closeSettingsBtn'),
    modalBackdrop: document.getElementById('modalBackdrop'),
    settingsModal: document.getElementById('settingsModal'),
    languageSelect: document.getElementById('languageSelect'),
    openFileBtn: document.getElementById('openFileBtn'),
    sampleBtn: document.getElementById('sampleBtn'),
    clearBtn: document.getElementById('clearBtn'),
    fileInput: document.getElementById('fileInput'),
    inputArea: document.getElementById('inputArea'),
    outputArea: document.getElementById('outputArea'),
    errorBanner: document.getElementById('errorBanner'),
    diffView: document.getElementById('diffView'),
    diffCount: document.getElementById('diffCount'),
    checkBtn: document.getElementById('checkBtn'),
    applyBtn: document.getElementById('applyBtn'),
    copyBtn: document.getElementById('copyBtn'),
    shareBtn: document.getElementById('shareBtn'),
    saveFileBtn: document.getElementById('saveFileBtn'),
    toast: document.getElementById('toast'),
    tabs: Array.from(document.querySelectorAll('.tab')),
    panes: {
      input: document.getElementById('pane-input'),
      output: document.getElementById('pane-output'),
      diff: document.getElementById('pane-diff')
    },
    optIndentStyle: document.getElementById('optIndentStyle'),
    optIndentSize: document.getElementById('optIndentSize'),
    optLineEnding: document.getElementById('optLineEnding'),
    optTrimTrailing: document.getElementById('optTrimTrailing'),
    optEndNewline: document.getElementById('optEndNewline'),
    optCollapseBlank: document.getElementById('optCollapseBlank'),
    optSortImports: document.getElementById('optSortImports'),
    optLicenseHeader: document.getElementById('optLicenseHeader')
  };

  let lastResult = null;
  let lastFileName = 'formatted.txt';
  let toastTimer = null;

  function loadPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (saved.theme === 'light') {
        document.body.classList.add('light');
        els.themeBtn.innerHTML = '&#9790;';
        if (window.AndroidBridge && typeof window.AndroidBridge.setSystemBarTheme === 'function') {
          window.AndroidBridge.setSystemBarTheme(false);
        }
      }
      if (saved.language) els.languageSelect.value = saved.language;
      if (saved.indentStyle) els.optIndentStyle.value = saved.indentStyle;
      if (saved.indentSize) els.optIndentSize.value = String(saved.indentSize);
      if (saved.lineEnding) els.optLineEnding.value = saved.lineEnding;
      if (typeof saved.trimTrailingWhitespace === 'boolean') els.optTrimTrailing.checked = saved.trimTrailingWhitespace;
      if (typeof saved.endWithNewline === 'boolean') els.optEndNewline.checked = saved.endWithNewline;
      if (typeof saved.collapseBlankLines === 'boolean') els.optCollapseBlank.checked = saved.collapseBlankLines;
      if (typeof saved.sortImports === 'boolean') els.optSortImports.checked = saved.sortImports;
      if (typeof saved.licenseHeader === 'string') els.optLicenseHeader.value = saved.licenseHeader;
    } catch (_) {}
  }

  function getOptions() {
    return {
      language: els.languageSelect.value,
      indentStyle: els.optIndentStyle.value,
      indentSize: Number(els.optIndentSize.value) || 2,
      lineEnding: els.optLineEnding.value,
      trimTrailingWhitespace: els.optTrimTrailing.checked,
      endWithNewline: els.optEndNewline.checked,
      collapseBlankLines: els.optCollapseBlank.checked,
      sortImports: els.optSortImports.checked,
      licenseHeader: els.optLicenseHeader.value
    };
  }

  function savePrefs() {
    try {
      const prefs = Object.assign({}, getOptions(), {
        theme: document.body.classList.contains('light') ? 'light' : 'dark'
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch (_) {}
  }

  function showToast(msg) {
    if (window.AndroidBridge && typeof window.AndroidBridge.toast === 'function') {
      window.AndroidBridge.toast(msg);
      return;
    }
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2000);
  }

  function switchTab(name) {
    els.tabs.forEach((btn) => {
      const active = btn.dataset.tab === name;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    Object.keys(els.panes).forEach((key) => {
      els.panes[key].classList.toggle('active', key === name);
    });
  }

  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function renderDiff(result) {
    const changes = result.stats.added + result.stats.removed;
    if (changes > 0) {
      els.diffCount.textContent = String(changes);
      els.diffCount.classList.remove('hidden');
    } else {
      els.diffCount.classList.add('hidden');
    }

    if (result.error) {
      els.diffView.innerHTML = `<div class="empty-state">Cannot diff due to syntax error: ${escapeHtml(result.error)}</div>`;
      return;
    }

    if (!result.changed) {
      els.diffView.innerHTML = '<div class="empty-state">Spotless Check PASSED &mdash; no formatting violations found.</div>';
      return;
    }

    const html = (result.diff || []).map((line) => {
      const cls = line.type === 'add' ? 'add' : line.type === 'del' ? 'del' : 'eq';
      const prefix = line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' ';
      return `<div class="diff-line ${cls}"><span class="diff-prefix">${prefix}</span><span>${escapeHtml(line.text || '')}</span></div>`;
    }).join('');
    els.diffView.innerHTML = html;
  }

  function runFormat(switchToTab) {
    const text = els.inputArea.value;
    if (!text.trim()) {
      showToast('Paste or open code first');
      return;
    }

    const result = window.SpotlessFormatter.format(text, getOptions());
    lastResult = result;

    if (result.error) {
      els.errorBanner.textContent = `Format error (${result.language}): ${result.error}`;
      els.errorBanner.classList.remove('hidden');
      els.outputArea.value = text;
      els.statusBadge.textContent = `Error (${result.language})`;
      renderDiff(result);
      switchTab('output');
      return;
    }

    els.errorBanner.classList.add('hidden');
    els.outputArea.value = result.formatted;
    renderDiff(result);

    if (result.changed) {
      els.statusBadge.textContent = `${result.language.toUpperCase()} • +${result.stats.added} -${result.stats.removed}`;
    } else {
      els.statusBadge.textContent = `${result.language.toUpperCase()} • Already spotless`;
    }

    if (switchToTab === 'apply') {
      els.inputArea.value = result.formatted;
      switchTab('output');
      showToast(result.changed ? 'Spotless applied!' : 'Already spotless');
    } else if (switchToTab === 'check') {
      switchTab('diff');
      showToast(result.changed ? 'Violations found' : 'Check passed!');
    }
  }

  function getActiveText() {
    if (lastResult && !lastResult.error && els.outputArea.value) {
      return els.outputArea.value;
    }
    return els.inputArea.value;
  }

  function copyCode() {
    const text = getActiveText();
    if (!text) {
      showToast('Nothing to copy');
      return;
    }
    if (window.AndroidBridge && typeof window.AndroidBridge.copyText === 'function') {
      window.AndroidBridge.copyText(text);
      showToast('Copied to clipboard');
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast('Copied to clipboard')).catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showToast('Copied to clipboard');
  }

  function shareCode() {
    const text = getActiveText();
    if (!text) {
      showToast('Nothing to share');
      return;
    }
    if (window.AndroidBridge && typeof window.AndroidBridge.shareText === 'function') {
      window.AndroidBridge.shareText(lastFileName, text);
      return;
    }
    if (navigator.share) {
      navigator.share({ title: lastFileName, text }).catch(() => {});
    } else {
      copyCode();
    }
  }

  function downloadFile() {
    const text = getActiveText();
    if (!text) {
      showToast('Nothing to save');
      return;
    }
    if (window.AndroidBridge && typeof window.AndroidBridge.saveFile === 'function') {
      window.AndroidBridge.saveFile(lastFileName, text);
      return;
    }
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = lastFileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Saved ${lastFileName}`);
  }

  // Events
  els.tabs.forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
  els.checkBtn.addEventListener('click', () => runFormat('check'));
  els.applyBtn.addEventListener('click', () => runFormat('apply'));
  els.copyBtn.addEventListener('click', copyCode);
  els.shareBtn.addEventListener('click', shareCode);
  els.saveFileBtn.addEventListener('click', downloadFile);

  els.clearBtn.addEventListener('click', () => {
    els.inputArea.value = '';
    els.outputArea.value = '';
    els.errorBanner.classList.add('hidden');
    els.diffCount.classList.add('hidden');
    els.diffView.innerHTML = '<div class="empty-state">Run <strong>Check / Apply</strong> to inspect line-by-line format violations.</div>';
    els.statusBadge.textContent = 'Ready • Offline';
    lastResult = null;
    switchTab('input');
  });

  els.sampleBtn.addEventListener('click', () => {
    const selected = els.languageSelect.value;
    const key = SAMPLES[selected] ? selected : 'java';
    els.inputArea.value = SAMPLES[key];
    els.statusBadge.textContent = `Sample (${key.toUpperCase()}) loaded`;
    switchTab('input');
  });

  els.openFileBtn.addEventListener('click', () => els.fileInput.click());
  els.fileInput.addEventListener('change', (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    lastFileName = file.name;
    const reader = new FileReader();
    reader.onload = () => {
      els.inputArea.value = String(reader.result || '');
      els.statusBadge.textContent = `Loaded ${file.name}`;
      switchTab('input');
    };
    reader.readAsText(file);
    ev.target.value = '';
  });

  els.themeBtn.addEventListener('click', () => {
    const isLight = document.body.classList.toggle('light');
    els.themeBtn.innerHTML = isLight ? '&#9790;' : '&#9788;';
    if (window.AndroidBridge && typeof window.AndroidBridge.setSystemBarTheme === 'function') {
      window.AndroidBridge.setSystemBarTheme(!isLight);
    }
    savePrefs();
  });

  const openSettings = () => els.settingsModal.classList.remove('hidden');
  const closeSettings = () => els.settingsModal.classList.add('hidden');
  els.settingsBtn.addEventListener('click', openSettings);
  els.closeSettingsBtn.addEventListener('click', closeSettings);
  els.modalBackdrop.addEventListener('click', closeSettings);

  [
    els.languageSelect,
    els.optIndentStyle,
    els.optIndentSize,
    els.optLineEnding,
    els.optTrimTrailing,
    els.optEndNewline,
    els.optCollapseBlank,
    els.optSortImports,
    els.optLicenseHeader
  ].forEach((el) => el.addEventListener('change', savePrefs));

  loadPrefs();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
