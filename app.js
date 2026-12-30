(() => {
  'use strict';

  const DB_NAME = 'nagham_music_db';
  const DB_VERSION = 1;
  const STORE_NAME = 'tracks';
  const SEEDED_KEY = 'nagham_demo_seeded_v1';
  const THEME_KEY = 'nagham_theme';
  const SPEEDS = [0.75, 1.0, 1.25, 1.5, 2.0];
  const SLEEP_MINUTES = [0, 5, 15, 30, 60];

  const DEFAULT_COVER = './assets/cover_nagham.jpg';
  const DEMO_COVERS = {
    sunrise: './assets/cover_sunrise.jpg',
    night: './assets/cover_night.jpg',
  };

  // DOM Elements
  const audio = document.getElementById('audio-el');
  const pageTitle = document.getElementById('page-title');
  const pageSubtitle = document.getElementById('page-subtitle');
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const iconSun = document.getElementById('theme-icon-sun');
  const iconMoon = document.getElementById('theme-icon-moon');

  const tabViews = {
    library: document.getElementById('view-library'),
    search: document.getElementById('view-search'),
    download: document.getElementById('view-download'),
    favorites: document.getElementById('view-favorites'),
  };
  const tabBtns = Array.from(document.querySelectorAll('.tab-item'));

  const searchInput = document.getElementById('search-input');
  const quickPlayAllBtn = document.getElementById('quick-play-all-btn');
  const libraryCountLabel = document.getElementById('library-count-label');
  const storageUsageLabel = document.getElementById('storage-usage-label');
  const trackListEl = document.getElementById('track-list');
  const libraryEmpty = document.getElementById('library-empty');
  const libraryEmptyTitle = document.getElementById('library-empty-title');
  const libraryEmptyDesc = document.getElementById('library-empty-desc');
  const goToSearchBtn = document.getElementById('go-to-search-btn');

  // Online search elements
  const onlineSearchForm = document.getElementById('online-search-form');
  const onlineSearchInput = document.getElementById('online-search-input');
  const onlineSearchBtn = document.getElementById('online-search-btn');
  const sourcePills = Array.from(document.querySelectorAll('.source-pill'));
  const suggestionChips = Array.from(document.querySelectorAll('.suggestion-chip'));
  const sourceHint = document.getElementById('source-hint');
  const onlineSearchFeedback = document.getElementById('online-search-feedback');
  const onlineSearchLoading = document.getElementById('online-search-loading');
  const onlineResultsList = document.getElementById('online-results-list');
  const onlineSearchEmpty = document.getElementById('online-search-empty');

  const favoritesCountLabel = document.getElementById('favorites-count-label');
  const favoritesListEl = document.getElementById('favorites-list');
  const favoritesEmpty = document.getElementById('favorites-empty');

  const downloadForm = document.getElementById('download-form');
  const audioUrlInput = document.getElementById('audio-url-input');
  const audioTitleInput = document.getElementById('audio-title-input');
  const audioArtistInput = document.getElementById('audio-artist-input');
  const downloadProgressWrap = document.getElementById('download-progress-wrap');
  const downloadStatusText = document.getElementById('download-status-text');
  const downloadPercentText = document.getElementById('download-percent-text');
  const downloadProgressFill = document.getElementById('download-progress-fill');
  const downloadFeedback = document.getElementById('download-feedback');
  const downloadSubmitBtn = document.getElementById('download-submit-btn');

  const fileImportInput = document.getElementById('file-import-input');
  const fileImportBtn = document.getElementById('file-import-btn');
  const importFeedback = document.getElementById('import-feedback');

  const miniPlayer = document.getElementById('mini-player');
  const miniProgressFill = document.getElementById('mini-progress-fill');
  const openPlayerBtn = document.getElementById('open-player-btn');
  const miniCover = document.getElementById('mini-cover');
  const miniTitle = document.getElementById('mini-title');
  const miniArtist = document.getElementById('mini-artist');
  const miniPlayBtn = document.getElementById('mini-play-btn');
  const miniNextBtn = document.getElementById('mini-next-btn');

  const playerSheet = document.getElementById('player-sheet');
  const sheetBackdrop = document.getElementById('sheet-backdrop');
  const closePlayerBtn = document.getElementById('close-player-btn');
  const sheetExportBtn = document.getElementById('sheet-export-btn');
  const sheetModeLabel = document.getElementById('sheet-mode-label');
  const sheetCover = document.getElementById('sheet-cover');
  const sheetTitle = document.getElementById('sheet-title');
  const sheetArtist = document.getElementById('sheet-artist');
  const sheetFavBtn = document.getElementById('sheet-fav-btn');
  const seekSlider = document.getElementById('seek-slider');
  const currentTimeEl = document.getElementById('current-time');
  const remainingTimeEl = document.getElementById('remaining-time');
  const shuffleBtn = document.getElementById('shuffle-btn');
  const prevBtn = document.getElementById('prev-btn');
  const mainPlayBtn = document.getElementById('main-play-btn');
  const nextBtn = document.getElementById('next-btn');
  const repeatBtn = document.getElementById('repeat-btn');
  const repeatOneBadge = document.getElementById('repeat-one-badge');
  const volumeSlider = document.getElementById('volume-slider');
  const speedBtn = document.getElementById('speed-btn');
  const speedLabel = document.getElementById('speed-label');
  const sleepBtn = document.getElementById('sleep-btn');
  const sleepLabel = document.getElementById('sleep-label');
  const sleepBadge = document.getElementById('sleep-badge');
  const visualizerCanvas = document.getElementById('visualizer-canvas');
  const vCtx = visualizerCanvas.getContext('2d');
  const toastEl = document.getElementById('toast');

  // App State
  let db = null;
  let tracks = [];
  let activeTab = 'library';
  let currentTrackId = null; // local IndexedDB track
  let currentStreamItem = null; // remote preview/stream item
  let currentObjectUrl = null;
  let isSeeking = false;
  let shuffleEnabled = false;
  let repeatMode = 'off'; // off | all | one
  let speedIndex = 1; // 1.0x
  let sleepIndex = 0; // off
  let sleepEndTime = null;
  let sleepTimerInterval = null;
  let toastTimer = null;

  // Online search state
  let activeSource = 'all'; // all | itunes | archive | audius
  let onlineResults = [];
  const archiveFileCache = new Map();
  const downloadingIds = new Set();

  // Visualizer state (kept independent of <audio> so cross-origin iOS streams always play reliably)
  let visualizerRaf = null;
  let visualizerPhase = 0;

  // ---------- IndexedDB Helpers ----------
  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const database = e.target.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          database.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function dbGetAll() {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  function dbPut(record) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).put(record);
      req.onsuccess = () => resolve(record);
      req.onerror = () => reject(req.error);
    });
  }

  function dbDelete(id) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  // ---------- Pure JS Ambient Demo Track Synthesizer (WAV Blob) ----------
  function createAmbientWavBlob({ chords, melody, bpm = 72, totalSeconds = 20 }) {
    const sampleRate = 22050;
    const totalSamples = Math.floor(sampleRate * totalSeconds);
    const left = new Float32Array(totalSamples);
    const right = new Float32Array(totalSamples);
    const beatSec = 60 / bpm;

    const chordDuration = totalSeconds / chords.length;
    for (let c = 0; c < chords.length; c++) {
      const freqs = chords[c];
      const start = Math.floor(c * chordDuration * sampleRate);
      const end = Math.min(totalSamples, Math.floor((c + 1) * chordDuration * sampleRate));
      const len = end - start;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const rel = i / len;
        const env = Math.sin(Math.min(1, rel * 3.5) * (Math.PI / 2)) *
                    Math.sin(Math.min(1, (1 - rel) * 3.2) * (Math.PI / 2));
        let sumL = 0;
        let sumR = 0;
        for (let k = 0; k < freqs.length; k++) {
          const f = freqs[k];
          const detune = (k % 2 === 0 ? 1 : -1) * 0.25;
          sumL += Math.sin(2 * Math.PI * (f + detune) * t) * 0.55 +
                  Math.sin(2 * Math.PI * f * 2 * t) * 0.08;
          sumR += Math.sin(2 * Math.PI * (f - detune) * t) * 0.55 +
                  Math.sin(2 * Math.PI * f * 2 * t) * 0.08;
        }
        const gain = (env * 0.16) / freqs.length;
        left[start + i] += sumL * gain;
        right[start + i] += sumR * gain;
      }
    }

    melody.forEach(([beat, freq, durBeats = 1.6], idx) => {
      const startSec = beat * beatSec;
      if (startSec >= totalSeconds) return;
      const start = Math.floor(startSec * sampleRate);
      const noteLen = Math.min(totalSamples - start, Math.floor(durBeats * beatSec * sampleRate));
      const pan = idx % 2 === 0 ? 0.62 : 0.38;
      for (let i = 0; i < noteLen; i++) {
        const t = i / sampleRate;
        const attack = Math.min(1, t / 0.018);
        const decay = Math.exp(-t * 2.15);
        const tone =
          Math.sin(2 * Math.PI * freq * t) * 0.72 +
          Math.sin(2 * Math.PI * freq * 2 * t) * 0.18 * Math.exp(-t * 3.5) +
          Math.sin(2 * Math.PI * freq * 3 * t) * 0.06 * Math.exp(-t * 6);
        const sample = tone * attack * decay * 0.26;
        left[start + i] += sample * pan;
        right[start + i] += sample * (1 - pan);
      }
    });

    const fadeLen = Math.floor(sampleRate * 0.8);
    for (let i = 0; i < totalSamples; i++) {
      let fade = 1;
      if (i < fadeLen) fade = i / fadeLen;
      else if (i > totalSamples - fadeLen) fade = (totalSamples - i) / fadeLen;
      left[i] = Math.tanh(left[i] * fade * 1.15);
      right[i] = Math.tanh(right[i] * fade * 1.15);
    }

    const buffer = new ArrayBuffer(44 + totalSamples * 4);
    const view = new DataView(buffer);
    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + totalSamples * 4, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 2, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 4, true);
    view.setUint16(32, 4, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, totalSamples * 4, true);

    let offset = 44;
    for (let i = 0; i < totalSamples; i++) {
      view.setInt16(offset, Math.max(-1, Math.min(1, left[i])) * 32767, true);
      view.setInt16(offset + 2, Math.max(-1, Math.min(1, right[i])) * 32767, true);
      offset += 4;
    }
    return new Blob([buffer], { type: 'audio/wav' });
  }

  async function seedDemoTracksIfNeeded() {
    if (localStorage.getItem(SEEDED_KEY) === '1') return;

    const sunriseBlob = createAmbientWavBlob({
      bpm: 66,
      totalSeconds: 22,
      chords: [
        [146.83, 220.0, 293.66, 369.99],
        [155.56, 233.08, 311.13, 392.0],
        [146.83, 220.0, 277.18, 369.99],
        [146.83, 220.0, 293.66, 369.99],
      ],
      melody: [
        [0.5, 587.33, 2.0],
        [2.5, 622.25, 1.4],
        [4.0, 587.33, 2.0],
        [6.0, 493.88, 1.5],
        [7.5, 554.37, 2.0],
        [10.0, 587.33, 2.2],
        [12.5, 622.25, 1.4],
        [14.0, 739.99, 2.2],
        [16.5, 622.25, 1.5],
        [18.0, 587.33, 3.0],
        [21.0, 440.0, 2.4],
      ],
    });

    const nightBlob = createAmbientWavBlob({
      bpm: 60,
      totalSeconds: 22,
      chords: [
        [130.81, 196.0, 233.08, 311.13],
        [116.54, 174.61, 220.0, 293.66],
        [103.83, 155.56, 196.0, 261.63],
        [98.0, 146.83, 196.0, 246.94],
      ],
      melody: [
        [0.5, 523.25, 2.2],
        [2.8, 466.16, 1.8],
        [5.0, 392.0, 2.4],
        [7.5, 466.16, 1.5],
        [9.2, 523.25, 2.0],
        [11.5, 415.3, 2.0],
        [14.0, 392.0, 2.0],
        [16.2, 349.23, 1.8],
        [18.2, 392.0, 3.2],
      ],
    });

    const now = Date.now();
    await dbPut({
      id: 'demo-sunrise',
      title: 'فجر المتوسط (تجريبي)',
      artist: 'مكتبة نغم',
      duration: 22,
      size: sunriseBlob.size,
      mimeType: 'audio/wav',
      blob: sunriseBlob,
      coverUrl: DEMO_COVERS.sunrise,
      isFavorite: true,
      sourceType: 'demo',
      createdAt: now,
    });
    await dbPut({
      id: 'demo-night',
      title: 'هدوء الليل (تجريبي)',
      artist: 'مكتبة نغم',
      duration: 22,
      size: nightBlob.size,
      mimeType: 'audio/wav',
      blob: nightBlob,
      coverUrl: DEMO_COVERS.night,
      isFavorite: false,
      sourceType: 'demo',
      createdAt: now - 1000,
    });
    localStorage.setItem(SEEDED_KEY, '1');
  }

  // ---------- Utilities ----------
  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const total = Math.floor(sec);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return '0 KB';
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function extractTitleFromUrl(urlStr) {
    try {
      const parsed = new URL(urlStr);
      const last = parsed.pathname.split('/').filter(Boolean).pop() || '';
      const decoded = decodeURIComponent(last).replace(/\.(mp3|m4a|wav|ogg|flac|aac|opus)$/i, '');
      return decoded.replace(/[-_]+/g, ' ').trim() || 'أغنية جديدة';
    } catch {
      return 'أغنية جديدة';
    }
  }

  function extractTitleFromFilename(name) {
    return name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'ملف صوتي';
  }

  function probeDuration(blob) {
    return new Promise((resolve) => {
      const tmp = document.createElement('audio');
      const url = URL.createObjectURL(blob);
      const done = (val) => {
        URL.revokeObjectURL(url);
        resolve(Number.isFinite(val) ? val : 0);
      };
      tmp.preload = 'metadata';
      tmp.onloadedmetadata = () => done(tmp.duration);
      tmp.onerror = () => done(0);
      setTimeout(() => done(0), 4000);
      tmp.src = url;
    });
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2600);
  }

  function setInlineFeedback(el, type, msg) {
    el.className = `inline-feedback ${type}`;
    el.textContent = msg;
    el.hidden = false;
  }

  function getTrackById(id) {
    return tracks.find((t) => t.id === id) || null;
  }

  function isSavedOnlineId(onlineId) {
    return tracks.some((t) => t.onlineId === onlineId);
  }

  function getCurrentPlaylist() {
    if (activeTab === 'favorites') {
      const favs = tracks.filter((t) => t.isFavorite);
      if (favs.length > 0) return favs;
    }
    return tracks;
  }

  function updateStorageLabel() {
    const totalBytes = tracks.reduce((sum, t) => sum + (t.size || 0), 0);
    storageUsageLabel.textContent = formatBytes(totalBytes);
  }

  // ---------- Theme ----------
  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
    applyTheme(saved || (prefersLight ? 'light' : 'dark'));
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const isLight = theme === 'light';
    iconSun.hidden = isLight;
    iconMoon.hidden = !isLight;
  }

  themeToggleBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = current === 'dark' ? 'light' : 'dark';
    localStorage.setItem(THEME_KEY, next);
    applyTheme(next);
  });

  // ---------- Tabs ----------
  const TAB_HEADERS = {
    library: ['المكتبة', 'محفوظة على جهازك بدون إنترنت'],
    search: ['بحث عبر الإنترنت', 'ابحث واستمع وحمّل مباشرة إلى مكتبتك'],
    download: ['تحميل', 'من رابط مباشر أو من ملفات الآيفون'],
    favorites: ['المفضلة', 'مقاطعك المميزة في مكان واحد'],
  };

  function switchTab(tab) {
    activeTab = tab;
    Object.entries(tabViews).forEach(([key, el]) => {
      el.classList.toggle('active', key === tab);
    });
    tabBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    const [title, subtitle] = TAB_HEADERS[tab];
    pageTitle.textContent = title;
    pageSubtitle.textContent = subtitle;
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  goToSearchBtn.addEventListener('click', () => switchTab('search'));

  // ---------- Rendering Offline Track Lists ----------
  function createTrackRow(track) {
    const li = document.createElement('li');
    const isCurrent = !currentStreamItem && track.id === currentTrackId;
    const isPlaying = isCurrent && !audio.paused;
    li.className = `track-row${isCurrent ? ' is-current' : ''}${isPlaying ? ' is-playing' : ''}`;
    li.dataset.id = track.id;

    const mainBtn = document.createElement('button');
    mainBtn.type = 'button';
    mainBtn.className = 'track-main';
    mainBtn.setAttribute('aria-label', `تشغيل ${track.title}`);
    mainBtn.addEventListener('click', () => {
      if (isCurrent) togglePlayPause();
      else playTrack(track.id);
    });

    const coverWrap = document.createElement('div');
    coverWrap.className = 'track-cover-wrap';
    const img = document.createElement('img');
    img.className = 'track-cover';
    img.src = track.coverUrl || DEFAULT_COVER;
    img.alt = '';
    img.onerror = () => { img.src = DEFAULT_COVER; };
    coverWrap.appendChild(img);

    if (isCurrent) {
      const bars = document.createElement('div');
      bars.className = 'playing-bars';
      bars.innerHTML = '<span></span><span></span><span></span>';
      coverWrap.appendChild(bars);
    }

    const info = document.createElement('div');
    info.className = 'track-info';
    const titleEl = document.createElement('span');
    titleEl.className = 'track-title';
    titleEl.textContent = track.title;

    const metaEl = document.createElement('span');
    metaEl.className = 'track-meta';
    const artistSpan = document.createElement('span');
    artistSpan.textContent = track.artist || 'غير معروف';
    const dot1 = document.createElement('span');
    dot1.className = 'track-meta-dot';
    dot1.textContent = '•';
    const durSpan = document.createElement('span');
    durSpan.className = 'tabular';
    durSpan.textContent = formatTime(track.duration);
    metaEl.append(artistSpan, dot1, durSpan);

    info.append(titleEl, metaEl);
    mainBtn.append(coverWrap, info);

    const actions = document.createElement('div');
    actions.className = 'track-actions';

    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = `row-icon-btn${track.isFavorite ? ' fav-active' : ''}`;
    favBtn.setAttribute('aria-label', track.isFavorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة');
    favBtn.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>`;
    favBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFavorite(track.id);
    });

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'row-icon-btn';
    saveBtn.setAttribute('aria-label', 'حفظ على الجهاز');
    saveBtn.title = 'حفظ على الجهاز';
    saveBtn.innerHTML = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>`;
    saveBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      exportTrack(track);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'row-icon-btn delete-btn';
    delBtn.setAttribute('aria-label', 'حذف المقطع');
    delBtn.title = 'حذف';
    delBtn.innerHTML = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>`;
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteTrack(track.id);
    });

    actions.append(favBtn, saveBtn, delBtn);
    li.append(mainBtn, actions);
    return li;
  }

  function renderLists() {
    const query = searchInput.value.trim().toLowerCase();
    const filtered = tracks.filter((t) => {
      if (!query) return true;
      return (
        (t.title || '').toLowerCase().includes(query) ||
        (t.artist || '').toLowerCase().includes(query)
      );
    });

    trackListEl.innerHTML = '';
    filtered.forEach((t) => trackListEl.appendChild(createTrackRow(t)));
    libraryCountLabel.textContent = `${filtered.length} ${filtered.length === 1 ? 'مقطع' : 'مقاطع'}`;
    updateStorageLabel();

    if (filtered.length === 0) {
      libraryEmpty.hidden = false;
      if (tracks.length === 0) {
        libraryEmptyTitle.textContent = 'مكتبتك فارغة الآن';
        libraryEmptyDesc.textContent = 'ابحث عن أغنية عبر الإنترنت من تبويب «بحث» أو استورد ملفاً من جهازك.';
      } else {
        libraryEmptyTitle.textContent = 'لا توجد مقاطع مطابقة';
        libraryEmptyDesc.textContent = 'جرّب البحث بكلمة أخرى أو ابحث عبر الإنترنت.';
      }
    } else {
      libraryEmpty.hidden = true;
    }

    const favs = tracks.filter((t) => t.isFavorite);
    favoritesListEl.innerHTML = '';
    favs.forEach((t) => favoritesListEl.appendChild(createTrackRow(t)));
    favoritesCountLabel.textContent = `${favs.length} في المفضلة`;
    favoritesEmpty.hidden = favs.length > 0;

    if (onlineResults.length > 0) renderOnlineResults();
  }

  // ---------- Online Search Engines ----------
  const SOURCE_HINTS = {
    all: 'يبحث في جميع المصادر معاً ويعرض أغاني الفنانين الرسمية مع المعاينة والروابط، والمقاطع الكاملة القابلة للتحميل بدون إنترنت.',
    itunes: 'نتائج رسمية لأغلب الفنانين العرب والعالميين (معاينة 30ث + فتح الأغنية كاملة على Apple Music / Spotify / YouTube).',
    archive: 'مقاطع موسيقية كاملة بصيغة MP3 مرتّبة حسب الأكثر تحميلاً، قابلة للحفظ بدون إنترنت.',
    audius: 'أغانٍ كاملة من فنانين مستقلين؛ يدعم البث للجميع والتحميل للمقاطع المتاحة من الفنان.',
  };

  sourcePills.forEach((pill) => {
    pill.addEventListener('click', () => {
      activeSource = pill.dataset.source;
      sourcePills.forEach((p) => p.classList.toggle('active', p === pill));
      sourceHint.textContent = SOURCE_HINTS[activeSource];
      const q = onlineSearchInput.value.trim();
      if (q) runOnlineSearch(q);
      else if (activeSource === 'audius') loadAudiusTrending();
      else {
        onlineResults = [];
        onlineResultsList.innerHTML = '';
        onlineSearchEmpty.hidden = false;
        onlineSearchFeedback.hidden = true;
      }
    });
  });

  suggestionChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      onlineSearchInput.value = chip.dataset.q;
      runOnlineSearch(chip.dataset.q);
    });
  });

  onlineSearchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = onlineSearchInput.value.trim();
    if (!q) {
      setInlineFeedback(onlineSearchFeedback, 'error', 'اكتب اسم أغنية أو فنان للبحث.');
      return;
    }
    runOnlineSearch(q);
  });

  async function searchArchive(query) {
    const cleanQ = query.replace(/[()"]/g, ' ').trim();
    // Filter for real music recordings and sort by popularity instead of returning lectures/podcasts
    const expr = `mediatype:audio AND format:MP3 AND subject:(music OR song OR arabic OR موسيقى OR أغنية OR اغاني OR طرب) AND (${cleanQ})`;
    const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(expr)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=downloads&sort[]=downloads+desc&rows=12&output=json`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('ARCHIVE_ERR');
    const data = await res.json();
    let docs = (data.response && data.response.docs) || [];

    // Fallback to broader MP3 query if strict music subject returned nothing
    if (docs.length === 0) {
      const broadExpr = `mediatype:audio AND format:MP3 AND (${cleanQ})`;
      const broadUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(broadExpr)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=downloads&sort[]=downloads+desc&rows=10&output=json`;
      const broadRes = await fetch(broadUrl);
      if (broadRes.ok) {
        const broadData = await broadRes.json();
        docs = (broadData.response && broadData.response.docs) || [];
      }
    }

    return docs
      .filter((d) => d.identifier && d.title)
      .map((d) => ({
        onlineId: `archive:${d.identifier}`,
        source: 'archive',
        identifier: d.identifier,
        title: Array.isArray(d.title) ? d.title[0] : String(d.title),
        artist: Array.isArray(d.creator) ? d.creator[0] : (d.creator || 'أرشيف الموسيقى'),
        duration: 0,
        coverUrl: `https://archive.org/services/img/${encodeURIComponent(d.identifier)}`,
        downloadable: true,
        streamUrl: null,
        downloadUrl: null,
        mimeType: 'audio/mpeg',
        officialUrl: `https://archive.org/details/${encodeURIComponent(d.identifier)}`,
      }));
  }

  async function resolveArchiveAudio(item) {
    if (archiveFileCache.has(item.identifier)) {
      return archiveFileCache.get(item.identifier);
    }
    const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(item.identifier)}/files`);
    if (!res.ok) throw new Error('META_ERR');
    const data = await res.json();
    const files = (data.result || []).filter((f) => f && f.name && /\.mp3$/i.test(f.name) && !/_sample/i.test(f.name));
    if (files.length === 0) throw new Error('NO_MP3');
    const chosen = files.find((f) => String(f.format || '').includes('VBR MP3')) || files[0];
    const encodedName = chosen.name.split('/').map(encodeURIComponent).join('/');
    const url = `https://archive.org/download/${encodeURIComponent(item.identifier)}/${encodedName}`;
    const meta = {
      url,
      size: Number(chosen.size) || 0,
      length: Number(chosen.length) || 0,
    };
    archiveFileCache.set(item.identifier, meta);
    return meta;
  }

  function mapAudiusTracks(items) {
    return items
      .filter((t) => t && t.id && t.is_streamable !== false)
      .slice(0, 14)
      .map((t) => ({
        onlineId: `audius:${t.id}`,
        source: 'audius',
        title: t.title || 'مقطع صوتي',
        artist: (t.user && t.user.name) || 'فنان مستقل',
        duration: Number(t.duration) || 0,
        coverUrl: (t.artwork && (t.artwork['480x480'] || t.artwork['150x150'])) || DEFAULT_COVER,
        downloadable: !!t.is_downloadable,
        streamUrl: `https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(t.id)}/stream?app_name=nagham`,
        downloadUrl: `https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(t.id)}/download?app_name=nagham`,
        mimeType: 'audio/mpeg',
      }));
  }

  async function searchAudius(query) {
    const url = `https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=nagham`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('AUDIUS_ERR');
    const data = await res.json();
    return mapAudiusTracks((data && data.data) || []);
  }

  async function loadAudiusTrending() {
    onlineSearchFeedback.hidden = true;
    onlineSearchEmpty.hidden = true;
    onlineResultsList.innerHTML = '';
    onlineSearchLoading.hidden = false;
    try {
      const res = await fetch('https://discoveryprovider.audius.co/v1/tracks/trending?limit=12&app_name=nagham');
      if (!res.ok) throw new Error('TREND_ERR');
      const data = await res.json();
      onlineResults = mapAudiusTracks((data && data.data) || []);
      renderOnlineResults();
    } catch {
      onlineSearchEmpty.hidden = false;
    } finally {
      onlineSearchLoading.hidden = true;
    }
  }

  function mapItunesTrack(t) {
    return {
      onlineId: `itunes:${t.trackId}`,
      source: 'itunes',
      title: t.trackName || 'أغنية',
      artist: t.artistName || 'فنان',
      duration: 30,
      coverUrl: (t.artworkUrl100 || '').replace('100x100bb', '300x300bb') || DEFAULT_COVER,
      downloadable: false,
      streamUrl: t.previewUrl,
      downloadUrl: null,
      mimeType: 'audio/mp4',
      officialUrl: t.trackViewUrl || null,
    };
  }

  async function searchItunes(query) {
    // Run artist lookup + song search in parallel against Tunisia/regional catalog for accurate artist hits
    const songUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&country=TN&media=music&entity=song&limit=16`;
    const artistUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&country=TN&entity=musicArtist&limit=1`;
    const [songRes, artistRes] = await Promise.allSettled([fetch(songUrl), fetch(artistUrl)]);

    const combined = [];
    const seen = new Set();
    const pushUnique = (t) => {
      if (!t || !t.trackId || !t.previewUrl || seen.has(t.trackId)) return;
      seen.add(t.trackId);
      combined.push(mapItunesTrack(t));
    };

    // Prioritize top songs by matching artist name (e.g. searching "Samara" or "Balti")
    if (artistRes.status === 'fulfilled' && artistRes.value.ok) {
      try {
        const aData = await artistRes.value.json();
        const artist = aData.results && aData.results[0];
        if (artist && artist.artistId && artist.artistName) {
          const normQ = query.trim().toLowerCase();
          const normA = artist.artistName.trim().toLowerCase();
          if (normA.includes(normQ) || normQ.includes(normA)) {
            const lookupRes = await fetch(`https://itunes.apple.com/lookup?id=${encodeURIComponent(artist.artistId)}&country=TN&entity=song&limit=15`);
            if (lookupRes.ok) {
              const lData = await lookupRes.json();
              (lData.results || []).slice(1).forEach(pushUnique);
            }
          }
        }
      } catch {
        // Continue with song search results
      }
    }

    if (songRes.status === 'fulfilled' && songRes.value.ok) {
      const sData = await songRes.value.json();
      (sData.results || []).forEach(pushUnique);
    }

    if (combined.length === 0 && songRes.status !== 'fulfilled') {
      throw new Error('ITUNES_ERR');
    }
    return combined.slice(0, 18);
  }

  async function runOnlineSearch(query) {
    onlineSearchFeedback.hidden = true;
    onlineSearchEmpty.hidden = true;
    onlineResultsList.innerHTML = '';
    onlineSearchLoading.hidden = false;
    onlineSearchBtn.disabled = true;

    try {
      if (activeSource === 'all') {
        const [itunesR, archiveR, audiusR] = await Promise.allSettled([
          searchItunes(query),
          searchArchive(query),
          searchAudius(query),
        ]);
        const list = [];
        if (archiveR.status === 'fulfilled') list.push(...archiveR.value.slice(0, 8));
        if (audiusR.status === 'fulfilled') list.push(...audiusR.value.slice(0, 8));
        if (itunesR.status === 'fulfilled') list.push(...itunesR.value.slice(0, 12));
        onlineResults = list;
      } else if (activeSource === 'archive') {
        onlineResults = await searchArchive(query);
      } else if (activeSource === 'audius') {
        onlineResults = await searchAudius(query);
      } else {
        onlineResults = await searchItunes(query);
      }

      renderOnlineResults();
      if (onlineResults.length === 0) {
        onlineSearchEmpty.hidden = false;
        setInlineFeedback(onlineSearchFeedback, 'error', 'لم نجد نتائج لهذا البحث. جرّب كتابة الاسم بالإنجليزية أو العربية.');
      }
    } catch {
      onlineResults = [];
      onlineSearchEmpty.hidden = false;
      setInlineFeedback(
        onlineSearchFeedback,
        'error',
        'تعذر الاتصال بمصدر البحث الآن. تأكد من اتصالك بالإنترنت أو جرّب مصدراً آخر.'
      );
    } finally {
      onlineSearchLoading.hidden = true;
      onlineSearchBtn.disabled = false;
    }
  }

  function createOnlineResultRow(item) {
    const li = document.createElement('li');
    const isCurrent = currentStreamItem && currentStreamItem.onlineId === item.onlineId;
    const isPlaying = isCurrent && !audio.paused;
    const saved = isSavedOnlineId(item.onlineId);
    const isBusy = downloadingIds.has(item.onlineId);

    li.className = `track-row online-row-wrap${isCurrent ? ' is-current' : ''}${isPlaying ? ' is-playing' : ''}`;

    const topRow = document.createElement('div');
    topRow.className = 'online-row-top';

    const mainBtn = document.createElement('button');
    mainBtn.type = 'button';
    mainBtn.className = 'track-main';
    mainBtn.setAttribute('aria-label', `استماع إلى ${item.title}`);
    mainBtn.addEventListener('click', () => {
      if (isCurrent) togglePlayPause();
      else playOnlineItem(item);
    });

    const coverWrap = document.createElement('div');
    coverWrap.className = 'track-cover-wrap';
    const img = document.createElement('img');
    img.className = 'track-cover';
    img.src = item.coverUrl || DEFAULT_COVER;
    img.alt = '';
    img.loading = 'lazy';
    img.onerror = () => { img.src = DEFAULT_COVER; };
    coverWrap.appendChild(img);

    if (isCurrent) {
      const bars = document.createElement('div');
      bars.className = 'playing-bars';
      bars.innerHTML = '<span></span><span></span><span></span>';
      coverWrap.appendChild(bars);
    }

    const info = document.createElement('div');
    info.className = 'track-info';
    const titleEl = document.createElement('span');
    titleEl.className = 'track-title';
    titleEl.textContent = item.title;

    const metaEl = document.createElement('span');
    metaEl.className = 'track-meta';
    const artistSpan = document.createElement('span');
    artistSpan.textContent = item.artist;
    metaEl.appendChild(artistSpan);

    if (item.duration > 0) {
      const dot = document.createElement('span');
      dot.className = 'track-meta-dot';
      dot.textContent = '•';
      const dur = document.createElement('span');
      dur.className = 'tabular';
      dur.textContent = formatTime(item.duration);
      metaEl.append(dot, dur);
    }

    const badge = document.createElement('span');
    if (saved) {
      badge.className = 'result-badge saved';
      badge.textContent = 'محفوظة';
    } else if (item.source === 'itunes') {
      badge.className = 'result-badge preview';
      badge.textContent = 'رسمية • معاينة 30ث';
    } else if (item.downloadable) {
      badge.className = 'result-badge';
      badge.textContent = item.source === 'archive' ? 'كاملة • MP3' : 'كاملة • تحميل متاح';
    } else {
      badge.className = 'result-badge preview';
      badge.textContent = 'كاملة • استماع فقط';
    }

    info.append(titleEl, metaEl, badge);
    mainBtn.append(coverWrap, info);

    const actions = document.createElement('div');
    actions.className = 'track-actions';

    if (item.downloadable) {
      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className = `dl-pill-btn${saved ? ' is-saved' : ''}`;
      dlBtn.disabled = isBusy;
      dlBtn.textContent = saved ? 'في المكتبة' : (isBusy ? 'جارٍ الحفظ...' : 'تحميل');
      dlBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (saved) {
          const existing = tracks.find((t) => t.onlineId === item.onlineId);
          if (existing) {
            switchTab('library');
            playTrack(existing.id);
          }
        } else {
          downloadOnlineItem(item, dlBtn);
        }
      });
      actions.appendChild(dlBtn);
    }

    topRow.append(mainBtn, actions);
    li.appendChild(topRow);

    // For official copyrighted songs, provide one-tap links to open the full song in official apps
    if (item.source === 'itunes') {
      const linksRow = document.createElement('div');
      linksRow.className = 'official-links';
      const searchStr = encodeURIComponent(`${item.artist} ${item.title}`);

      const linkSpecs = [];
      if (item.officialUrl) linkSpecs.push(['Apple Music', item.officialUrl]);
      linkSpecs.push(['Spotify', `https://open.spotify.com/search/${searchStr}`]);
      linkSpecs.push(['YouTube Music', `https://music.youtube.com/search?q=${searchStr}`]);

      linkSpecs.forEach(([label, href]) => {
        const a = document.createElement('a');
        a.className = 'official-link';
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = `${label} ↗`;
        linksRow.appendChild(a);
      });
      li.appendChild(linksRow);
    }

    return li;
  }

  function appendGroupHeading(text) {
    const h = document.createElement('li');
    h.className = 'search-group-heading';
    h.textContent = text;
    onlineResultsList.appendChild(h);
  }

  function renderOnlineResults() {
    onlineResultsList.innerHTML = '';

    if (activeSource === 'all') {
      const downloadable = onlineResults.filter((r) => r.downloadable);
      const streamingOnly = onlineResults.filter((r) => !r.downloadable);

      if (streamingOnly.length > 0) {
        appendGroupHeading(`الأغاني الرسمية والبث (${streamingOnly.length})`);
        // Put iTunes official songs first in this group so artist hits like Samara appear right at top
        const ordered = [
          ...streamingOnly.filter((r) => r.source === 'itunes'),
          ...streamingOnly.filter((r) => r.source !== 'itunes'),
        ];
        ordered.forEach((item) => onlineResultsList.appendChild(createOnlineResultRow(item)));
      }
      if (downloadable.length > 0) {
        appendGroupHeading(`مقاطع كاملة قابلة للتحميل بدون إنترنت (${downloadable.length})`);
        downloadable.forEach((item) => onlineResultsList.appendChild(createOnlineResultRow(item)));
      }
      return;
    }

    onlineResults.forEach((item) => onlineResultsList.appendChild(createOnlineResultRow(item)));
  }

  async function playOnlineItem(item) {
    let url = item.streamUrl;
    if (item.source === 'archive' && !url) {
      showToast('جارٍ تجهيز المقطع للتشغيل...');
      try {
        const meta = await resolveArchiveAudio(item);
        url = meta.url;
        item.streamUrl = meta.url;
        item.downloadUrl = meta.url;
        if (!item.duration && meta.length) item.duration = meta.length;
      } catch {
        showToast('هذا العنصر لا يحتوي على ملف MP3 قابل للتشغيل');
        return;
      }
    }

    if (currentObjectUrl) {
      URL.revokeObjectURL(currentObjectUrl);
      currentObjectUrl = null;
    }
    currentTrackId = null;
    currentStreamItem = item;
    audio.src = url;
    audio.playbackRate = SPEEDS[speedIndex];

    miniCover.src = item.coverUrl || DEFAULT_COVER;
    miniTitle.textContent = item.title;
    miniArtist.textContent = item.artist;
    sheetCover.src = item.coverUrl || DEFAULT_COVER;
    sheetTitle.textContent = item.title;
    sheetArtist.textContent = item.artist;
    sheetModeLabel.textContent = item.source === 'itunes' ? 'معاينة عبر الإنترنت (30ث)' : 'بث مباشر عبر الإنترنت';
    sheetFavBtn.hidden = true;
    sheetExportBtn.hidden = true;
    miniPlayer.hidden = false;

    updateMediaSession(item);
    try {
      await audio.play();
    } catch {
      showToast('اضغط على زر التشغيل لبدء الاستماع');
    }
    updatePlayButtonsUI();
  }

  async function downloadOnlineItem(item, btnEl) {
    if (downloadingIds.has(item.onlineId)) return;
    downloadingIds.add(item.onlineId);
    btnEl.disabled = true;
    btnEl.textContent = 'جارٍ التجهيز...';

    try {
      let url = item.downloadUrl;
      if (item.source === 'archive') {
        const meta = await resolveArchiveAudio(item);
        url = meta.url;
        if (!item.duration && meta.length) item.duration = meta.length;
      }

      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP_${response.status}`);
      const contentType = (response.headers.get('content-type') || 'audio/mpeg').toLowerCase();
      const total = Number(response.headers.get('content-length')) || 0;

      let blob;
      if (response.body && response.body.getReader) {
        const reader = response.body.getReader();
        const chunks = [];
        let loaded = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          loaded += value.byteLength;
          if (total > 0) {
            btnEl.textContent = `${Math.min(100, Math.round((loaded / total) * 100))}%`;
          } else {
            btnEl.textContent = formatBytes(loaded);
          }
        }
        blob = new Blob(chunks, { type: contentType.includes('audio') ? contentType : 'audio/mpeg' });
      } else {
        blob = await response.blob();
      }

      const dur = item.duration || await probeDuration(blob);
      const record = {
        id: `online-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        onlineId: item.onlineId,
        title: item.title,
        artist: item.artist,
        duration: dur,
        size: blob.size,
        mimeType: blob.type || 'audio/mpeg',
        blob,
        coverUrl: item.coverUrl || DEFAULT_COVER,
        isFavorite: false,
        sourceType: item.source,
        createdAt: Date.now(),
      };

      await dbPut(record);
      await loadTracks();
      showToast(`تم تحميل «${item.title}» إلى مكتبتك`);
    } catch {
      showToast('تعذر تحميل هذا المقطع بسبب قيود الخادم');
    } finally {
      downloadingIds.delete(item.onlineId);
      renderOnlineResults();
    }
  }

  // ---------- CRUD Operations ----------
  async function loadTracks() {
    const all = await dbGetAll();
    tracks = all.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    renderLists();
  }

  async function toggleFavorite(id) {
    const track = getTrackById(id);
    if (!track) return;
    track.isFavorite = !track.isFavorite;
    await dbPut(track);
    renderLists();
    updateFavButtonState();
    showToast(track.isFavorite ? 'تمت الإضافة إلى المفضلة' : 'تمت الإزالة من المفضلة');
  }

  async function deleteTrack(id) {
    const track = getTrackById(id);
    if (!track) return;
    await dbDelete(id);
    if (currentTrackId === id) {
      audio.pause();
      if (currentObjectUrl) {
        URL.revokeObjectURL(currentObjectUrl);
        currentObjectUrl = null;
      }
      currentTrackId = null;
      miniPlayer.hidden = true;
      closePlayerSheet();
    }
    await loadTracks();
    showToast(`تم حذف «${track.title}»`);
  }

  function exportTrack(track) {
    if (!track || !track.blob) return;
    const extMap = {
      'audio/mpeg': 'mp3',
      'audio/mp4': 'm4a',
      'audio/x-m4a': 'm4a',
      'audio/wav': 'wav',
      'audio/x-wav': 'wav',
      'audio/ogg': 'ogg',
      'audio/flac': 'flac',
      'audio/aac': 'aac',
    };
    const ext = extMap[track.mimeType] || 'mp3';
    const url = URL.createObjectURL(track.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${track.title.replace(/[\\/:*?"<>|]/g, '')}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast('بدأ حفظ الملف على جهازك');
  }

  // ---------- Audio Playback ----------
  function updatePlayButtonsUI() {
    const playing = !audio.paused && (!!currentTrackId || !!currentStreamItem);
    [miniPlayBtn, mainPlayBtn].forEach((btn) => {
      btn.querySelector('.icon-play').hidden = playing;
      btn.querySelector('.icon-pause').hidden = !playing;
    });
    playerSheet.classList.toggle('is-playing', playing);
    renderLists();
    if (playing) startVisualizer();
    else stopVisualizer(true);
  }

  function updateFavButtonState() {
    const track = getTrackById(currentTrackId);
    const active = !!track && track.isFavorite;
    sheetFavBtn.classList.toggle('fav-active', active);
  }

  function updateMediaSession(track) {
    if (!('mediaSession' in navigator) || !track) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist || 'غير معروف',
        album: 'نغم',
        artwork: [
          { src: track.coverUrl || DEFAULT_COVER, sizes: '512x512', type: 'image/jpeg' },
        ],
      });
    } catch {
      // Ignore on unsupported browsers
    }
  }

  function bindMediaSessionHandlers() {
    if (!('mediaSession' in navigator)) return;
    const handlers = [
      ['play', () => audio.play().catch(() => {})],
      ['pause', () => audio.pause()],
      ['previoustrack', playPrevious],
      ['nexttrack', playNext],
      ['seekto', (details) => {
        if (details && Number.isFinite(details.seekTime)) {
          audio.currentTime = details.seekTime;
        }
      }],
    ];
    handlers.forEach(([action, fn]) => {
      try {
        navigator.mediaSession.setActionHandler(action, fn);
      } catch {
        // Unsupported action
      }
    });
  }

  async function playTrack(id) {
    const track = getTrackById(id);
    if (!track || !track.blob) return;

    if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl);
    currentStreamItem = null;
    currentTrackId = track.id;
    currentObjectUrl = URL.createObjectURL(track.blob);
    audio.src = currentObjectUrl;
    audio.playbackRate = SPEEDS[speedIndex];

    miniCover.src = track.coverUrl || DEFAULT_COVER;
    miniTitle.textContent = track.title;
    miniArtist.textContent = track.artist || 'غير معروف';
    sheetCover.src = track.coverUrl || DEFAULT_COVER;
    sheetTitle.textContent = track.title;
    sheetArtist.textContent = track.artist || 'غير معروف';
    sheetModeLabel.textContent = 'قيد التشغيل الآن (محلي)';
    sheetFavBtn.hidden = false;
    sheetExportBtn.hidden = false;
    miniPlayer.hidden = false;

    updateFavButtonState();
    updateMediaSession(track);

    try {
      await audio.play();
    } catch {
      showToast('اضغط على زر التشغيل لبدء الصوت');
    }
    updatePlayButtonsUI();
  }

  function togglePlayPause() {
    if (!currentTrackId && !currentStreamItem) {
      if (tracks.length > 0) playTrack(tracks[0].id);
      return;
    }
    if (audio.paused) {
      audio.play().catch(() => showToast('تعذر تشغيل المقطع'));
    } else {
      audio.pause();
    }
  }

  function playNext() {
    if (currentStreamItem && onlineResults.length > 1) {
      const idx = onlineResults.findIndex((r) => r.onlineId === currentStreamItem.onlineId);
      playOnlineItem(onlineResults[(idx + 1) % onlineResults.length]);
      return;
    }
    const list = getCurrentPlaylist();
    if (list.length === 0) return;
    if (shuffleEnabled && list.length > 1) {
      const others = list.filter((t) => t.id !== currentTrackId);
      const next = others[Math.floor(Math.random() * others.length)];
      playTrack(next.id);
      return;
    }
    const idx = list.findIndex((t) => t.id === currentTrackId);
    playTrack(list[(idx + 1) % list.length].id);
  }

  function playPrevious() {
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    if (currentStreamItem && onlineResults.length > 1) {
      const idx = onlineResults.findIndex((r) => r.onlineId === currentStreamItem.onlineId);
      playOnlineItem(onlineResults[idx <= 0 ? onlineResults.length - 1 : idx - 1]);
      return;
    }
    const list = getCurrentPlaylist();
    if (list.length === 0) return;
    const idx = list.findIndex((t) => t.id === currentTrackId);
    playTrack(list[idx <= 0 ? list.length - 1 : idx - 1].id);
  }

  audio.addEventListener('play', updatePlayButtonsUI);
  audio.addEventListener('pause', updatePlayButtonsUI);
  audio.addEventListener('ended', () => {
    if (repeatMode === 'one') {
      audio.currentTime = 0;
      audio.play().catch(() => {});
      return;
    }
    if (currentStreamItem) {
      updatePlayButtonsUI();
      return;
    }
    const list = getCurrentPlaylist();
    const idx = list.findIndex((t) => t.id === currentTrackId);
    if (repeatMode === 'all' || shuffleEnabled || idx < list.length - 1) {
      playNext();
    } else {
      updatePlayButtonsUI();
    }
  });

  audio.addEventListener('timeupdate', () => {
    const dur = audio.duration || 0;
    const cur = audio.currentTime || 0;
    if (!isSeeking && dur > 0) {
      const ratio = cur / dur;
      seekSlider.value = String(Math.round(ratio * 1000));
      miniProgressFill.style.width = `${(ratio * 100).toFixed(2)}%`;
    }
    currentTimeEl.textContent = formatTime(cur);
    remainingTimeEl.textContent = `-${formatTime(Math.max(0, dur - cur))}`;
  });

  audio.addEventListener('loadedmetadata', async () => {
    const track = getTrackById(currentTrackId);
    if (track && (!track.duration || Math.abs(track.duration - audio.duration) > 1) && Number.isFinite(audio.duration)) {
      track.duration = audio.duration;
      await dbPut(track);
      renderLists();
    }
  });

  audio.addEventListener('error', () => {
    showToast('تعذر تشغيل هذا المقطع الصوتي');
  });

  seekSlider.addEventListener('input', () => {
    isSeeking = true;
    const dur = audio.duration || 0;
    const previewTime = (Number(seekSlider.value) / 1000) * dur;
    currentTimeEl.textContent = formatTime(previewTime);
    remainingTimeEl.textContent = `-${formatTime(Math.max(0, dur - previewTime))}`;
  });
  seekSlider.addEventListener('change', () => {
    const dur = audio.duration || 0;
    audio.currentTime = (Number(seekSlider.value) / 1000) * dur;
    isSeeking = false;
  });

  volumeSlider.addEventListener('input', () => {
    audio.volume = Number(volumeSlider.value);
  });

  miniPlayBtn.addEventListener('click', togglePlayPause);
  mainPlayBtn.addEventListener('click', togglePlayPause);
  miniNextBtn.addEventListener('click', playNext);
  nextBtn.addEventListener('click', playNext);
  prevBtn.addEventListener('click', playPrevious);
  quickPlayAllBtn.addEventListener('click', () => {
    if (tracks.length > 0) playTrack(tracks[0].id);
    else switchTab('search');
  });

  shuffleBtn.addEventListener('click', () => {
    shuffleEnabled = !shuffleEnabled;
    shuffleBtn.classList.toggle('is-active', shuffleEnabled);
    shuffleBtn.setAttribute('aria-pressed', String(shuffleEnabled));
    showToast(shuffleEnabled ? 'تم تفعيل التشغيل العشوائي' : 'تم إيقاف التشغيل العشوائي');
  });

  repeatBtn.addEventListener('click', () => {
    const order = ['off', 'all', 'one'];
    repeatMode = order[(order.indexOf(repeatMode) + 1) % order.length];
    repeatBtn.dataset.mode = repeatMode;
    repeatBtn.classList.toggle('is-active', repeatMode !== 'off');
    repeatOneBadge.hidden = repeatMode !== 'one';
    const labels = {
      off: 'تم إيقاف التكرار',
      all: 'تكرار القائمة بالكامل',
      one: 'تكرار المقطع الحالي',
    };
    showToast(labels[repeatMode]);
  });

  speedBtn.addEventListener('click', () => {
    speedIndex = (speedIndex + 1) % SPEEDS.length;
    const rate = SPEEDS[speedIndex];
    audio.playbackRate = rate;
    speedLabel.textContent = `${rate.toFixed(rate % 1 === 0 ? 1 : 2).replace(/0$/, '')}×`;
    showToast(`سرعة التشغيل: ${speedLabel.textContent}`);
  });

  sleepBtn.addEventListener('click', () => {
    sleepIndex = (sleepIndex + 1) % SLEEP_MINUTES.length;
    const mins = SLEEP_MINUTES[sleepIndex];
    clearInterval(sleepTimerInterval);
    sleepTimerInterval = null;

    if (mins === 0) {
      sleepEndTime = null;
      sleepLabel.textContent = 'إيقاف';
      sleepBadge.hidden = true;
      showToast('تم إلغاء مؤقت النوم');
      return;
    }

    sleepEndTime = Date.now() + mins * 60 * 1000;
    sleepLabel.textContent = `${mins} د`;
    sleepBadge.hidden = false;
    updateSleepBadge();
    sleepTimerInterval = setInterval(updateSleepBadge, 1000);
    showToast(`سيتوقف التشغيل بعد ${mins} دقيقة`);
  });

  function updateSleepBadge() {
    if (!sleepEndTime) return;
    const diff = sleepEndTime - Date.now();
    if (diff <= 0) {
      audio.pause();
      clearInterval(sleepTimerInterval);
      sleepTimerInterval = null;
      sleepEndTime = null;
      sleepIndex = 0;
      sleepLabel.textContent = 'إيقاف';
      sleepBadge.hidden = true;
      showToast('انتهى مؤقت النوم وتوقف التشغيل');
      return;
    }
    sleepBadge.textContent = `مؤقت النوم: ${formatTime(Math.ceil(diff / 1000))}`;
  }

  sheetFavBtn.addEventListener('click', () => {
    if (currentTrackId) toggleFavorite(currentTrackId);
  });
  sheetExportBtn.addEventListener('click', () => {
    const track = getTrackById(currentTrackId);
    if (track) exportTrack(track);
  });

  function openPlayerSheet() {
    if (!currentTrackId && !currentStreamItem) return;
    playerSheet.classList.add('open');
    playerSheet.setAttribute('aria-hidden', 'false');
    if (!audio.paused) startVisualizer();
    else drawRestingWave();
  }
  function closePlayerSheet() {
    playerSheet.classList.remove('open');
    playerSheet.setAttribute('aria-hidden', 'true');
  }
  openPlayerBtn.addEventListener('click', openPlayerSheet);
  closePlayerBtn.addEventListener('click', closePlayerSheet);
  sheetBackdrop.addEventListener('click', closePlayerSheet);

  // ---------- Smooth Animated Visualizer ----------
  function getAccentColor() {
    return getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#f0455a';
  }

  function drawRestingWave() {
    const w = visualizerCanvas.width;
    const h = visualizerCanvas.height;
    vCtx.clearRect(0, 0, w, h);
    const bars = 28;
    const gap = 4;
    const barW = (w - gap * (bars - 1)) / bars;
    vCtx.fillStyle = getAccentColor();
    vCtx.globalAlpha = 0.25;
    for (let i = 0; i < bars; i++) {
      const barH = 4 + Math.sin(i * 0.45) * 2 + 2;
      vCtx.beginPath();
      vCtx.roundRect(i * (barW + gap), (h - barH) / 2, barW, barH, 3);
      vCtx.fill();
    }
    vCtx.globalAlpha = 1;
  }

  function renderVisualizerFrame() {
    const w = visualizerCanvas.width;
    const h = visualizerCanvas.height;
    vCtx.clearRect(0, 0, w, h);
    const bars = 28;
    const gap = 4;
    const barW = (w - gap * (bars - 1)) / bars;
    const accent = getAccentColor();
    visualizerPhase += 0.085;

    for (let i = 0; i < bars; i++) {
      const norm = 0.22 + 0.62 * Math.abs(Math.sin(visualizerPhase + i * 0.34)) * Math.sin((i / bars) * Math.PI);
      const barH = Math.max(4, Math.min(h - 4, norm * (h - 2)));
      vCtx.fillStyle = accent;
      vCtx.globalAlpha = 0.45 + norm * 0.55;
      vCtx.beginPath();
      vCtx.roundRect(i * (barW + gap), (h - barH) / 2, barW, barH, 3);
      vCtx.fill();
    }
    vCtx.globalAlpha = 1;
    visualizerRaf = requestAnimationFrame(renderVisualizerFrame);
  }

  function startVisualizer() {
    if (visualizerRaf) cancelAnimationFrame(visualizerRaf);
    renderVisualizerFrame();
  }

  function stopVisualizer(drawRest) {
    if (visualizerRaf) {
      cancelAnimationFrame(visualizerRaf);
      visualizerRaf = null;
    }
    if (drawRest) drawRestingWave();
  }

  searchInput.addEventListener('input', renderLists);

  // ---------- Download From Direct URL ----------
  downloadForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const urlStr = audioUrlInput.value.trim();
    downloadFeedback.hidden = true;

    let parsed;
    try {
      parsed = new URL(urlStr);
      if (!/^https?:$/i.test(parsed.protocol)) throw new Error('protocol');
    } catch {
      setInlineFeedback(downloadFeedback, 'error', 'يرجى إدخال رابط صحيح يبدأ بـ http:// أو https://');
      return;
    }

    downloadSubmitBtn.disabled = true;
    downloadProgressWrap.hidden = false;
    downloadProgressFill.style.width = '6%';
    downloadStatusText.textContent = 'جارٍ الاتصال بالخادم...';
    downloadPercentText.textContent = '0%';

    try {
      const response = await fetch(parsed.href);
      if (!response.ok) throw new Error(`HTTP_${response.status}`);

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) throw new Error('NOT_AUDIO');

      const contentLength = Number(response.headers.get('content-length')) || 0;
      let blob;

      if (response.body && response.body.getReader) {
        const reader = response.body.getReader();
        const chunks = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.byteLength;
          if (contentLength > 0) {
            const pct = Math.min(100, Math.round((received / contentLength) * 100));
            downloadProgressFill.style.width = `${pct}%`;
            downloadPercentText.textContent = `${pct}%`;
            downloadStatusText.textContent = `جارٍ التحميل (${formatBytes(received)} / ${formatBytes(contentLength)})`;
          } else {
            downloadProgressFill.style.width = '65%';
            downloadPercentText.textContent = formatBytes(received);
            downloadStatusText.textContent = 'جارٍ تحميل الملف الصوتي...';
          }
        }
        blob = new Blob(chunks, { type: contentType || 'audio/mpeg' });
      } else {
        blob = await response.blob();
      }

      downloadProgressFill.style.width = '100%';
      downloadPercentText.textContent = '100%';
      downloadStatusText.textContent = 'جارٍ الحفظ في مكتبتك...';

      const duration = await probeDuration(blob);
      const title = audioTitleInput.value.trim() || extractTitleFromUrl(urlStr);
      const artist = audioArtistInput.value.trim() || 'رابط مباشر';

      const record = {
        id: `url-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title,
        artist,
        duration,
        size: blob.size,
        mimeType: blob.type || 'audio/mpeg',
        blob,
        coverUrl: DEFAULT_COVER,
        isFavorite: false,
        sourceType: 'url',
        createdAt: Date.now(),
      };

      await dbPut(record);
      await loadTracks();
      audioUrlInput.value = '';
      audioTitleInput.value = '';
      audioArtistInput.value = '';
      setInlineFeedback(
        downloadFeedback,
        'success',
        `تم حفظ «${title}» (${formatBytes(blob.size)}) بنجاح! يمكنك الآن الاستماع إليها بدون إنترنت من المكتبة.`
      );
      showToast('تم تحميل الأغنية وحفظها');
    } catch (err) {
      if (err && err.message === 'NOT_AUDIO') {
        setInlineFeedback(
          downloadFeedback,
          'error',
          'هذا الرابط يفتح صفحة ويب وليس ملفاً صوتياً مباشراً. استخدم رابطاً ينتهي بـ MP3 أو M4A أو WAV.'
        );
      } else if (err && String(err.message).startsWith('HTTP_')) {
        setInlineFeedback(
          downloadFeedback,
          'error',
          'تعذر تحميل الملف من الرابط (قد يكون غير متاح أو محذوفاً).'
        );
      } else {
        setInlineFeedback(
          downloadFeedback,
          'error',
          'منع الخادم التحميل المباشر بسبب قيود CORS. افتح الرابط في Safari واحفظ الملف في تطبيق «الملفات»، ثم استورده من الزر أدناه.'
        );
      }
    } finally {
      downloadSubmitBtn.disabled = false;
      setTimeout(() => {
        downloadProgressWrap.hidden = true;
      }, 900);
    }
  });

  // ---------- Import Local Files ----------
  fileImportBtn.addEventListener('click', () => fileImportInput.click());

  fileImportInput.addEventListener('change', async () => {
    const files = Array.from(fileImportInput.files || []);
    if (files.length === 0) return;

    importFeedback.hidden = true;
    let added = 0;

    for (const file of files) {
      const duration = await probeDuration(file);
      const record = {
        id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: extractTitleFromFilename(file.name),
        artist: 'ملف محلي',
        duration,
        size: file.size,
        mimeType: file.type || 'audio/mpeg',
        blob: file,
        coverUrl: DEFAULT_COVER,
        isFavorite: false,
        sourceType: 'file',
        createdAt: Date.now() + added,
      };
      await dbPut(record);
      added++;
    }

    fileImportInput.value = '';
    await loadTracks();
    setInlineFeedback(
      importFeedback,
      'success',
      `تم استيراد ${added} ${added === 1 ? 'ملف صوتي' : 'ملفات صوتية'} وحفظها للاستماع بدون إنترنت.`
    );
    showToast(`تمت إضافة ${added} ${added === 1 ? 'أغنية' : 'أغانٍ'}`);
  });

  // ---------- Service Worker ----------
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // ---------- Boot ----------
  async function init() {
    initTheme();
    bindMediaSessionHandlers();
    drawRestingWave();
    try {
      db = await openDB();
      await seedDemoTracksIfNeeded();
      await loadTracks();
    } catch {
      showToast('تعذر فتح التخزين المحلي في هذا المتصفح');
    }
  }

  init();
})();
