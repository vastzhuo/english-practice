// Daily queue from the learner's own progress.
(function (root) {
  const NEW_PER_DAY = 5;
  const WFD_PER_DAY = 20;
  const RS_PER_DAY = 10;
  const RA_PER_DAY = 6;
  const WRITE_PER_DAY = 2;
  const DI_PER_DAY = 3;
  const GAPS = [1, 3, 7];

  function pad(n) { return String(n).padStart(2, '0'); }
  function parts(iso) { return String(iso || '').split('-').map(Number); }
  function isDate(iso) {
    const p = parts(iso);
    if (p.length !== 3 || p.some(n => !n && n !== 0)) return false;
    return iso === p[0] + '-' + pad(p[1]) + '-' + pad(p[2]);
  }
  function dayDiff(from, to) {
    if (!isDate(from) || !isDate(to)) return null;
    const a = parts(from);
    const b = parts(to);
    return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
  }
  function localDate(now) {
    const d = now instanceof Date ? now : new Date(now);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function heading() { return '今天'; }
  function ordered(items) {
    return (items || []).filter(item => item && item.id).slice().sort((a, b) => String(a.id).localeCompare(String(b.id)));
  }
  function learnedMap(state) {
    const src = state && state.learned;
    const out = {};
    if (!src || typeof src !== 'object' || Array.isArray(src)) return out;
    Object.keys(src).forEach(id => { if (isDate(src[id])) out[id] = src[id]; });
    return out;
  }
  function notesFor(item) {
    if (!item) return [];
    const notes = [];
    if (item.group === 'model' || item.audio_content_type === 'model_answer') notes.push('这段音频是范文朗读，不是讲座。');
    if (item.content_note) notes.push(item.content_note);
    else if (item.title_content_mismatch) notes.push('这篇内容和标题不一致。');
    if (item.recall_note) notes.push(item.recall_note);
    else if (item.is_recalled_version) notes.push('这是回忆版本。');
    return notes.filter((note, i) => notes.indexOf(note) === i);
  }
  function lockedIds(state, date) {
    const day = state && state.day;
    if (!day || day.date !== date || !Array.isArray(day.newIds)) return null;
    return day.newIds;
  }
  function lockDay(state, date, items) {
    if (!state || typeof state !== 'object') return [];
    if (state.day && state.day.date === date && Array.isArray(state.day.newIds)) return state.day.newIds;
    const learned = learnedMap(state);
    const ids = ordered(items).filter(item => !learned[item.id]).slice(0, NEW_PER_DAY).map(item => item.id);
    state.day = { date: date, newIds: ids };
    return ids;
  }
  function reviewsFor(date, learned, catalog) {
    const out = [];
    Object.keys(learned).forEach(id => {
      if (!catalog[id]) return;
      const gap = dayDiff(learned[id], date);
      if (GAPS.indexOf(gap) === -1) return;
      out.push({ id: id, gap: gap, item: catalog[id] });
    });
    out.sort((a, b) => a.gap - b.gap || String(a.id).localeCompare(String(b.id)));
    return out;
  }
  function mix(date, slot) {
    let h = 2166136261;
    const s = String(date) + '#' + slot;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  function take(list, date, size, slot) {
    if (!list || !list.length || size < 1) return [];
    const start = mix(date, slot) % list.length;
    const out = [];
    for (let i = 0; i < size; i++) out.push(list[(start + i) % list.length]);
    return out;
  }
  function sstTask(date, item, kind, extra) {
    return {
      id: date + ':' + kind + ':' + item.id + (extra.gap ? ':d' + extra.gap : ''),
      kind: kind,
      drive: true,
      typing: false,
      sstId: item.id,
      title: item.title || item.id,
      mp3: item.mp3 || '',
      plays: extra.plays,
      gapMs: extra.gapMs || 2000,
      oralMs: extra.oralMs || 0,
      gap: extra.gap || 0,
      kicker: extra.kicker,
      hint: extra.hint,
      notes: notesFor(item)
    };
  }
  function speakTask(date, kind, item, extra) {
    return {
      id: date + ':' + kind + ':' + (item.id || extra.n),
      kind: kind,
      drive: true,
      typing: !!extra.typing,
      text: item.text,
      title: item.text,
      kicker: extra.kicker,
      hint: extra.hint,
      plays: extra.plays,
      gapMs: extra.gapMs,
      notes: []
    };
  }
  function tasks(date, state, items, pools) {
    if (!isDate(date)) return [];
    const learned = learnedMap(state);
    const catalog = {};
    ordered(items).forEach(item => { catalog[item.id] = item; });
    const locked = lockedIds(state, date);
    const fresh = locked ? locked.map(id => catalog[id]).filter(Boolean) : ordered(items).filter(item => !learned[item.id]).slice(0, NEW_PER_DAY);
    const used = {};
    fresh.forEach(item => { used[item.id] = 1; });
    const reviews = reviewsFor(date, learned, catalog).filter(row => !used[row.id]);
    reviews.forEach(row => { used[row.id] = 1; });
    const out = [];
    fresh.forEach(item => out.push(sstTask(date, item, 'sst-new', {
      plays: 3, oralMs: 30000, kicker: '新学', hint: '听 3 遍。听完用自己的话说大约 30 秒，不要背原文。'
    })));
    reviews.forEach(row => out.push(sstTask(date, row.item, 'sst-review', {
      plays: row.gap === 1 ? 2 : 1,
      oralMs: 20000,
      gap: row.gap,
      kicker: '第 ' + row.gap + ' 天复习',
      hint: '听 ' + (row.gap === 1 ? 2 : 1) + ' 遍。听完口头总结一次。'
    })));
    take((pools && pools.wfd) || [], date, WFD_PER_DAY, 0).forEach(item => out.push(speakTask(date, 'wfd', item, {
      typing: true, kicker: '听写', hint: '先听，再把句子打出来。', plays: 2, gapMs: 3000
    })));
    const rsTaken = {};
    take((pools && pools.rs) || [], date, RS_PER_DAY, 1).forEach(item => {
      rsTaken[item.id] = 1;
      out.push(speakTask(date, 'rs', item, {
        typing: false, kicker: '跟读', hint: '听完整句，再复述。手机朗读，还没有原声音频。', plays: 1, gapMs: 3000
      }));
    });
    const rest = ordered(items).filter(item => !used[item.id]);
    if (rest.length) {
      const row = rest[mix(date, 3) % rest.length];
      out.push(sstTask(date, row, 'rl', {
        plays: 1, oralMs: 40000, kicker: '口头复述', hint: '听完用大约 40 秒说出：主题、两个要点、结论。'
      }));
    }
    const raPool = ((pools && pools.rs) || []).filter(item => !rsTaken[item.id]);
    take(raPool, date, RA_PER_DAY, 2).forEach(item => out.push(speakTask(date, 'ra', item, {
      typing: false, kicker: '朗读', hint: '看着字读出声。读完可以再听一遍。', plays: 1, gapMs: 5000
    })));
    const writeRows = fresh.slice();
    reviews.forEach(row => { if (writeRows.length < WRITE_PER_DAY) writeRows.push(row.item); });
    ordered(items).forEach(item => {
      if (writeRows.length >= WRITE_PER_DAY) return;
      if (!writeRows.some(row => row.id === item.id)) writeRows.push(item);
    });
    writeRows.slice(0, WRITE_PER_DAY).forEach(item => out.push({
      id: date + ':write:' + item.id,
      kind: 'write',
      drive: false,
      typing: true,
      sstId: item.id,
      title: item.title || item.id,
      kicker: '写下总结',
      hint: '用自己的话写一段，50 到 70 词，限时 10 分钟。连接词只是骨架，空的地方换成这篇的内容。',
      skeleton: 'The lecture mainly discusses … It points out that … In addition, … Finally, it concludes that …',
      notes: notesFor(item)
    }));
    for (let i = 1; i <= DI_PER_DAY; i++) {
      out.push({
        id: date + ':di:' + i,
        kind: 'di',
        drive: false,
        typing: true,
        kicker: '描述 ' + i + '/3',
        hint: '用自己的话，40 秒内说出四件事：主题、最高或最低、趋势、结论。不要套整段模板。这里没有图表，只练这四步。',
        seconds: 40,
        notes: []
      });
    }
    return out;
  }
  function driveTasks(list) {
    return (list || []).filter(task => task && task.drive);
  }
  function resumeIndex(list, done) {
    const bag = done || {};
    for (let i = 0; i < (list || []).length; i++) if (!bag[list[i].id]) return i;
    return (list || []).length;
  }
  function ensure(S) {
    if (!S.study || typeof S.study !== 'object' || Array.isArray(S.study)) S.study = {};
    const st = S.study;
    if (!st.learned || typeof st.learned !== 'object' || Array.isArray(st.learned)) st.learned = {};
    if (!st.done || typeof st.done !== 'object' || Array.isArray(st.done)) st.done = {};
    if (!st.answers || typeof st.answers !== 'object' || Array.isArray(st.answers)) st.answers = {};
    if (!st.cursor || typeof st.cursor !== 'object' || Array.isArray(st.cursor)) st.cursor = {};
    if (!st.day || typeof st.day !== 'object' || Array.isArray(st.day) || typeof st.day.date !== 'string' || !Array.isArray(st.day.newIds)) st.day = { date: '', newIds: [] };
    Object.keys(st.learned).forEach(id => { if (!isDate(st.learned[id])) delete st.learned[id]; });
    return st;
  }

  // --- Mistake book ---------------------------------------------------------
  // One flat top-level field on the `ep` state: S.miss = { 'source:id': row }.
  // A row is { n: wrong count, last: last wrong date, due: review date,
  // ok: consecutive good answers since the last wrong one }. A missing S.miss
  // on an old save is normal and never touches the rest of the progress.
  const MISS_SOURCES = ['quiz', 'wfd', 'rs', 'ra', 'swt', 'spell', 'sgd', 'read', 'write', 'speak'];
  const MISS_LABEL = { quiz: 'Quiz', wfd: 'WFD', rs: 'RS', ra: 'RA', swt: 'SWT', spell: '拼写', sgd: 'SGD', read: '阅读收词', write: '写作', speak: '口语' };
  const MISS_GAPS = [1, 3, 7];
  // v49: writing / speaking auto-eval rows also carry one 失分原因 + one 改进一句.
  // Both fields are free text from local heuristics, capped so a saved row stays small.
  const MISS_NOTE_MAX = 120;

  // --- FSRS-4.5 scheduler for the mistake book ------------------------------
  // v51 replaces the fixed 1/3/7 day ladder with FSRS: each row keeps its own
  // stability / difficulty / review state, so an easy item comes back later and a
  // hard one comes back sooner. Equations and default weights are ported from the
  // reference implementation, open-spaced-repetition/fsrs.js (MIT). Two
  // deliberate reductions for this app:
  //   * whole-calendar-day resolution — "again" is always due the next day,
  //     because a PWA that only plans by date has no sub-day learning steps;
  //   * only two ratings are recorded, again (a wrong answer) and good (a right
  //     answer), because the UI never asks the learner to grade their own recall.
  // MISS_GAPS / missGap / missDue stay exported as the v50 behaviour: they are
  // what a row without FSRS fields is migrated to, and old callers still work.
  const FSRS_RETENTION = 0.9;
  const FSRS_MAX_IVL = 36500;
  const FSRS_W = [
    0.4, 0.6, 2.4, 5.8, 4.93, 0.94, 0.86, 0.01, 1.49,
    0.14, 0.94, 2.18, 0.05, 0.34, 1.26, 0.29, 2.61
  ];
  const MISS_STATE_NEW = 0;
  const MISS_STATE_LEARNING = 1;
  const MISS_STATE_REVIEW = 2;
  const MISS_STATE_RELEARNING = 3;
  const MISS_RATING_AGAIN = 1;
  const MISS_RATING_GOOD = 3;
  // A card that has been wrong four times in a row keeps a stability of a few
  // hours, so FSRS alone would hand it back every single day. That is a grind,
  // not extra practice, so the book puts the card down for two days and says so
  // in its row. The formula is untouched: this only overrides the "again" due
  // date, and one correct answer clears the streak again.
  const MISS_COOLDOWN_AFTER = 4;
  const MISS_COOLDOWN_DAYS = 2;

  function clamp(value, low, high) {
    return Math.min(Math.max(value, low), high);
  }
  function round3(value) { return Math.round(value * 1000) / 1000; }
  function fsrsInitStability(rating) { return Math.max(FSRS_W[rating - 1], 0.1); }
  function fsrsInitDifficulty(rating) {
    return clamp(FSRS_W[4] - FSRS_W[5] * (rating - 3), 1, 10);
  }
  function fsrsInterval(stability) {
    const raw = stability * 9 * (1 / FSRS_RETENTION - 1);
    return clamp(Math.round(raw), 1, FSRS_MAX_IVL);
  }
  function fsrsRetrievability(elapsed, stability) {
    const s = Number(stability);
    if (!(s > 0)) return 0;
    return Math.pow(1 + Math.max(0, Number(elapsed) || 0) / (9 * s), -1);
  }
  function fsrsNextDifficulty(difficulty, rating) {
    const d = clamp(Number(difficulty) || 5, 1, 10);
    const next = d - FSRS_W[6] * (rating - 3);
    const reverted = FSRS_W[7] * FSRS_W[4] + (1 - FSRS_W[7]) * next;
    return clamp(reverted, 1, 10);
  }
  function fsrsRecallStability(difficulty, stability, retrievability, rating) {
    const hardPenalty = rating === 2 ? FSRS_W[15] : 1;
    const easyBonus = rating === 4 ? FSRS_W[16] : 1;
    return stability * (1 +
      Math.exp(FSRS_W[8]) * (11 - difficulty) * Math.pow(stability, -FSRS_W[9]) *
      (Math.exp((1 - retrievability) * FSRS_W[10]) - 1) * hardPenalty * easyBonus);
  }
  function fsrsForgetStability(difficulty, stability, retrievability) {
    return FSRS_W[11] * Math.pow(difficulty, -FSRS_W[12]) *
      (Math.pow(stability + 1, FSRS_W[13]) - 1) *
      Math.exp((1 - retrievability) * FSRS_W[14]);
  }
  // A saved row from v50 (or a hand-written one) has no FSRS fields. Turn its
  // 1/3/7 gap into an initial stability so the first new interval is close to the
  // old one, and keep every field the other screens already read.
  function missUpgrade(row) {
    const collected = Number(row.col) === 1;
    if (!(Number(row.s) > 0)) row.s = collected ? round3(fsrsInitStability(MISS_RATING_GOOD)) : round3(missGap(row.n));
    if (!(Number(row.d) > 0)) row.d = collected ? round3(fsrsInitDifficulty(MISS_RATING_GOOD)) : 5;
    const state = Math.round(Number(row.state));
    row.state = state >= 0 && state <= 3 ? state : MISS_STATE_REVIEW;
    const reps = Math.round(Number(row.reps));
    // A collected word (n = 0) has never been answered, so reps may stay 0.
    row.reps = reps > 0 ? reps : (collected ? 0 : Math.max(1, Math.round(Number(row.n)) || 1));
    const lapses = Math.round(Number(row.lapses));
    row.lapses = lapses > 0 ? lapses : (collected ? 0 : Math.max(0, (Math.round(Number(row.n)) || 1) - 1));
    // A v50 row never recorded how many times in a row it was wrong, so start the
    // streak at zero: an old row is not put in cooldown on the first new miss.
    const wr = Math.round(Number(row.wr));
    row.wr = wr > 0 ? wr : 0;
    if (collected) row.col = 1;
    return row;
  }

  function addDays(iso, days) {
    if (!isDate(iso)) return iso;
    const p = parts(iso);
    // Local calendar arithmetic: never Date.UTC, so no timezone day shift.
    return localDate(new Date(p[0], p[1] - 1, p[2] + (Math.round(Number(days)) || 0)));
  }
  function missKey(source, id) {
    const s = String(source == null ? '' : source).trim().toLowerCase();
    const v = String(id == null ? '' : id).trim();
    if (!s || !v) return '';
    return s + ':' + v;
  }
  function missSourceOf(key) {
    const at = String(key == null ? '' : key).indexOf(':');
    return at > 0 ? String(key).slice(0, at) : '';
  }
  function missIdOf(key) {
    const at = String(key == null ? '' : key).indexOf(':');
    return at > 0 ? String(key).slice(at + 1) : String(key == null ? '' : key);
  }
  // Legacy ladder, kept for migrating v50 rows and for callers that never touch
  // FSRS: 1st wrong -> tomorrow, 2nd -> in 3 days, 3rd and later -> in 7 days.
  function missGap(n) {
    const k = Math.round(Number(n) || 0);
    if (k <= 1) return MISS_GAPS[0];
    if (k === 2) return MISS_GAPS[1];
    return MISS_GAPS[2];
  }
  function missDue(n, from) {
    const day = isDate(from) ? from : localDate(new Date());
    return addDays(day, missGap(n));
  }
  function missText(value) {
    const s = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
    return s.length > MISS_NOTE_MAX ? s.slice(0, MISS_NOTE_MAX - 1) + '…' : s;
  }
  // { why, fix } -> a clean pair. Anything else (or a missing detail) is dropped,
  // so older callers that pass only (S, key, date) keep working unchanged.
  function missDetail(detail) {
    if (!detail || typeof detail !== 'object' || Array.isArray(detail)) return { why: '', fix: '' };
    let why = '';
    if (Array.isArray(detail.why)) {
      why = detail.why.filter(item => typeof item === 'string' && item.trim()).map(missText).slice(0, 2).join('；');
    } else if (typeof detail.why === 'string') why = missText(detail.why);
    return { why: missText(why), fix: typeof detail.fix === 'string' ? missText(detail.fix) : '' };
  }
  function missEnsure(S) {
    if (!S || typeof S !== 'object' || Array.isArray(S)) return {};
    if (!S.miss || typeof S.miss !== 'object' || Array.isArray(S.miss)) S.miss = {};
    const bag = S.miss;
    Object.keys(bag).forEach(key => {
      const row = bag[key];
      if (!row || typeof row !== 'object' || Array.isArray(row)) { delete bag[key]; return; }
      const n = Math.round(Number(row.n));
      const collected = Number(row.col) === 1;
      // A collected word legitimately carries n = 0: it was picked while reading,
      // never answered wrong. Only rows that are neither a mistake nor a collected
      // word are dropped.
      if ((!(n > 0) && !collected) || !isDate(row.last) || !isDate(row.due)) { delete bag[key]; return; }
      const ok = Math.round(Number(row.ok));
      const clean = missUpgrade({
        n: n, last: row.last, due: row.due, ok: ok > 0 ? ok : 0,
        s: Number(row.s) || 0,
        d: Number(row.d) || 0,
        state: row.state,
        reps: Number(row.reps) || 0,
        lapses: Number(row.lapses) || 0,
        wr: Number(row.wr) || 0,
        col: collected ? 1 : 0
      });
      const why = typeof row.why === 'string' ? missText(row.why) : '';
      const fix = typeof row.fix === 'string' ? missText(row.fix) : '';
      if (why) clean.why = why;
      if (fix) clean.fix = fix;
      bag[key] = clean;
    });
    return bag;
  }
  // A word the learner picked while reading. It is NOT a mistake: it enters the
  // book as a brand-new card (n = 0, reps = 0, no lapses), so the mistake count
  // stays honest and any later statistics over mistakes never counts self-picked
  // words. The first real answer then schedules it like any other card.
  function missCollect(S, key, date, detail) {
    const k = String(key == null ? '' : key);
    if (!k) return null;
    const bag = missEnsure(S);
    if (bag[k]) {
      return { key: k, existed: true, cross: false, n: bag[k].n, due: bag[k].due, last: bag[k].last };
    }
    // The same word may already sit in the book from another source (a quiz miss
    // and a reading pick are different keys). Adding a second row for one word
    // would double-count it, so the existing row wins and the caller says so.
    const word = missIdOf(k);
    const twin = Object.keys(bag).filter(other => other !== k && missIdOf(other) === word);
    if (twin.length) {
      const hit = bag[twin[0]];
      return {
        key: twin[0], existed: true, cross: true, n: hit.n, due: hit.due, last: hit.last,
        source: missSourceOf(twin[0])
      };
    }
    const day = isDate(date) ? date : localDate(new Date());
    const note = missDetail(detail);
    const row = {
      n: 0, last: day, due: addDays(day, 1), ok: 0,
      state: MISS_STATE_NEW,
      s: round3(fsrsInitStability(MISS_RATING_GOOD)),
      d: round3(fsrsInitDifficulty(MISS_RATING_GOOD)),
      reps: 0, lapses: 0, wr: 0, col: 1
    };
    if (note.why) row.why = note.why;
    if (note.fix) row.fix = note.fix;
    bag[k] = row;
    return {
      key: k, existed: false, cross: false, n: 0, last: day, due: row.due, ok: 0,
      s: row.s, d: row.d, state: row.state, wr: 0,
      why: row.why || '', fix: row.fix || ''
    };
  }
  // A wrong answer. FSRS treats it as "again": the item drops to relearning, its
  // stability is recomputed from the forgetting curve, and at day resolution it
  // comes back tomorrow. A brand-new row starts in the learning state.
  function missRecord(S, key, date, detail) {
    const k = String(key == null ? '' : key);
    if (!k) return null;
    const bag = missEnsure(S);
    const old = bag[k];
    const day = isDate(date) ? date : localDate(new Date());
    const n = old && old.n > 0 ? old.n + 1 : 1;
    const note = missDetail(detail);
    let row;
    if (!old) {
      row = {
        n: n, last: day, due: addDays(day, 1), ok: 0,
        state: MISS_STATE_LEARNING,
        s: round3(fsrsInitStability(MISS_RATING_AGAIN)),
        d: round3(fsrsInitDifficulty(MISS_RATING_AGAIN)),
        reps: 1, lapses: 0, wr: 1
      };
    } else {
      const elapsed = Math.max(0, dayDiff(old.last, day) || 0);
      const retrievability = fsrsRetrievability(elapsed, old.s);
      const relapsed = old.state === MISS_STATE_REVIEW;
      // A card that was in review and is forgotten gets the forgetting-curve
      // stability. A card still in learning/relearning never had a stable memory
      // yet, so failing it again keeps its (tiny) stability instead of inflating it.
      const nextStability = relapsed
        ? fsrsForgetStability(old.d, Math.max(old.s, 0.1), retrievability)
        : Math.min(Math.max(old.s, 0.1), fsrsInitStability(MISS_RATING_AGAIN));
      const streak = (old.wr || 0) + 1;
      // A collected word (state NEW) becomes a learning card the first time it is
      // actually answered wrong.
      const nextState = relapsed
        ? MISS_STATE_RELEARNING
        : (old.state === MISS_STATE_NEW ? MISS_STATE_LEARNING : old.state);
      row = {
        n: n, last: day, ok: 0,
        due: addDays(day, streak >= MISS_COOLDOWN_AFTER ? MISS_COOLDOWN_DAYS : 1),
        state: nextState,
        s: round3(Math.max(nextStability, 0.1)),
        d: round3(fsrsNextDifficulty(old.d, MISS_RATING_AGAIN)),
        reps: (old.reps || 0) + 1,
        lapses: (old.lapses || 0) + (relapsed ? 1 : 0),
        wr: streak
      };
    }
    // An old note survives a re-record that carries no new note (e.g. a plain
    // WFD miss); a new note always replaces it.
    if (note.why || (old && old.why)) row.why = note.why || old.why;
    if (note.fix || (old && old.fix)) row.fix = note.fix || old.fix;
    bag[k] = row;
    return {
      key: k, n: row.n, last: row.last, due: row.due, ok: 0,
      s: row.s, d: row.d, state: row.state, wr: row.wr || 0,
      why: row.why || '', fix: row.fix || ''
    };
  }
  // A good answer on an item that is in the book. FSRS recomputes stability from
  // the elapsed days, so a quick correct answer and a late one schedule
  // differently. Two in a row still retires the item, and one correct answer
  // clears the wrong streak (so a cooldown row gets a fresh start).
  function missOk(S, key, date) {
    const k = String(key == null ? '' : key);
    const bag = missEnsure(S);
    const row = bag[k];
    if (!row) return '';
    const day = isDate(date) ? date : localDate(new Date());
    row.ok = (row.ok || 0) + 1;
    row.wr = 0;
    if (row.ok >= 2) {
      delete bag[k];
      return 'resolved';
    }
    const elapsed = Math.max(0, dayDiff(row.last, day) || 0);
    const retrievability = fsrsRetrievability(elapsed, row.s);
    row.s = round3(Math.max(fsrsRecallStability(row.d, Math.max(row.s, 0.1), retrievability, MISS_RATING_GOOD), 0.1));
    row.d = round3(fsrsNextDifficulty(row.d, MISS_RATING_GOOD));
    row.state = MISS_STATE_REVIEW;
    row.reps = (row.reps || 0) + 1;
    row.due = addDays(day, fsrsInterval(row.s));
    return 'kept';
  }
  // Append a note to a row without touching its schedule, counts or stability.
  // Used when the learner finishes the WFD "type the missed words" drill: the row
  // is still the same mistake, only its why gains one line.
  function missAnnotate(S, key, note) {
    const k = String(key == null ? '' : key);
    const bag = missEnsure(S);
    const row = bag[k];
    const text = missText(note);
    if (!row || !text) return false;
    row.why = row.why ? missText(row.why + '；' + text) : text;
    return true;
  }
  function missResolve(S, key) {
    const k = String(key == null ? '' : key);
    const bag = missEnsure(S);
    if (!bag[k]) return false;
    delete bag[k];
    return true;
  }
  function missRows(S) {
    const bag = missEnsure(S);
    return Object.keys(bag).map(key => {
      const row = bag[key];
      return {
        key: key,
        source: missSourceOf(key),
        id: missIdOf(key),
        n: row.n,
        last: row.last,
        due: row.due,
        ok: row.ok || 0,
        s: row.s || 0,
        d: row.d || 0,
        state: row.state == null ? MISS_STATE_REVIEW : row.state,
        reps: row.reps || 0,
        lapses: row.lapses || 0,
        wr: row.wr || 0,
        collected: row.n === 0,
        why: row.why || '',
        fix: row.fix || ''
      };
    });
  }
  function missOrder(a, b) {
    if (a.due !== b.due) return a.due < b.due ? -1 : 1;
    return String(a.key).localeCompare(String(b.key));
  }
  // Due today or earlier, oldest due first.
  function missingToday(S, date) {
    const day = isDate(date) ? date : localDate(new Date());
    return missRows(S).filter(row => row.due <= day).sort(missOrder);
  }
  function missOverview(S, date) {
    const rows = missRows(S).sort(missOrder);
    const dueRows = missingToday(S, date);
    const groups = {};
    MISS_SOURCES.forEach(source => { groups[source] = 0; });
    rows.forEach(row => { if (groups[row.source] != null) groups[row.source] += 1; });
    return { total: rows.length, due: dueRows.length, groups: groups, rows: rows, dueRows: dueRows };
  }

  // --- Reference plan cards (Progress tab) ---------------------------------
  // Two reference cards live on the Progress tab: the 8-炸 daily plan and the
  // mixed listening plan. The numbers are taken from the two source files in
  // .botharness/incoming (08-joel-plan.xlsx, 10-listening-plan.pdf); the wording,
  // the grouping and the pitfall lines are this repo's own notes, not the
  // course's paragraphs. No institution name, no marketing copy, and one tip is
  // never longer than two short sentences.
  const PLAN_JOEL = {
    id: 'joel',
    kicker: '8 炸 · 参考卡',
    title: 'Joel 8 炸 · 每日练习计划',
    note: '按每天 7–8 小时学习设计；时间不够就等比例减题量，顺序不变。数字取自原计划表，分组和措辞是自整要点。',
    target: '四项 79+（8 炸）',
    total: '7–9 小时/天',
    sections: [
      {
        name: '口语',
        time: '2–3 小时',
        rows: [
          { type: 'RA', time: '早晚各 10 分钟', amount: '精练 2 段', tip: '先划分意群再读，生词单独抄出来。' },
          { type: 'RS', time: '—', amount: '50 句', tip: '练完把听不出的句子挑出来总结。' },
          { type: 'DI', time: '早晚各 20 分钟', amount: '1 类图 2 张', tip: '模板按自己的发音改，数据图和图片图分开练。' },
          { type: 'RL', time: '—', amount: '跟当期 SST 量', tip: '听一遍记笔记，再用一句话模板复述。' },
          { type: 'ASQ', time: '—', amount: '10 题', tip: '生词和错题都记下来。' },
          { type: 'SGD', time: '—', amount: '3 题', tip: '固定一句话模板，先记笔记再开口。' },
          { type: 'RTS', time: '—', amount: '3 题', tip: '先分析场景和目的，再套一句话模板。' }
        ]
      },
      {
        name: '写作',
        time: '2 小时',
        rows: [
          { type: 'SWT', time: '60 分钟', amount: '按计划刷完全部预测题', tip: '抓观点和论点，用连词串成一句。' },
          { type: 'Essay', time: '—', amount: '3 题', tip: '20 分钟内写完，先审题再套公式。' }
        ]
      },
      {
        name: '阅读',
        time: '2 小时',
        rows: [
          { type: 'FIB（R&W）', time: '定量不定时，自定限时', amount: '10 题', tip: '先刷预测题再刷题库，生词必须查。' },
          { type: 'RO', time: '定量不定时，自定限时', amount: '10 题', tip: '先找配对再排顺序。' },
          { type: 'FIB（R）', time: '定量不定时，自定限时', amount: '10 题', tip: '和下拉题一样，先看词性再选。' },
          { type: 'MCQ-M', time: '—', amount: '不强制，考前刷完', tip: '只求熟悉题目，不占主线时间。' },
          { type: 'MCQ-S', time: '—', amount: '不强制，考前刷完', tip: '只求熟悉题目，不占主线时间。' }
        ]
      },
      {
        name: '听力',
        time: '1–2 小时',
        rows: [
          { type: 'SST', time: '—', amount: '2 题', tip: '抓信号词和关键词，听完默写关键词拼写。' },
          { type: 'WFD', time: '—', amount: '50 句', tip: '听写前先当 RS 说一遍，再逐字翻译。' },
          { type: 'FIB（听力）', time: '10 分钟', amount: '预测题原题 + A/B 类词', tip: '边背边默写，注意拼写和读音。' },
          { type: '其他客观题（MCQ-M / HCS / MCQ-S / SMW / HIW）', time: '—', amount: '不强制，考前刷完', tip: '熟悉题型和节奏就行。' }
        ]
      }
    ]
  };

  const PLAN_LISTENING = {
    id: 'listen',
    kicker: '泛听 · 参考卡',
    title: '泛听 · 混动式每日建议',
    note: '整理自两页泛听计划：数字照原页，轮次和「常见坑」是自整要点。音频只当听力材料，不背原文。',
    daily: '5–10 题/天',
    time: '约 20–30 分钟（按题量估，自定）',
    materials: [
      '当月高频 SST 真题音频：原音版 + 原文版',
      '中文答案和简化版答案',
      '满分回忆版答案'
    ],
    rounds: [
      {
        name: '第一轮',
        goal: '先把答案读懂（最重要）',
        steps: [
          '先看中文答案和简化版，把下划线关键词记住。',
          '自己画十字格笔记，每天整理一次。',
          '拿十字格当 RL 复述一遍，练一句话模板。',
          '把简化版或满分答案当 RA 朗读。'
        ]
      },
      {
        name: '第二轮',
        goal: '按目标分叉',
        steps: [
          '目标 65+：用原音和原文音频练听力，边听边画十字格。',
          '目标 65 以下：第一轮再做一遍。'
        ]
      },
      {
        name: '第三轮',
        goal: '写答案并纠错',
        steps: [
          '目标 65+：听音频写答案，和满分回忆比对纠错。',
          '目标 65 以下：回到第二轮，继续练笔记。'
        ]
      },
      {
        name: '第 N 轮',
        goal: '考前收口',
        steps: [
          '只刷易错题，把当月高频题说全。'
        ]
      }
    ],
    pitfalls: [
      { name: '一上来就听原音', fix: '答案没读懂就听，笔记容易变成抄音。' },
      { name: '只画十字格不整理', fix: '当天整理一次，第二天再看还记得住。' },
      { name: '目标 65 以下还在刷原音', fix: '该先回第一轮，把答案吃透。' },
      { name: '只听不复述', fix: '每篇都用 RL 模板说一遍。' },
      { name: '考前还在开新题', fix: '最后只收易错题，不再铺新量。' }
    ]
  };

  root.StudyPlan = {
    NEW_PER_DAY: NEW_PER_DAY,
    PLAN_JOEL: PLAN_JOEL,
    PLAN_LISTENING: PLAN_LISTENING,
    MISS_SOURCES: MISS_SOURCES,
    MISS_LABEL: MISS_LABEL,
    MISS_NOTE_MAX: MISS_NOTE_MAX,
    MISS_COOLDOWN_AFTER: MISS_COOLDOWN_AFTER,
    MISS_COOLDOWN_DAYS: MISS_COOLDOWN_DAYS,
    addDays: addDays,
    missKey: missKey,
    missGap: missGap,
    missDue: missDue,
    missEnsure: missEnsure,
    missCollect: missCollect,
    missAnnotate: missAnnotate,
    missRecord: missRecord,
    missOk: missOk,
    missResolve: missResolve,
    missRows: missRows,
    missingToday: missingToday,
    missOverview: missOverview,
    localDate: localDate,
    heading: heading,
    dayDiff: dayDiff,
    lockDay: lockDay,
    tasks: tasks,
    driveTasks: driveTasks,
    resumeIndex: resumeIndex,
    ensure: ensure,
    notesFor: notesFor
  };
})(this);
