// My Words: daily handwritten vocabulary, merge, spaced repetition, driving playlist.
// Pure helpers — no DOM. Loaded by my-words-ui.js and by the node tests.
(function (root) {
  const STORE = 'epMyWords';
  const POS = /^(n|v|vt|vi|adj|adv|prep|conj|pron|phrase|phr)\.?$/i;

  function slug(word) {
    return String(word || '')
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'word';
  }

  function todayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function addDays(key, n) {
    const p = String(key).split('-').map(Number);
    const d = new Date(p[0], p[1] - 1, p[2] + n);
    return todayKey(d);
  }

  function normWord(w) {
    return String(w || '').trim().replace(/\s+/g, ' ');
  }

  function cleanEntry(raw, fallbackDate) {
    if (!raw || typeof raw !== 'object') return null;
    const word = normWord(raw.word);
    if (!word) return null;
    const pos = String(raw.pos || '').trim();
    const zh = String(raw.zh || '').trim();
    const added = /^\d{4}-\d{2}-\d{2}$/.test(raw.added) ? raw.added : (fallbackDate || todayKey());
    const example = String(raw.example || '').trim();
    const exampleZh = String(raw.example_zh || '').trim();
    const collocations = [];
    if (Array.isArray(raw.collocations)) {
      raw.collocations.forEach(item => {
        if (!item || typeof item !== 'object') return;
        if (typeof item.en !== 'string' || typeof item.zh !== 'string') return;
        const en = item.en.trim();
        const gloss = item.zh.trim();
        if (en && gloss) collocations.push({ en, zh: gloss });
      });
    }
    const out = { word, pos, zh, added };
    if (example) out.example = example;
    if (exampleZh) out.example_zh = exampleZh;
    if (collocations.length) out.collocations = collocations;
    out.id = slug(word);
    return out;
  }

  function parseLine(line, added) {
    const text = String(line || '').trim();
    if (!text || text[0] === '#') return null;
    const parts = text.split(/\s+/);
    if (!parts.length) return null;
    let pos = '';
    let zhStart = -1;
    for (let i = 1; i < parts.length; i++) {
      if (POS.test(parts[i])) {
        pos = parts[i].toLowerCase().replace(/\.$/, '');
        if (pos === 'phr' || pos === 'phrase') pos = 'phrase';
        else pos = pos + '.';
        break;
      }
    }
    const zhMatch = text.match(/[\u3400-\u9fff].*$/);
    const zh = zhMatch ? zhMatch[0].trim() : '';
    let word = text;
    if (zh) word = text.slice(0, text.length - zh.length).trim();
    if (pos) {
      const re = new RegExp('\\s+' + pos.replace('.', '\\.?') + '\\s*', 'i');
      word = word.replace(re, ' ').trim();
    }
    word = normWord(word.replace(/[，,;；]+$/, ''));
    if (!word) return null;
    return cleanEntry({ word, pos, zh, added: added || todayKey() }, added);
  }

  function parsePaste(text, added) {
    const seen = new Set();
    const out = [];
    String(text || '').split(/\r?\n/).forEach(line => {
      const item = parseLine(line, added);
      if (!item || seen.has(item.id)) return;
      seen.add(item.id);
      out.push(item);
    });
    return out;
  }

  function merge(bank, extra) {
    const map = new Map();
    (bank || []).forEach(raw => {
      const item = cleanEntry(raw);
      if (item) map.set(item.id, item);
    });
    (extra || []).forEach(raw => {
      const item = cleanEntry(raw);
      if (!item) return;
      if (!map.has(item.id)) map.set(item.id, item);
      else {
        const cur = map.get(item.id);
        if (!cur.zh && item.zh) cur.zh = item.zh;
        if (!cur.pos && item.pos) cur.pos = item.pos;
        if (!cur.example && item.example) cur.example = item.example;
        if (!cur.example_zh && item.example_zh) cur.example_zh = item.example_zh;
        if ((!cur.collocations || !cur.collocations.length) && item.collocations) cur.collocations = item.collocations;
      }
    });
    return [...map.values()];
  }

  function emptyState() {
    return { extra: [], srs: {}, drive: { gap: 3, rep: 1, spell: false }, reviewed: {} };
  }

  function loadState(storage) {
    storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    const base = emptyState();
    if (!storage) return base;
    try {
      const raw = JSON.parse(storage.getItem(STORE) || 'null');
      if (!raw || typeof raw !== 'object') return base;
      base.extra = Array.isArray(raw.extra) ? raw.extra.map(x => cleanEntry(x)).filter(Boolean) : [];
      base.srs = raw.srs && typeof raw.srs === 'object' ? raw.srs : {};
      base.drive = Object.assign(base.drive, raw.drive || {});
      base.reviewed = raw.reviewed && typeof raw.reviewed === 'object' ? raw.reviewed : {};
    } catch (e) {}
    return base;
  }

  function saveState(state, storage) {
    storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!storage) return;
    storage.setItem(STORE, JSON.stringify({
      extra: state.extra || [],
      srs: state.srs || {},
      drive: state.drive || { gap: 3, rep: 1, spell: false },
      reviewed: state.reviewed || {}
    }));
  }

  function cardOf(state, id) {
    const row = state.srs[id];
    if (!row || typeof row !== 'object') return null;
    return {
      due: /^\d{4}-\d{2}-\d{2}$/.test(row.due) ? row.due : todayKey(),
      interval: Math.max(0, Number(row.interval) || 0),
      reps: Math.max(0, Number(row.reps) || 0),
      lapses: Math.max(0, Number(row.lapses) || 0)
    };
  }

  function todayQueue(words, state, day) {
    day = day || todayKey();
    const news = [];
    const due = [];
    (words || []).forEach(w => {
      const card = cardOf(state, w.id);
      if (!card) news.push(w);
      else if (card.due <= day) due.push(w);
    });
    return news.concat(due);
  }

  function rate(state, id, know, day) {
    day = day || todayKey();
    const prev = cardOf(state, id) || { due: day, interval: 0, reps: 0, lapses: 0 };
    let interval;
    let lapses = prev.lapses;
    if (know) {
      if (prev.interval <= 0) interval = 1;
      else if (prev.interval === 1) interval = 3;
      else if (prev.interval === 3) interval = 7;
      else if (prev.interval === 7) interval = 14;
      else interval = Math.min(60, prev.interval * 2);
    } else {
      interval = 0;
      lapses += 1;
    }
    const due = know ? addDays(day, interval) : day;
    state.srs[id] = { due, interval, reps: prev.reps + 1, lapses, last: day, know: !!know };
    state.reviewed[day] = (state.reviewed[day] || 0) + 1;
    return state.srs[id];
  }

  function clipPath(id, kind) {
    return 'audio/my-words/' + id + '-' + kind + '.mp3';
  }

  function letterPath(ch) {
    return 'audio/my-words/letters/' + ch + '.mp3';
  }

  function silencePath(sec) {
    return 'audio/my-words/silence/' + sec + 's.mp3';
  }

  function spellLetters(word) {
    return String(word || '').toLowerCase().replace(/[^a-z]/g, '').split('');
  }

  function isPhrase(word) {
    return /\s/.test(String(word || '').trim());
  }

  function speakText(w, role, letter) {
    if (role === 'zh') return String((w && w.zh) || '');
    if (role === 'ex') return String((w && (w.example || w.word)) || '');
    if (role === 'spell') return String(letter || '').toUpperCase();
    if (role === 'pause') return '';
    return String((w && w.word) || '');
  }

  // Build the driving clip list. Each item: {src, role, id, word, zh, speak, lang, s}
  // Missing MP3s stay in the list with an empty src so the player can fall back
  // to speechSynthesis instead of dropping the word.
  function buildPlaylist(words, opts, manifest) {
    opts = opts || {};
    const gap = [2, 3, 5, 8].includes(Number(opts.gap)) ? Number(opts.gap) : 3;
    const rep = Math.max(1, Math.min(3, Number(opts.rep) || 1));
    const spell = !!opts.spell;
    const clips = (manifest && manifest.clips) || {};
    const letters = (manifest && manifest.letters) || {};
    const silence = (manifest && manifest.silence) || {};
    const pause = silence[String(gap)] || { src: silencePath(gap), s: gap };
    const short = silence['1'] || { src: silencePath(1), s: 1 };
    const out = [];
    const push = (src, role, w, dur, letter) => {
      out.push({
        src: src || '',
        role,
        id: w.id,
        word: w.word,
        zh: w.zh,
        speak: speakText(w, role, letter),
        lang: role === 'zh' ? 'zh' : 'en',
        s: dur || 0
      });
    };
    (words || []).forEach(w => {
      const clip = clips[w.id] || {};
      for (let r = 0; r < rep; r++) {
        push(clip.en, 'en', w, clip.en_s);
        push(pause.src, 'pause', w, pause.s);
        if (spell && !isPhrase(w.word)) {
          spellLetters(w.word).forEach(ch => {
            const L = letters[ch] || {};
            push(L.src, 'spell', w, L.s, ch);
          });
          push(short.src, 'pause', w, short.s);
        }
        if (clip.zh || w.zh) {
          push(clip.zh, 'zh', w, clip.zh_s);
          push(short.src, 'pause', w, short.s);
        }
        if (clip.ex || w.example) {
          push(clip.ex, 'ex', w, clip.ex_s);
          push(pause.src, 'pause', w, pause.s);
        }
        push(clip.en, 'en2', w, clip.en_s);
        push(pause.src, 'pause', w, pause.s);
      }
    });
    return out;
  }

  function wordStarts(playlist) {
    const starts = [];
    let t = 0;
    let last = '';
    (playlist || []).forEach(item => {
      if (item.id !== last && item.role === 'en') {
        starts.push({ id: item.id, t, word: item.word, zh: item.zh });
        last = item.id;
      }
      t += Number(item.s) || 0;
    });
    return starts;
  }

  const api = {
    STORE, slug, todayKey, addDays, cleanEntry, parseLine, parsePaste, merge,
    emptyState, loadState, saveState, cardOf, todayQueue, rate,
    clipPath, letterPath, silencePath, spellLetters, isPhrase, speakText, buildPlaylist, wordStarts
  };
  root.MyWords = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
