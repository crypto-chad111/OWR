(function (root) {
  const OWR = root.OWR || (root.OWR = {});

  function advance(state, dt) {
    const doneNow = state.index >= state.words.length;
    if (!(dt > 0) || doneNow) return { changed: false, done: doneNow };
    if (dt > 0.1) dt = 0.1;
    let budget = dt + (state.leftover || 0);
    const unit = 60 / state.wpm;
    let changed = false;
    while (budget > 0 && state.index < state.words.length) {
      const need = OWR.wordScale(state.words[state.index], state) * unit;
      if (budget + 1e-9 >= need) {
        budget -= need;
        state.index += 1;
        changed = true;
      } else {
        break;
      }
    }
    if (state.index >= state.words.length) {
      state.index = state.words.length;
      state.leftover = 0;
      return { changed: changed, done: true };
    }
    state.leftover = budget;
    return { changed: changed, done: false };
  }

  function skipBySeconds(state, seconds) {
    if (!state.words.length || !seconds) return;
    const unit = 60 / state.wpm;
    let budget = Math.abs(seconds);
    if (seconds < 0) {
      let i = state.index;
      while (budget > 0 && i > 0) {
        i -= 1;
        budget -= OWR.wordScale(state.words[i], state) * unit;
      }
      state.index = i;
    } else {
      let i = state.index;
      while (budget > 0 && i < state.words.length) {
        budget -= OWR.wordScale(state.words[i], state) * unit;
        i += 1;
      }
      state.index = Math.min(i, state.words.length);
    }
    state.leftover = 0;
  }

  function remainingSeconds(state) {
    const from = Math.min(state.index, state.words.length);
    let weight = 0;
    for (let i = from; i < state.words.length; i++) {
      weight += OWR.wordScale(state.words[i], state);
    }
    return (weight * 60) / state.wpm;
  }

  const api = {
    advance: advance,
    skipBySeconds: skipBySeconds,
    remainingSeconds: remainingSeconds,
  };
  Object.assign(OWR, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
