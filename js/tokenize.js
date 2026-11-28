(function (root) {
  function flagWord(clean, longLetters) {
    const letters = Array.from(clean.replace(/[^\p{L}\p{N}]/gu, "")).length;
    const end = /(?:\.\.\.|[.!?…。！？])["'”’)\]]*$/u.test(clean);
    const comma = !end && /[,;:、]["'”’)\]]*$/u.test(clean);
    return {
      text: clean,
      letters: letters,
      long: letters >= longLetters,
      end: end,
      comma: comma,
    };
  }

  function tokenize(text, longLetters) {
    const threshold = Number.isFinite(longLetters) ? longLetters : 10;
    const raw = String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
    if (!raw) return [];
    const words = [];
    const parts = raw.split(/\s+/);
    for (const part of parts) {
      const clean = part.replace(/[\u00AD\u200B-\u200D\uFEFF]/g, "");
      if (!clean) continue;
      words.push(flagWord(clean, threshold));
    }
    return words;
  }

  function wordScale(word, state) {
    if (!state || state.slowdown === false) return 1;
    let scale = 1;
    const letters = word.letters || 0;
    const limit = Number(state.longLetters);
    if (letters >= (Number.isFinite(limit) ? limit : 10)) {
      scale += Number(state.longExtra || 0) / 100;
    }
    if (word.end) scale += Number(state.sentenceExtra || 0) / 100;
    else if (word.comma) scale += Number(state.commaExtra || 0) / 100;
    return scale;
  }

  const api = { tokenize: tokenize, wordScale: wordScale, flagWord: flagWord };
  root.OWR = Object.assign(root.OWR || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
