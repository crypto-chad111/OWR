(function () {
  const OWR = globalThis.OWR;
  const SKIP_SECONDS = 3;
  const STORAGE_KEY = "owrSettings";
  const DEFAULTS = {
    longExtra: 50,
    longLetters: 10,
    sentenceExtra: 70,
    commaExtra: 30,
    slowdown: true,
    wpm: 300,
  };

  const el = {
    app: document.getElementById("app"),
    header: document.getElementById("header"),
    dock: document.getElementById("dock"),
    word: document.getElementById("word"),
    stage: document.getElementById("stage"),
    playBtn: document.getElementById("playBtn"),
    playIcon: document.getElementById("playIcon"),
    backBtn: document.getElementById("backBtn"),
    fwdBtn: document.getElementById("fwdBtn"),
    slowBtn: document.getElementById("slowBtn"),
    speed: document.getElementById("speed"),
    wpmReadout: document.getElementById("wpmReadout"),
    progress: document.getElementById("progress"),
    timeLeft: document.getElementById("timeLeft"),
    fileBtn: document.getElementById("fileBtn"),
    fileInput: document.getElementById("fileInput"),
    editBtn: document.getElementById("editBtn"),
    sheet: document.getElementById("sheet"),
    backdrop: document.getElementById("backdrop"),
    editor: document.getElementById("editor"),
    closeSheet: document.getElementById("closeSheet"),
    useTextBtn: document.getElementById("useTextBtn"),
    sampleBtn: document.getElementById("sampleBtn"),
    toast: document.getElementById("toast"),
    endMsg: document.getElementById("endMsg"),
    settingsBtn: document.getElementById("settingsBtn"),
    settings: document.getElementById("settings"),
    settingsBackdrop: document.getElementById("settingsBackdrop"),
    closeSettings: document.getElementById("closeSettings"),
    resetSettings: document.getElementById("resetSettings"),
    longExtra: document.getElementById("longExtra"),
    longLetters: document.getElementById("longLetters"),
    sentenceExtra: document.getElementById("sentenceExtra"),
    commaExtra: document.getElementById("commaExtra"),
    longExtraVal: document.getElementById("longExtraVal"),
    longLettersVal: document.getElementById("longLettersVal"),
    sentenceExtraVal: document.getElementById("sentenceExtraVal"),
    commaExtraVal: document.getElementById("commaExtraVal"),
    drop: document.getElementById("drop"),
  };

  const ICONS = {
    play: '<path d="M8 6l10 6-10 6V6z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M7 6h3.2v12H7zM13.8 6H17v12h-3.2z" fill="currentColor" stroke="none"/>',
  };

  const state = {
    text: "",
    words: [],
    index: 0,
    playing: false,
    wpm: DEFAULTS.wpm,
    slowdown: DEFAULTS.slowdown,
    longExtra: DEFAULTS.longExtra,
    longLetters: DEFAULTS.longLetters,
    sentenceExtra: DEFAULTS.sentenceExtra,
    commaExtra: DEFAULTS.commaExtra,
    leftover: 0,
    raf: 0,
    lastTs: 0,
    seeking: false,
    toastTimer: 0,
    sheetTimer: 0,
    settingsTimer: 0,
  };

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return Object.assign({}, DEFAULTS);
      const data = JSON.parse(raw);
      return {
        longExtra: clamp(Number(data.longExtra), 0, 150),
        longLetters: clamp(Math.round(Number(data.longLetters)), 6, 14),
        sentenceExtra: clamp(Number(data.sentenceExtra), 0, 200),
        commaExtra: clamp(Number(data.commaExtra), 0, 150),
        slowdown: data.slowdown == null ? true : !!data.slowdown,
        wpm: clamp(Math.round(Number(data.wpm) || DEFAULTS.wpm), 200, 1000),
      };
    } catch (err) {
      return Object.assign({}, DEFAULTS);
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        longExtra: state.longExtra,
        longLetters: state.longLetters,
        sentenceExtra: state.sentenceExtra,
        commaExtra: state.commaExtra,
        slowdown: state.slowdown,
        wpm: state.wpm,
      }));
    } catch (err) { /* private mode and full storage can reject writes */ }
  }

  function formatPercent(n) {
    return (n > 0 ? "+" : "") + n + "%";
  }

  function formatTime(seconds) {
    if (!isFinite(seconds) || seconds < 0) seconds = 0;
    const s = Math.ceil(seconds);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ":" + String(r).padStart(2, "0");
  }

  function syncSettingsUI() {
    el.longExtra.value = state.longExtra;
    el.longLetters.value = state.longLetters;
    el.sentenceExtra.value = state.sentenceExtra;
    el.commaExtra.value = state.commaExtra;
    el.longExtraVal.textContent = formatPercent(state.longExtra);
    el.longLettersVal.textContent = state.longLetters + " letters";
    el.sentenceExtraVal.textContent = formatPercent(state.sentenceExtra);
    el.commaExtraVal.textContent = formatPercent(state.commaExtra);
    el.slowBtn.setAttribute("aria-pressed", state.slowdown ? "true" : "false");
  }

  function applySettings(data, persist) {
    state.longExtra = data.longExtra;
    state.longLetters = data.longLetters;
    state.sentenceExtra = data.sentenceExtra;
    state.commaExtra = data.commaExtra;
    if (data.slowdown != null) state.slowdown = data.slowdown;
    if (data.wpm != null) state.wpm = data.wpm;
    state.words = OWR.tokenize(state.text, state.longLetters);
    syncSettingsUI();
    updateChrome();
    if (persist !== false) saveSettings();
  }

  function fitWord() {
    const node = el.word;
    node.style.fontSize = "";
    node.style.transform = "";
    if (node.classList.contains("is-empty")) return;
    const max = Math.max(40, el.stage.clientWidth - 8);
    let size = parseFloat(getComputedStyle(node).fontSize);
    const floor = window.innerWidth < 420 ? 16 : 18;
    while (node.scrollWidth > max && size > floor) {
      size -= 1;
      node.style.fontSize = size + "px";
    }
    if (node.scrollWidth > max && node.scrollWidth > 0) {
      node.style.transform = "scale(" + (max / node.scrollWidth) + ")";
    }
  }

  function showWord() {
    const total = state.words.length;
    const ended = total > 0 && state.index >= total;
    el.endMsg.classList.toggle("show", ended && !state.playing);
    if (!total) {
      el.word.textContent = "Paste some text to begin";
      el.word.classList.add("is-empty");
      el.word.style.fontSize = "";
      el.word.style.transform = "";
      return;
    }
    el.word.classList.remove("is-empty");
    if (ended) el.word.textContent = state.words[total - 1].text;
    else el.word.textContent = state.words[state.index].text;
    fitWord();
  }

  function updateChrome() {
    const total = state.words.length;
    const idx = Math.min(state.index, total);
    el.progress.max = String(Math.max(total, 1));
    if (!state.seeking) el.progress.value = String(idx);
    const leftSec = OWR.remainingSeconds(state);
    el.timeLeft.textContent = total && idx >= total ? "Done" : formatTime(leftSec) + " left";
    el.wpmReadout.innerHTML = state.wpm + "<span>wpm</span>";
    el.speed.value = String(state.wpm);
    el.header.setAttribute("aria-hidden", state.playing ? "true" : "false");
    el.dock.setAttribute("aria-hidden", state.playing ? "true" : "false");
  }

  function setPlaying(on) {
    if (on && state.index >= state.words.length) {
      state.index = 0;
      state.leftover = 0;
    }
    if (on && !state.words.length) {
      toast("Paste some text first");
      return;
    }
    if (on) {
      closeSettings();
      closeSheet();
      el.toast.classList.remove("show");
      el.drop.classList.remove("show");
    }
    state.playing = on;
    el.app.classList.toggle("is-playing", on);
    el.playBtn.dataset.playing = on ? "true" : "false";
    el.playBtn.setAttribute("aria-label", on ? "Pause" : "Play");
    el.playBtn.setAttribute("title", on ? "Pause" : "Play");
    el.playIcon.innerHTML = on ? ICONS.pause : ICONS.play;
    if (on) {
      el.endMsg.classList.remove("show");
      state.lastTs = 0;
      showWord();
      state.raf = requestAnimationFrame(tick);
    } else if (state.raf) {
      cancelAnimationFrame(state.raf);
      state.raf = 0;
    }
    showWord();
    updateChrome();
  }

  function tick(ts) {
    if (!state.playing) return;
    if (!state.lastTs) state.lastTs = ts;
    let dt = (ts - state.lastTs) / 1000;
    state.lastTs = ts;
    const step = OWR.advance(state, dt);
    if (step.done) {
      showWord();
      setPlaying(false);
      return;
    }
    if (step.changed) showWord();
    updateChrome();
    state.raf = requestAnimationFrame(tick);
  }

  function skip(seconds) {
    if (!state.words.length) return;
    OWR.skipBySeconds(state, seconds);
    showWord();
    updateChrome();
  }

  const imports = OWR.createImportGate();

  function setText(text) {
    imports.invalidate();
    state.text = text;
    state.words = OWR.tokenize(text, state.longLetters);
    state.index = 0;
    state.leftover = 0;
    setPlaying(false);
    showWord();
    updateChrome();
  }

  function toast(msg) {
    if (state.playing) return;
    el.toast.textContent = msg;
    el.toast.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () {
      el.toast.classList.remove("show");
    }, 3200);
  }

  function openSheet() {
    if (state.playing) setPlaying(false);
    closeSettings();
    el.editor.value = state.text;
    el.editor.scrollTop = 0;
    clearTimeout(state.sheetTimer);
    el.sheet.hidden = false;
    el.backdrop.hidden = false;
    requestAnimationFrame(function () {
      el.sheet.classList.add("open");
      el.backdrop.classList.add("open");
    });
    setTimeout(function () { el.editor.focus(); }, 220);
  }

  function closeSheet() {
    if (!el.sheet.classList.contains("open") && el.sheet.hidden) return;
    el.sheet.classList.remove("open");
    el.backdrop.classList.remove("open");
    clearTimeout(state.sheetTimer);
    state.sheetTimer = setTimeout(function () {
      if (!el.sheet.classList.contains("open")) {
        el.sheet.hidden = true;
        el.backdrop.hidden = true;
      }
    }, 280);
  }

  function isSheetOpen() {
    return el.sheet.classList.contains("open");
  }

  function isSettingsOpen() {
    return el.settings.classList.contains("open");
  }

  function openSettings() {
    if (state.playing) setPlaying(false);
    if (isSheetOpen()) closeSheet();
    clearTimeout(state.settingsTimer);
    el.settings.hidden = false;
    el.settingsBackdrop.hidden = false;
    el.settingsBtn.setAttribute("aria-expanded", "true");
    el.settingsBtn.setAttribute("aria-pressed", "true");
    requestAnimationFrame(function () {
      el.settings.classList.add("open");
      el.settingsBackdrop.classList.add("open");
    });
  }

  function closeSettings() {
    if (!isSettingsOpen() && el.settings.hidden) return;
    el.settings.classList.remove("open");
    el.settingsBackdrop.classList.remove("open");
    el.settingsBtn.setAttribute("aria-expanded", "false");
    el.settingsBtn.setAttribute("aria-pressed", "false");
    clearTimeout(state.settingsTimer);
    state.settingsTimer = setTimeout(function () {
      if (!isSettingsOpen()) {
        el.settings.hidden = true;
        el.settingsBackdrop.hidden = true;
      }
    }, 280);
  }

  function currentLibs() {
    return {
      pdfjsLib: globalThis.pdfjsLib,
      mammoth: globalThis.mammoth,
      JSZip: globalThis.JSZip,
    };
  }

  function loadScript(src) {
    return OWR.loadScript(document, src);
  }

  async function ensurePdf() {
    const setup = OWR.pdfWorkerSetup(document.baseURI);
    const pdfjs = globalThis.pdfjsLib;
    const options = pdfjs && pdfjs.GlobalWorkerOptions;
    if (pdfjs && (globalThis.pdfjsWorker || (options && options.workerSrc))) return;
    for (let i = 0; i < setup.scripts.length; i++) await loadScript(setup.scripts[i]);
    if (!globalThis.pdfjsLib) throw new Error("Could not start the PDF reader.");
    if (setup.workerSrc) globalThis.pdfjsLib.GlobalWorkerOptions.workerSrc = setup.workerSrc;
  }

  async function ensureMammoth() {
    if (globalThis.mammoth) return;
    await loadScript("vendor/mammoth.browser.min.js");
    if (!globalThis.mammoth) throw new Error("Could not start the Word reader.");
  }

  async function ensureZip() {
    if (globalThis.JSZip) return;
    await loadScript("vendor/jszip.min.js");
    if (!globalThis.JSZip) throw new Error("Could not open that archive.");
  }

  async function satisfy(code) {
    if (code === "NEED_PDF") { await ensurePdf(); return true; }
    if (code === "NEED_DOCX") { await ensureMammoth(); return true; }
    if (code === "NEED_ZIP") { await ensureZip(); return true; }
    return false;
  }

  async function loadFile(file) {
    if (!file) return;
    const token = imports.start();
    if (state.playing) setPlaying(false);
    closeSheet();
    closeSettings();
    const label = file.name || "document";
    toast("Reading " + label);
    await new Promise(function (resolve) { setTimeout(resolve, 40); });
    if (!imports.isCurrent(token)) return;
    let text = null;
    let last = null;
    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        if (!imports.isCurrent(token)) return;
        try {
          text = await OWR.readDocument(file, currentLibs());
          last = null;
          break;
        } catch (err) {
          last = err;
          const code = err && err.code;
          if (code && imports.isCurrent(token) && await satisfy(code)) continue;
          throw err;
        }
      }
      if (!imports.isCurrent(token)) return;
      if (text == null) throw last || new Error("Could not read that file.");
      if (!String(text).trim()) {
        toast("That file looks empty.");
        return;
      }
      toast("Loaded " + label);
      setText(text);
    } catch (err) {
      if (!imports.isCurrent(token)) return;
      toast(err && err.message ? err.message : "Could not read that file.");
    }
  }

  function isFileDrag(event) {
    const types = event.dataTransfer && event.dataTransfer.types;
    if (!types) return false;
    for (let i = 0; i < types.length; i++) {
      if (types[i] === "Files") return true;
    }
    return false;
  }

  function bindViewport() {
    const vv = window.visualViewport;
    if (!vv) return;
    const apply = function () {
      const offset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.documentElement.style.setProperty("--kb", offset + "px");
    };
    vv.addEventListener("resize", apply);
    vv.addEventListener("scroll", apply);
    apply();
  }

  el.playBtn.addEventListener("click", function (event) {
    event.stopPropagation();
    setPlaying(!state.playing);
  });
  el.backBtn.addEventListener("click", function () { skip(-SKIP_SECONDS); });
  el.fwdBtn.addEventListener("click", function () { skip(SKIP_SECONDS); });
  el.slowBtn.addEventListener("click", function () {
    state.slowdown = !state.slowdown;
    el.slowBtn.setAttribute("aria-pressed", state.slowdown ? "true" : "false");
    saveSettings();
    updateChrome();
    toast(state.slowdown ? "Slowdown is on" : "Slowdown is off");
  });
  el.speed.addEventListener("input", function () {
    state.wpm = Number(el.speed.value);
    updateChrome();
    saveSettings();
  });
  el.progress.addEventListener("pointerdown", function () { state.seeking = true; });
  window.addEventListener("pointerup", function () { state.seeking = false; });
  window.addEventListener("pointercancel", function () { state.seeking = false; });
  el.progress.addEventListener("input", function () {
    state.index = Number(el.progress.value);
    state.leftover = 0;
    showWord();
    updateChrome();
  });

  el.app.addEventListener("click", function (event) {
    if (!state.playing) return;
    if (event.target.closest && event.target.closest("button, input, textarea, a")) return;
    setPlaying(false);
  });

  el.fileBtn.addEventListener("click", function () { el.fileInput.click(); });
  el.fileInput.addEventListener("change", function () {
    const file = el.fileInput.files && el.fileInput.files[0];
    el.fileInput.value = "";
    if (file) loadFile(file);
  });

  el.settingsBtn.addEventListener("click", function () {
    if (isSettingsOpen()) closeSettings();
    else openSettings();
  });
  el.closeSettings.addEventListener("click", closeSettings);
  el.settingsBackdrop.addEventListener("click", closeSettings);
  el.resetSettings.addEventListener("click", function () {
    applySettings({
      longExtra: DEFAULTS.longExtra,
      longLetters: DEFAULTS.longLetters,
      sentenceExtra: DEFAULTS.sentenceExtra,
      commaExtra: DEFAULTS.commaExtra,
      slowdown: state.slowdown,
      wpm: state.wpm,
    });
  });

  function onSettingInput(key) {
    state[key] = Number(el[key].value);
    if (key === "longLetters") state.words = OWR.tokenize(state.text, state.longLetters);
    syncSettingsUI();
    updateChrome();
    saveSettings();
  }
  el.longExtra.addEventListener("input", function () { onSettingInput("longExtra"); });
  el.longLetters.addEventListener("input", function () { onSettingInput("longLetters"); });
  el.sentenceExtra.addEventListener("input", function () { onSettingInput("sentenceExtra"); });
  el.commaExtra.addEventListener("input", function () { onSettingInput("commaExtra"); });

  el.editBtn.addEventListener("click", openSheet);
  el.closeSheet.addEventListener("click", closeSheet);
  el.backdrop.addEventListener("click", closeSheet);
  el.useTextBtn.addEventListener("click", function () {
    const text = el.editor.value.trim();
    if (!text) {
      toast("Paste some text first");
      return;
    }
    setText(el.editor.value);
    closeSheet();
  });
  el.sampleBtn.addEventListener("click", function () {
    el.editor.value = OWR.SAMPLE;
  });

  document.addEventListener("keydown", function (event) {
    const tag = event.target && event.target.tagName;
    const type = event.target && event.target.type;
    const inField = tag === "TEXTAREA" || (tag === "INPUT" && type !== "range");
    if (event.key === "Escape" && isSheetOpen()) {
      closeSheet();
      event.preventDefault();
      return;
    }
    if (event.key === "Escape" && isSettingsOpen()) {
      closeSettings();
      event.preventDefault();
      return;
    }
    if (event.key === "Escape" && state.playing) {
      setPlaying(false);
      event.preventDefault();
      return;
    }
    if (inField || isSheetOpen()) return;
    if (tag === "INPUT" && type === "range" && event.key.indexOf("Arrow") === 0) return;
    if (event.code === "Space" || event.key === " ") {
      event.preventDefault();
      setPlaying(!state.playing);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      skip(-SKIP_SECONDS);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      skip(SKIP_SECONDS);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      state.wpm = Math.min(1000, state.wpm + 25);
      updateChrome();
      saveSettings();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      state.wpm = Math.max(200, state.wpm - 25);
      updateChrome();
      saveSettings();
    }
  });

  document.addEventListener("paste", function (event) {
    const target = event.target;
    if (target && (target.tagName === "TEXTAREA" || (target.tagName === "INPUT" && target.type !== "range"))) return;
    const clip = event.clipboardData;
    if (!clip) return;
    const file = clip.files && clip.files[0];
    if (file) {
      event.preventDefault();
      loadFile(file);
      return;
    }
    const text = clip.getData("text/plain");
    if (text && text.trim()) {
      event.preventDefault();
      setText(text);
      toast("Pasted text");
    }
  });

  let dragHide = 0;
  function showDrop() {
    if (state.playing) setPlaying(false);
    el.drop.classList.add("show");
    clearTimeout(dragHide);
    dragHide = setTimeout(function () { el.drop.classList.remove("show"); }, 180);
  }
  window.addEventListener("dragenter", function (event) {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    showDrop();
  });
  window.addEventListener("dragover", function (event) {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    showDrop();
  });
  window.addEventListener("drop", function (event) {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    clearTimeout(dragHide);
    el.drop.classList.remove("show");
    const files = event.dataTransfer && event.dataTransfer.files;
    if (files && files[0]) loadFile(files[0]);
  });

  window.addEventListener("resize", fitWord);
  bindViewport();

  const saved = loadSettings();
  state.longExtra = saved.longExtra;
  state.longLetters = saved.longLetters;
  state.sentenceExtra = saved.sentenceExtra;
  state.commaExtra = saved.commaExtra;
  state.slowdown = saved.slowdown;
  state.wpm = saved.wpm;
  syncSettingsUI();
  setText(OWR.SAMPLE);
})();
