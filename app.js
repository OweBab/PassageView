/**
 * PassageView — app.js
 * Handles paragraph splitting, navigation, progress tracking,
 * reading settings, theme/focus modes, and local persistence.
 */
(() => {
  'use strict';

  // --------------------------------------------------
  // Storage
  // --------------------------------------------------
  const STORAGE_KEY = 'passageview_v1';

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function saveState() {
    try {
      const data = {
        rawText: state.rawText,
        citations: state.citations,
        currentIndex: state.currentIndex,
        completed: Array.from(state.completed),
        settings: state.settings,
        splitMode: state.splitMode,
        theme: state.theme,
        focusMode: state.focusMode,
        listOpen: state.listOpen
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      // localStorage may be unavailable (private mode / quota). Fail silently.
    }
  }

  // --------------------------------------------------
  // State
  // --------------------------------------------------
  let listFilterText = '';

  const defaults = {
    rawText: '',
    citations: [],
    currentIndex: 0,
    completed: new Set(),
    settings: {
      fontSize: 28,
      lineHeight: 1.7,
      fontFamily: 'serif'
    },
    splitMode: 'auto',
    theme: 'dark',
    focusMode: false,
    listOpen: false
  };

  const saved = loadState();

  const state = {
    rawText: saved && typeof saved.rawText === 'string' ? saved.rawText : defaults.rawText,
    citations: Array.isArray(saved && saved.citations) ? saved.citations.filter(c => typeof c === 'string' && c.trim().length > 0) : [],
    currentIndex: typeof (saved && saved.currentIndex) === 'number' ? saved.currentIndex : 0,
    completed: new Set(Array.isArray(saved && saved.completed) ? saved.completed.filter(n => Number.isInteger(n) && n >= 0) : []),
    settings: {
      fontSize: clampNumber(saved && saved.settings && saved.settings.fontSize, 18, 48, defaults.settings.fontSize),
      lineHeight: clampNumber(saved && saved.settings && saved.settings.lineHeight, 1.2, 2.4, defaults.settings.lineHeight),
      fontFamily: ['serif', 'source-serif', 'sans', 'system'].includes(saved && saved.settings && saved.settings.fontFamily)
        ? saved.settings.fontFamily
        : defaults.settings.fontFamily
    },
    splitMode: ['auto', 'line', 'blank'].includes(saved && saved.splitMode) ? saved.splitMode : defaults.splitMode,
    theme: (saved && saved.theme === 'light') ? 'light' : 'dark',
    focusMode: Boolean(saved && saved.focusMode),
    listOpen: Boolean(saved && saved.listOpen)
  };

  // Sanitize index/completed against citations length
  sanitizeState();

  function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function sanitizeState() {
    if (state.citations.length === 0) {
      state.currentIndex = 0;
      state.completed = new Set();
      return;
    }
    if (state.currentIndex < 0) state.currentIndex = 0;
    if (state.currentIndex >= state.citations.length) state.currentIndex = state.citations.length - 1;
    // Drop completed indices that are out of range
    state.completed = new Set(Array.from(state.completed).filter(i => i >= 0 && i < state.citations.length));
  }

  // --------------------------------------------------
  // DOM refs
  // --------------------------------------------------
  const el = {
    inputPanel: document.getElementById('inputPanel'),
    workspace: document.getElementById('workspace'),
    citationInput: document.getElementById('citationInput'),
    inputCount: document.getElementById('inputCount'),
    inputError: document.getElementById('inputError'),
    inputNotice: document.getElementById('inputNotice'),
    loadCitations: document.getElementById('loadCitations'),
    clearInput: document.getElementById('clearInput'),
    sampleBtn: document.getElementById('sampleBtn'),
    splitMode: document.getElementById('splitMode'),
    fileInput: document.getElementById('fileInput'),
    editListBtn: document.getElementById('editListBtn'),
    newListBtn: document.getElementById('newListBtn'),
    copyAllBtn: document.getElementById('copyAllBtn'),
    downloadBtn: document.getElementById('downloadBtn'),

    progressLabel: document.getElementById('progressLabel'),
    progressPercent: document.getElementById('progressPercent'),
    progressBar: document.getElementById('progressBar'),
    progressFill: document.getElementById('progressFill'),

    citationBadge: document.getElementById('citationBadge'),
    statusPill: document.getElementById('statusPill'),
    statusText: document.getElementById('statusText'),
    citationText: document.getElementById('citationText'),
    citationDisplay: document.getElementById('citationDisplay'),

    prevBtn: document.getElementById('prevBtn'),
    nextBtn: document.getElementById('nextBtn'),
    nextIncompleteBtn: document.getElementById('nextIncompleteBtn'),
    completeBtn: document.getElementById('completeBtn'),
    completeBtnLabel: document.getElementById('completeBtnLabel'),
    copyCitation: document.getElementById('copyCitation'),
    copyLabel: document.getElementById('copyLabel'),

    focusToggle: document.getElementById('focusToggle'),
    themeToggle: document.getElementById('themeToggle'),
    themeLabel: document.getElementById('themeLabel'),

    fontSizeRange: document.getElementById('fontSizeRange'),
    fontSizeValue: document.getElementById('fontSizeValue'),
    lineHeightRange: document.getElementById('lineHeightRange'),
    lineHeightValue: document.getElementById('lineHeightValue'),
    fontFamilySelect: document.getElementById('fontFamilySelect'),
    resetProgress: document.getElementById('resetProgress'),

    listToggle: document.getElementById('listToggle'),
    citationListWrap: document.getElementById('citationListWrap'),
    citationList: document.getElementById('citationList'),
    listCount: document.getElementById('listCount'),
    listFilter: document.getElementById('listFilter')
  };

  // --------------------------------------------------
  // Parsing
  // --------------------------------------------------
  function parseCitations(raw, mode) {
    const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (!normalized) return [];

    const splitMode = mode || state.splitMode || 'auto';
    let entries = [];

    if (splitMode === 'line') {
      entries = normalized
        .split('\n')
        .map(line => line.trim())
        .filter(line => line.length > 0);
    } else if (splitMode === 'blank') {
      entries = normalized
        .split(/\n\s*\n+/)
        .map(block => block.replace(/\n+/g, ' ').replace(/\s{2,}/g, ' ').trim())
        .filter(line => line.length > 0);
    } else {
      // Auto: prefer blank-line separation when it produces multiple entries.
      const blocks = normalized
        .split(/\n\s*\n+/)
        .map(block => block.trim())
        .filter(block => block.length > 0);

      if (blocks.length > 1) {
        entries = blocks.map(block => block.replace(/\n+/g, ' ').replace(/\s{2,}/g, ' ').trim());
      } else {
        entries = normalized
          .split('\n')
          .map(line => line.trim())
          .filter(line => line.length > 0);
      }
    }

    entries = maybeStripNumbering(entries);
    return entries;
  }

  function maybeStripNumbering(entries) {
    if (entries.length < 2) return entries;
    const numbered = entries.filter(line => /^(\[\d+\]|\d+[.)]|[-•])\s+/.test(line));
    // Only strip if at least 60% look numbered
    if (numbered.length >= Math.ceil(entries.length * 0.6)) {
      return entries.map(line => line.replace(/^(\[\d+\]|\d+[.)]|[-•])\s+/, '').trim()).filter(Boolean);
    }
    return entries;
  }

  // --------------------------------------------------
  // Rendering
  // --------------------------------------------------
  function render() {
    renderWorkspaceVisibility();
    renderInputMeta();
    renderCitation();
    renderProgress();
    renderList();
    renderSettingsUI();
    renderTheme();
    renderFocusMode();
  }

  function renderWorkspaceVisibility() {
    const hasCitations = state.citations.length > 0;
    el.workspace.classList.toggle('is-active', hasCitations);
    // Keep the input panel visible but de-emphasize? We'll keep it visible so users can see/edit.
    // When there are citations, we collapse it a bit by scrolling behavior only.
  }

  function renderInputMeta() {
    const len = el.citationInput.value.length;
    el.inputCount.textContent = len === 1 ? '1 character' : len + ' characters';
  }

  function renderCitation() {
    const total = state.citations.length;
    if (total === 0) {
      el.citationBadge.textContent = 'No text loaded';
      el.citationText.textContent = 'Your paragraph will appear here.';
      el.prevBtn.disabled = true;
      el.nextBtn.disabled = true;
      el.nextIncompleteBtn.disabled = true;
      el.completeBtn.disabled = true;
      el.completeBtn.setAttribute('aria-pressed', 'false');
      el.completeBtnLabel.textContent = 'Mark done';
      el.statusPill.classList.remove('is-done');
      el.statusText.textContent = 'Not done';
      return;
    }

    const index = state.currentIndex;
    const citation = state.citations[index];
    const isDone = state.completed.has(index);
    const remaining = total - countCompleted();

    el.citationBadge.textContent = 'Paragraph ' + (index + 1) + ' of ' + total;
    el.citationText.textContent = citation;

    el.prevBtn.disabled = index === 0;
    el.nextBtn.disabled = index === total - 1;
    el.nextIncompleteBtn.disabled = remaining === 0;

    el.completeBtn.disabled = false;
    el.completeBtn.setAttribute('aria-pressed', String(isDone));
    el.completeBtnLabel.textContent = isDone ? 'Done' : 'Mark done';

    el.statusPill.classList.toggle('is-done', isDone);
    el.statusText.textContent = isDone ? 'Done' : 'Not done';
  }

  function renderProgress() {
    const total = state.citations.length;
    const done = countCompleted();
    const remaining = total - done;
    const percent = total === 0 ? 0 : Math.round((done / total) * 100);

    let label = done + ' of ' + total + ' done';
    if (total > 0 && remaining > 0) {
      label += ' (' + remaining + ' left)';
    } else if (total > 0 && remaining === 0) {
      label += ' — all done';
    }
    el.progressLabel.textContent = label;
    el.progressPercent.textContent = percent + '%';
    el.progressFill.style.width = percent + '%';
    el.progressBar.setAttribute('aria-valuenow', String(percent));
    el.progressBar.setAttribute('aria-valuemax', '100');
  }

  function countCompleted() {
    let count = 0;
    state.completed.forEach(i => {
      if (i >= 0 && i < state.citations.length) count++;
    });
    return count;
  }

  function renderList() {
    const total = state.citations.length;
    el.listCount.textContent = String(total);
    el.listToggle.setAttribute('aria-expanded', String(state.listOpen));
    el.citationListWrap.classList.toggle('is-open', state.listOpen);

    const query = listFilterText.trim().toLowerCase();
    el.citationList.innerHTML = '';

    let shown = 0;
    state.citations.forEach((citation, index) => {
      if (query && !citation.toLowerCase().includes(query)) {
        return;
      }
      shown++;

      const li = document.createElement('li');
      li.className = 'list-item' + (index === state.currentIndex ? ' is-active' : '') + (state.completed.has(index) ? ' is-done' : '');
      li.setAttribute('role', 'button');
      li.setAttribute('tabindex', '0');
      li.dataset.index = String(index);
      li.setAttribute('aria-label', 'Go to paragraph ' + (index + 1));

      const num = document.createElement('span');
      num.className = 'list-item-num';
      num.textContent = String(index + 1);

      const body = document.createElement('div');
      body.className = 'list-item-body';

      const text = document.createElement('p');
      text.className = 'list-item-text';
      text.textContent = citation;

      body.appendChild(text);

      const status = document.createElement('span');
      status.className = 'list-item-status';
      status.textContent = state.completed.has(index) ? 'Done' : '';

      li.appendChild(num);
      li.appendChild(body);
      li.appendChild(status);

      li.addEventListener('click', () => {
        goToIndex(index);
      });
      li.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          goToIndex(index);
        }
      });

      el.citationList.appendChild(li);
    });

    if (query && shown === 0) {
      const empty = document.createElement('li');
      empty.className = 'list-empty';
      empty.textContent = 'No paragraphs match "' + listFilterText.trim() + '".';
      el.citationList.appendChild(empty);
    }
  }

  function renderSettingsUI() {
    el.fontSizeRange.value = String(state.settings.fontSize);
    el.fontSizeValue.textContent = state.settings.fontSize + 'px';

    el.lineHeightRange.value = String(state.settings.lineHeight);
    el.lineHeightValue.textContent = Number(state.settings.lineHeight).toFixed(1).replace(/\.0$/, '.0');

    el.fontFamilySelect.value = state.settings.fontFamily;

    applyReadingSettings();
  }

  function renderTheme() {
    document.body.classList.toggle('theme-light', state.theme === 'light');
    const isLight = state.theme === 'light';
    el.themeToggle.setAttribute('aria-pressed', String(isLight));
    el.themeToggle.setAttribute('aria-label', isLight ? 'Switch to dark theme' : 'Switch to light theme');
    el.themeToggle.title = isLight ? 'Switch to dark theme' : 'Switch to light theme';
    if (el.themeLabel) {
      el.themeLabel.textContent = isLight ? 'Dark mode' : 'Light mode';
    }
  }

  function renderFocusMode() {
    document.body.classList.toggle('focus-mode', state.focusMode);
    el.focusToggle.setAttribute('aria-pressed', String(state.focusMode));
    el.focusToggle.title = state.focusMode ? 'Exit focus mode' : 'Focus mode';
    const focusLabel = el.focusToggle.querySelector('.btn-label');
    if (focusLabel) {
      focusLabel.textContent = state.focusMode ? 'Exit focus' : 'Focus';
    }
  }

  // --------------------------------------------------
  // Reading settings application
  // --------------------------------------------------
  function applyReadingSettings() {
    const root = document.documentElement;
    root.style.setProperty('--citation-font-size', state.settings.fontSize + 'px');
    root.style.setProperty('--citation-line-height', String(state.settings.lineHeight));

    const familyMap = {
      'serif': "'Merriweather', Georgia, 'Times New Roman', serif",
      'source-serif': "'Source Serif 4', Georgia, 'Times New Roman', serif",
      'sans': "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
      'system': "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    };
    root.style.setProperty('--citation-font-family', familyMap[state.settings.fontFamily] || familyMap.serif);
  }

  // --------------------------------------------------
  // Actions
  // --------------------------------------------------
  function loadCitationsFromInput() {
    const raw = el.citationInput.value;
    const mode = el.splitMode ? el.splitMode.value : state.splitMode;
    const parsed = parseCitations(raw, mode);

    if (parsed.length === 0) {
      showError('Paste some text to get started.');
      showNotice('');
      return;
    }

    showError('');
    showNotice(getSplitWarning(raw, parsed, mode));
    state.rawText = raw;
    state.splitMode = mode;
    state.citations = parsed;
    state.currentIndex = 0;
    state.completed = new Set();
    sanitizeState();
    saveState();
    render();
    requestAnimationFrame(() => {
      el.workspace.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function showError(msg) {
    el.inputError.textContent = msg;
  }

  function showNotice(msg) {
    el.inputNotice.textContent = msg;
  }

  function getSplitWarning(raw, parsed, mode) {
    const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (!normalized || parsed.length === 0) return '';

    const nonEmptyLines = normalized.split('\n').map(l => l.trim()).filter(Boolean);
    const blankSeparatedBlocks = normalized.split(/\n\s*\n+/).map(b => b.trim()).filter(Boolean);

    if (parsed.length === 1 && nonEmptyLines.length >= 3) {
      if (mode === 'blank') {
        return 'This loaded as 1 paragraph. If each paragraph is on its own line, try “Each line”.';
      }
      return 'This loaded as 1 paragraph, but the text looks like it may contain several sections. Try “Blank line” or “Each line”.';
    }

    if (mode === 'auto' && parsed.length === nonEmptyLines.length && blankSeparatedBlocks.length > 1 && nonEmptyLines.length > blankSeparatedBlocks.length) {
      return 'Auto split by line breaks. If your paragraphs wrap across lines, try “Blank line (paragraphs)”.';
    }

    return '';
  }

  function goToIndex(index) {
    if (index < 0 || index >= state.citations.length) return;
    state.currentIndex = index;
    saveState();
    renderCitation();
    renderList();
    renderProgress(); // keep in sync (no change but cheap)
    // Ensure the active list item is visible when list is open
    scrollActiveListItemIntoView();
  }

  function scrollActiveListItemIntoView() {
    if (!state.listOpen) return;
    const active = el.citationList.querySelector('.list-item.is-active');
    if (active && typeof active.scrollIntoView === 'function') {
      active.scrollIntoView({ block: 'nearest' });
    }
  }

  function goPrev() {
    if (state.currentIndex > 0) {
      goToIndex(state.currentIndex - 1);
    }
  }

  function goNext() {
    if (state.currentIndex < state.citations.length - 1) {
      goToIndex(state.currentIndex + 1);
    }
  }

  function goToNextIncomplete() {
    const total = state.citations.length;
    if (total === 0) return;

    // Search forward from the next item, then wrap around.
    for (let offset = 1; offset <= total; offset++) {
      const i = (state.currentIndex + offset) % total;
      if (!state.completed.has(i)) {
        goToIndex(i);
        return;
      }
    }

    // All done — keep position as-is.
  }

  function toggleComplete() {
    const i = state.currentIndex;
    if (i < 0 || i >= state.citations.length) return;
    if (state.completed.has(i)) {
      state.completed.delete(i);
    } else {
      state.completed.add(i);
      // Optional nice flow: auto-advance to next incomplete/next if not last
      // but only when marking as done (not unmarking)
      // We'll auto-advance if there is a next citation.
      if (i < state.citations.length - 1) {
        state.currentIndex = i + 1;
      }
    }
    saveState();
    renderCitation();
    renderProgress();
    renderList();
    scrollActiveListItemIntoView();
  }

  function copyCurrentCitation() {
    const text = state.citations[state.currentIndex];
    if (!text) return;

    const onSuccess = () => {
      el.copyLabel.textContent = 'Copied!';
      setTimeout(() => { el.copyLabel.textContent = 'Copy'; }, 1200);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(onSuccess).catch(() => fallbackCopy(text, onSuccess));
    } else {
      fallbackCopy(text, onSuccess);
    }
  }

  function fallbackCopy(text, onSuccess) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'absolute';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      onSuccess();
    } catch (e) {
      // ignore
    }
    document.body.removeChild(ta);
  }

  function resetProgress() {
    if (state.citations.length === 0) return;
    const confirmed = window.confirm('Clear completion marks for all paragraphs in this text?');
    if (!confirmed) return;
    state.completed = new Set();
    saveState();
    renderCitation();
    renderProgress();
    renderList();
  }

  function editList() {
    // Bring the input panel into view and focus the textarea.
    // We keep the loaded citations so the user doesn't lose progress unless they reload.
    showError('');
    el.citationInput.focus({ preventScroll: false });
    el.inputPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function startNewList() {
    const confirmed = window.confirm('Start over? This clears the loaded text and progress (your display settings will stay).');
    if (!confirmed) return;

    state.rawText = '';
    state.citations = [];
    state.currentIndex = 0;
    state.completed = new Set();
    state.listOpen = false;
    listFilterText = '';
    if (el.listFilter) el.listFilter.value = '';
    el.citationInput.value = '';
    showError('');
    showNotice('');
    renderInputMeta();
    saveState();
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function clearInput() {
    el.citationInput.value = '';
    state.rawText = '';
    showError('');
    showNotice('');
    renderInputMeta();
    saveState();
  }

  function loadSample() {
    const sample = [
      'Reading long blocks of text on a screen can be tiring, especially when you keep losing your place. Breaking the text into smaller pieces makes it easier to focus on one idea at a time.',
      'PassageView takes a pasted article, essay, or set of notes and splits it into paragraphs. You can move through them one by one, mark the ones you have finished, and adjust the display so the text is comfortable to read.',
      'This can be useful for proofreading, studying, reading aloud, or copying text into another document without juggling a crowded page.'
    ].join('\n\n');

    el.citationInput.value = sample;
    state.rawText = sample;
    el.splitMode.value = 'blank';
    state.splitMode = 'blank';
    showError('');
    showNotice('');
    renderInputMeta();
    saveState();
    loadCitationsFromInput();
  }

  async function handleFileImport(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    try {
      const text = await readFileAsText(file);
      el.citationInput.value = text;
      state.rawText = text;
      showError('');
      showNotice('');
      renderInputMeta();
      saveState();
    } catch (err) {
      showError('Could not read that file. Try a plain .txt file.');
    } finally {
      // Reset so the same file can be selected again.
      event.target.value = '';
    }
  }

  async function handleDrop(event) {
    const dt = event.dataTransfer;
    if (!dt) return;

    // Prefer a dropped file
    if (dt.files && dt.files.length > 0) {
      const file = dt.files[0];
      try {
        const text = await readFileAsText(file);
        el.citationInput.value = text;
        state.rawText = text;
        showError('');
        showNotice('');
        renderInputMeta();
        saveState();
      } catch (err) {
        showError('Could not read that file. Try a plain .txt file.');
      }
      return;
    }

    // Fallback: dropped plain text
    const text = dt.getData('text/plain');
    if (text) {
      el.citationInput.value = text;
      state.rawText = text;
      showError('');
      showNotice('');
      renderInputMeta();
      saveState();
    }
  }

  function readFileAsText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error || new Error('File read failed'));
      reader.readAsText(file);
    });
  }

  function getAllCitationsText() {
    return state.citations.join('\n\n');
  }

  function copyAllCitations() {
    if (state.citations.length === 0) {
      showError('Load some text first.');
      return;
    }
    const text = getAllCitationsText();
    const onSuccess = () => {
      el.copyAllBtn.textContent = 'Copied!';
      setTimeout(() => { el.copyAllBtn.textContent = 'Copy all'; }, 1200);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(onSuccess).catch(() => fallbackCopy(text, onSuccess));
    } else {
      fallbackCopy(text, onSuccess);
    }
  }

  function downloadCitations() {
    if (state.citations.length === 0) {
      showError('Load some text first.');
      return;
    }
    const text = getAllCitationsText();
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'passage.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // --------------------------------------------------
  // Event wiring
  // --------------------------------------------------
  function bindEvents() {
    el.loadCitations.addEventListener('click', loadCitationsFromInput);

    el.clearInput.addEventListener('click', clearInput);
    el.sampleBtn.addEventListener('click', loadSample);
    el.fileInput.addEventListener('change', handleFileImport);
    el.copyAllBtn.addEventListener('click', copyAllCitations);
    el.downloadBtn.addEventListener('click', downloadCitations);

    // Drag and drop import
    ['dragenter', 'dragover'].forEach(evt => {
      el.citationInput.addEventListener(evt, (e) => {
        e.preventDefault();
        el.citationInput.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach(evt => {
      el.citationInput.addEventListener(evt, (e) => {
        e.preventDefault();
        el.citationInput.classList.remove('is-dragover');
      });
    });
    el.citationInput.addEventListener('drop', handleDrop);

    el.splitMode.addEventListener('change', (e) => {
      const val = e.target.value;
      if (['auto', 'line', 'blank'].includes(val)) {
        state.splitMode = val;
        saveState();
      }
    });

    el.citationInput.addEventListener('input', () => {
      showError('');
      showNotice('');
      renderInputMeta();
      // Save draft text (but don't overwrite parsed citations)
      state.rawText = el.citationInput.value;
      saveState();
    });

    el.editListBtn.addEventListener('click', editList);
    el.newListBtn.addEventListener('click', startNewList);

    el.prevBtn.addEventListener('click', goPrev);
    el.nextBtn.addEventListener('click', goNext);
    el.nextIncompleteBtn.addEventListener('click', goToNextIncomplete);
    el.completeBtn.addEventListener('click', toggleComplete);
    el.copyCitation.addEventListener('click', copyCurrentCitation);

    el.resetProgress.addEventListener('click', resetProgress);

    // Settings
    el.fontSizeRange.addEventListener('input', (e) => {
      state.settings.fontSize = clampNumber(e.target.value, 18, 48, 28);
      applyReadingSettings();
      el.fontSizeValue.textContent = state.settings.fontSize + 'px';
      saveState();
    });

    el.lineHeightRange.addEventListener('input', (e) => {
      state.settings.lineHeight = clampNumber(e.target.value, 1.2, 2.4, 1.7);
      // keep one decimal
      state.settings.lineHeight = Math.round(state.settings.lineHeight * 10) / 10;
      applyReadingSettings();
      el.lineHeightValue.textContent = Number(state.settings.lineHeight).toFixed(1);
      saveState();
    });

    el.fontFamilySelect.addEventListener('change', (e) => {
      const val = e.target.value;
      if (['serif', 'source-serif', 'sans', 'system'].includes(val)) {
        state.settings.fontFamily = val;
        applyReadingSettings();
        saveState();
      }
    });

    // Theme & focus
    el.themeToggle.addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      renderTheme();
      saveState();
    });

    el.focusToggle.addEventListener('click', () => {
      state.focusMode = !state.focusMode;
      renderFocusMode();
      saveState();
    });

    // List toggle
    el.listToggle.addEventListener('click', () => {
      state.listOpen = !state.listOpen;
      renderList();
      saveState();
    });

    el.listFilter.addEventListener('input', (e) => {
      listFilterText = e.target.value || '';
      renderList();
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', handleKeydown);
  }

  function handleKeydown(e) {
    // Ignore when typing in form fields or when modifiers are held (except shift alone)
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) {
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (state.citations.length === 0) return;

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    } else if (e.key === 'c' || e.key === 'C') {
      e.preventDefault();
      toggleComplete();
    } else if (e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      goToNextIncomplete();
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      state.focusMode = !state.focusMode;
      renderFocusMode();
      saveState();
    }
  }

  // --------------------------------------------------
  // Init
  // --------------------------------------------------
  function init() {
    // Restore raw text into textarea
    el.citationInput.value = state.rawText || '';
    if (el.splitMode) {
      el.splitMode.value = state.splitMode || 'auto';
    }

    // Apply theme early to avoid flash
    renderTheme();
    applyReadingSettings();

    bindEvents();
    render();
    registerServiceWorker();
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Offline support is optional; ignore registration failures.
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
