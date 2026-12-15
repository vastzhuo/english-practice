// PTE tab: browse, hands-free playback, and recall. Progress lives on the existing `ep` object.
const PTE_PLAY = { on: false, paused: false, tok: 0, gen: 0, item: null, rep: 0, reps: 5, place: 0, total: 0, phase: 'idle', pending: [], au: null, lock: null, keep: null, utt: null, wfdKey: '', wfdOrder: [], wfdIdx: 0, rsKey: '', rsOrder: [], rsIdx: 0, revealed: false, heard: '', mask: {}, readId: '', deck: null, cards: [], cardIdx: 0, flip: false, quiz: null, quizPicked: '', cardMode: 'card', spTick: null, spMode: '', spLeft: 0, raPhase: 'idle', diPhase: 'idle', swtLeft: null, voiceError: '', focus: null, writeEval: {}, speakEval: {}, writeSeen: {}, speakSeen: {} };

function pteState() { return PTELogic.ensureState(S, PTELogic.categories(PTE)); }
function pteRead() { return (typeof PTE_READ !== 'undefined' && PTE_READ) ? PTE_READ : { types: [], articles: [] }; }
function pteRsList() { return PTELogic.asRs((typeof PTE_RS !== 'undefined' && Array.isArray(PTE_RS)) ? PTE_RS : []); }
function pteWfdPool() { return PTELogic.pool(PTE, pteState().wfdCat); }
function pteDriveItems() {
  const st = pteState();
  const wfd = st.set === 'both' ? PTE.slice() : pteWfdPool();
  return PTELogic.drivePool(st.set, wfd, pteRsList());
}
function pteMemCount(list, bag) { return list.filter(item => bag && bag[item.id]).length; }
function pteById(id) { return PTE.find(item => item.id === id) || pteRsList().find(item => item.id === id); }

// --- Mistake book wiring ----------------------------------------------------
// The scheduling itself lives in study-plan.js (pure, tested there); this file
// only reports "this attempt was wrong" or "this attempt was good".
const PTE_RS_GOOD_SCORE = 60;

function pteMark(source, id, wrong, detail) {
  if (typeof StudyPlan === 'undefined' || !StudyPlan.missKey || typeof S === 'undefined') return;
  const key = StudyPlan.missKey(source, id);
  if (!key) return;
  if (wrong) StudyPlan.missRecord(S, key, StudyPlan.localDate(new Date()), detail);
  else StudyPlan.missOk(S, key);
}
// --- reading picks -----------------------------------------------------------
// Pressing a button collapses the text selection (desktop folds it on mousedown,
// mobile drops the handles), so the selected word has to be captured while the
// reader is still selecting. This listener only stores it; the button submits.
function currentPick() {
  if (typeof window === 'undefined' || !window.getSelection) return '';
  const raw = String(window.getSelection() || '');
  return (typeof PTELogic !== 'undefined' && PTELogic.readPick) ? PTELogic.readPick(raw) : '';
}
let readSelectionBound = false;
function bindReadSelection() {
  if (readSelectionBound || typeof document === 'undefined' || !document.addEventListener) return;
  readSelectionBound = true;
  const capture = () => {
    if (!PTE_PLAY.readId) return;
    const word = currentPick();
    if (!word || word === PTE_PLAY.readPicked) return;
    PTE_PLAY.readPicked = word;
    PTE_PLAY.readResult = '';
    const wordHost = document.getElementById('ptePickWord');
    if (wordHost) wordHost.textContent = word;
    const resultHost = document.getElementById('ptePickResult');
    if (resultHost) resultHost.textContent = '';
  };
  document.addEventListener('selectionchange', capture);
  document.addEventListener('mouseup', capture);
  document.addEventListener('touchend', capture);
}
// A row in the mistake book pins one item at the top of its module.
function pteFocusPin(source, list) {
  const f = PTE_PLAY.focus;
  if (!f || f.source !== source) return null;
  return (list || []).find(item => item.id === f.id) || null;
}
function pteFocusNote(source) {
  const f = PTE_PLAY.focus;
  if (!f || f.source !== source) return '';
  return '<p class="pte-focus-note">来自错题本：这一题已经置顶。点「下一题 / 下一句 / 下一段」后回到正常顺序。</p>';
}
window.pteFocus = function (source, id) {
  if (!source || !id) return;
  // v49 auto-eval sources: one source per family, the id's prefix picks the module.
  if (source === 'write') source = String(id).indexOf('swt-') === 0 ? 'swt' : 'we';
  if (source === 'speak') source = String(id).indexOf('ra-') === 0 ? 'ra' : 'rs';
  if (['wfd', 'rs', 'ra', 'swt', 'we', 'spell', 'sgd'].indexOf(source) < 0) return;
  const st = pteState();
  st.mode = source;
  PTE_PLAY.focus = { source: source, id: String(id) };
  if (source === 'wfd') { st.wfdView = 'list'; st.wfdCat = '全部'; PTE_PLAY.wfdKey = ''; PTE_PLAY.revealed = false; PTE_PLAY.heard = ''; }
  if (source === 'rs') { st.rsView = 'list'; PTE_PLAY.rsKey = ''; }
  if (source === 'we') { const bag = PTELogic.ensureWe(st); bag.view = 'essay'; bag.essayId = String(id); }
  if (source === 'spell' && window.PTESpell && PTESpell.focus) PTESpell.focus(st, String(id));
  if (source === 'sgd' && window.PTESgd && PTESgd.focus) PTESgd.focus(st, String(id));
  save();
};
function pteWfdCurrent(st) {
  const order = slotOrder('wfd', pteWfdPool(), st.wfdOrd);
  return pteFocusPin('wfd', order) || order[PTE_PLAY.wfdIdx];
}

function pteLater(ms) {
  return new Promise(resolve => {
    let done = false;
    const rec = { t: null, finish(why) {
      if (done) return;
      done = true;
      if (rec.t) clearTimeout(rec.t);
      rec.t = null;
      const i = PTE_PLAY.pending.indexOf(rec);
      if (i >= 0) PTE_PLAY.pending.splice(i, 1);
      resolve(why);
    } };
    rec.t = setTimeout(() => rec.finish('time'), ms);
    PTE_PLAY.pending.push(rec);
  });
}
function pteClearPending() {
  const list = PTE_PLAY.pending.splice(0);
  list.forEach(rec => rec.finish('abort'));
}

function pteSilent() {
  if (PTE_PLAY.au) return PTE_PLAY.au;
  const sr = 8000, n = sr * 2, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); ws(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  ws(36, 'data'); v.setUint32(40, n * 2, true);
  const a = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
  a.loop = true; a.volume = 0.01; PTE_PLAY.au = a; return a;
}
async function pteLock() {
  try {
    if ('wakeLock' in navigator && !PTE_PLAY.lock) {
      PTE_PLAY.lock = await navigator.wakeLock.request('screen');
      PTE_PLAY.lock.addEventListener('release', () => { PTE_PLAY.lock = null; });
    }
  } catch (err) {}
}
function pteKeepAlive() {
  if (PTE_PLAY.keep) clearInterval(PTE_PLAY.keep);
  PTE_PLAY.keep = setInterval(() => {
    if (!PTE_PLAY.on || PTE_PLAY.paused || !window.speechSynthesis) return;
    try { if (speechSynthesis.paused) speechSynthesis.resume(); } catch (err) {}
  }, 8000);
}
document.addEventListener('visibilitychange', () => {
  if (PTE_PLAY.on && !PTE_PLAY.paused && document.visibilityState === 'visible') pteLock();
});

function pteClearMedia() {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.playbackState = 'none';
    ['play', 'pause', 'stop'].forEach(k => { try { navigator.mediaSession.setActionHandler(k, null); } catch (err) {} });
  } catch (err) {}
}
function pteMedia() {
  if (!('mediaSession' in navigator) || !PTE_PLAY.item) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: PTE_PLAY.item.text, artist: '题号 ' + PTE_PLAY.item.sourceNumber, album: pteState().set === 'rs' ? 'RS 复述' : 'WFD 听写' });
    navigator.mediaSession.playbackState = PTE_PLAY.on && !PTE_PLAY.paused ? 'playing' : 'paused';
    const map = { play: () => { if (!PTE_PLAY.on) pteStart(); else pteResume(); }, pause: () => ptePause(), stop: () => pteStop() };
    Object.keys(map).forEach(k => { try { navigator.mediaSession.setActionHandler(k, map[k]); } catch (err) {} });
  } catch (err) {}
}

function pteSpeakOnce(text, tok, immediate) {
  return new Promise(resolve => {
    if (tok !== PTE_PLAY.tok || !PTE_PLAY.on || PTE_PLAY.paused) { resolve(PTE_PLAY.paused ? 'paused' : 'stopped'); return; }
    const spoken = String(text || '').trim();
    const status = (typeof VoiceCheck !== 'undefined')
      ? VoiceCheck.status()
      : (('speechSynthesis' in window) ? { ok: true, lang: 'en-AU' } : { ok: false, reason: 'no-synth' });
    // No voice at all is a hard failure: say so once and stop the loop instead of
    // pretending the sentence was read and moving on.
    if (!spoken || !status.ok || !window.speechSynthesis || typeof SpeechSynthesisUtterance !== 'function') {
      PTE_PLAY.voiceError = spoken ? (status.reason || 'no-synth') : 'empty';
      if (typeof VoiceCheck !== 'undefined') VoiceCheck.notice(VoiceCheck.statusMessage(status));
      resolve('fatal');
      return;
    }
    const gen = ++PTE_PLAY.gen;
    let settled = false;
    const finish = why => { if (settled || gen !== PTE_PLAY.gen) return; settled = true; resolve(why); };
    const u = new SpeechSynthesisUtterance(spoken);
    u.lang = status.lang || 'en-AU';
    if (status.voice) u.voice = status.voice;
    u.rate = 0.92;
    PTE_PLAY.utt = u;
    u.onend = () => finish('end');
    u.onerror = event => {
      if (tok !== PTE_PLAY.tok || !PTE_PLAY.on) { finish('stopped'); return; }
      if (PTE_PLAY.paused) { finish('paused'); return; }
      const error = (event && event.error) || 'error';
      if (error === 'canceled' || error === 'interrupted') { finish('stopped'); return; }
      PTE_PLAY.voiceError = error;
      if (typeof VoiceCheck !== 'undefined') VoiceCheck.notice('⚠️ 朗读失败（' + error + '）。' + VoiceCheck.advice(status));
      finish('fatal');
    };
    const words = spoken.split(/\s+/).length;
    pteLater(Math.min(25000, 2200 + words * 450)).then(why => {
      if (why !== 'time' || settled) return;
      try { speechSynthesis.cancel(); } catch (err) {}
      finish('timeout');
    });
    const go = () => {
      if (settled || tok !== PTE_PLAY.tok || !PTE_PLAY.on) return finish('stopped');
      if (PTE_PLAY.paused) return finish('paused');
      try { if (speechSynthesis.paused) speechSynthesis.resume(); speechSynthesis.speak(u); }
      catch (err) { finish('fatal'); }
    };
    if (immediate) go();
    else {
      try { speechSynthesis.cancel(); } catch (err) {}
      pteLater(80).then(why => { if (why === 'time') go(); else finish('stopped'); });
    }
  });
}
async function pteSpeak(text, tok, immediate) {
  let imm = immediate;
  while (tok === PTE_PLAY.tok && PTE_PLAY.on) {
    if (PTE_PLAY.paused) {
      const hold = await pteWaitPause(tok);
      if (hold !== 'go') return 'stopped';
    }
    const why = await pteSpeakOnce(text, tok, imm);
    imm = false;
    if (why === 'paused') continue;
    if (why === 'fatal') { PTE_PLAY.on = false; return 'stopped'; }
    return why;
  }
  return 'stopped';
}
function pteWaitPause(tok) {
  return new Promise(resolve => {
    const tick = () => {
      if (tok !== PTE_PLAY.tok || !PTE_PLAY.on) return resolve('stop');
      if (!PTE_PLAY.paused) return resolve('go');
      pteLater(100).then(why => { if (why !== 'time') resolve('stop'); else tick(); });
    };
    tick();
  });
}
async function pteWait(ms, tok) {
  let left = ms;
  while (left > 0) {
    if (tok !== PTE_PLAY.tok || !PTE_PLAY.on) return false;
    if (PTE_PLAY.paused) {
      const hold = await pteWaitPause(tok);
      if (hold !== 'go') return false;
    }
    const slice = Math.min(100, left);
    const why = await pteLater(slice);
    if (why !== 'time') return false;
    if (tok !== PTE_PLAY.tok || !PTE_PLAY.on) return false;
    left -= slice;
  }
  return true;
}

function ptePaint() {
  const ov = $('pteOverlay');
  if (!ov) return;
  const item = PTE_PLAY.item;
  if (!PTE_PLAY.on || !item) { ov.hidden = true; return; }
  ov.hidden = false;
  const big = $('pteOvBig');
  big.textContent = item.text;
  big.style.fontSize = PTELogic.fontPx(item.text) + 'px';
  const kind = item.driveSet === 'rs' ? '周二 50 句' : '152 高频句';
  const cat = item.category ? ' · ' + item.category : '';
  $('pteOvMeta').textContent = kind + ' · 题号 ' + item.sourceNumber + cat + ' · ' + PTE_PLAY.place + '/' + PTE_PLAY.total;
  const reps = Math.max(PTE_PLAY.rep || 1, PTELogic.clampRep(pteState().rep));
  let label = '正在朗读';
  if (PTE_PLAY.paused) label = '已暂停';
  else if (PTE_PLAY.phase === 'gap') label = '请跟读';
  $('pteOvPhase').textContent = label + ' · 第 ' + PTE_PLAY.rep + ' / ' + reps + ' 遍';
  $('pteOvRep').textContent = PTELogic.clampRep(pteState().rep) + ' 遍';
  $('pteOvRepDown').disabled = pteState().rep <= PTELogic.PTE_REP_MIN;
  $('pteOvRepUp').disabled = pteState().rep >= PTELogic.PTE_REP_MAX;
  $('pteOvPause').textContent = PTE_PLAY.paused ? '继续' : '暂停';
  pteMedia();
}

function pteBumpRep(dir) {
  const st = pteState();
  st.rep = PTELogic.clampRep(st.rep + dir);
  save();
  const lab = $('pteRepVal');
  if (lab) lab.textContent = String(st.rep);
  const down = $('pteRepDown'), up = $('pteRepUp');
  if (down) down.disabled = st.rep <= PTELogic.PTE_REP_MIN;
  if (up) up.disabled = st.rep >= PTELogic.PTE_REP_MAX;
  if (PTE_PLAY.on) ptePaint();
}

async function pteLoop(tok) {
  let first = true;
  await PTELogic.runLoop({
    items() { return pteDriveItems(); },
    reps() { return pteState().rep; },
    pauseMs() { return PTELogic.PTE_PAUSE_MS; },
    stopped() { return tok !== PTE_PLAY.tok || !PTE_PLAY.on; },
    show(item, info) {
      PTE_PLAY.item = item;
      PTE_PLAY.rep = info.rep;
      PTE_PLAY.reps = info.reps;
      PTE_PLAY.place = info.index + 1;
      PTE_PLAY.total = info.total;
      PTE_PLAY.phase = info.phase;
      ptePaint();
    },
    speak(text) {
      const immediate = first;
      first = false;
      return pteSpeak(text, tok, immediate);
    },
    wait(ms) { return pteWait(ms, tok).then(ok => ok ? 'ok' : 'stopped'); }
  });
  if (tok === PTE_PLAY.tok) pteStop();
}

function pteStart() {
  if (PTE_PLAY.on || !pteDriveItems().length) return;
  if (typeof VoiceCheck !== 'undefined' && !VoiceCheck.englishOk()) {
    const status = VoiceCheck.status();
    PTE_PLAY.voiceError = status.reason || 'no-english';
    VoiceCheck.notice(VoiceCheck.statusMessage(status));
    pteRefresh(false);
    return;
  }
  if (typeof DV !== 'undefined' && DV.on && typeof dvPlay === 'function') dvPlay(false);
  if (window.studyStop) window.studyStop();
  if (typeof pickVoice === 'function') pickVoice();
  const st = pteState();
  st.mode = 'drive';
  save();
  PTE_PLAY.on = true;
  PTE_PLAY.paused = false;
  PTE_PLAY.phase = 'speak';
  PTE_PLAY.tok += 1;
  const tok = PTE_PLAY.tok;
  try { pteSilent().play().catch(() => {}); } catch (err) {}
  pteLock();
  pteKeepAlive();
  pteLoop(tok);
}
function ptePause() {
  if (!PTE_PLAY.on || PTE_PLAY.paused) return;
  PTE_PLAY.paused = true;
  try { speechSynthesis.cancel(); } catch (err) {}
  ptePaint();
}
function pteResume() {
  if (!PTE_PLAY.on || !PTE_PLAY.paused) return;
  PTE_PLAY.paused = false;
  pteLock();
  ptePaint();
}
function pteStop() {
  PTE_PLAY.on = false;
  PTE_PLAY.paused = false;
  PTE_PLAY.phase = 'idle';
  PTE_PLAY.tok += 1;
  PTE_PLAY.item = null;
  pteClearPending();
  PTE_PLAY.utt = null;
  try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (err) {}
  if (PTE_PLAY.keep) { clearInterval(PTE_PLAY.keep); PTE_PLAY.keep = null; }
  if (PTE_PLAY.au) { try { PTE_PLAY.au.pause(); } catch (err) {} }
  if (PTE_PLAY.lock) { const lk = PTE_PLAY.lock; PTE_PLAY.lock = null; lk.release().catch(() => {}); }
  const ov = $('pteOverlay');
  if (ov) ov.hidden = true;
  pteClearMedia();
  if ($('pteRoot')) pteOpen();
}
window.pteStop = pteStop;

function pteCatOptions(current) {
  const cats = PTELogic.categories(PTE);
  const opt = (v, n) => `<option value="${esc(v)}" ${v === current ? 'selected' : ''}>${esc(v)} (${n})</option>`;
  return opt('全部', PTE.length) + cats.map(c => opt(c, PTE.filter(item => item.category === c).length)).join('');
}
const PTE_NO_VOICE_TIP = '本机没有可用的英文语音，无法朗读。点「🔊 声音自检」查看原因和安装办法。';
function pteVoiceOff() { return typeof VoiceCheck !== 'undefined' && !VoiceCheck.englishOk(); }
function pteSayAttr() { return pteVoiceOff() ? ` disabled title="${PTE_NO_VOICE_TIP}"` : ''; }
function pteVoiceLine() {
  if (typeof VoiceCheck === 'undefined') return '';
  const status = VoiceCheck.status();
  const cls = status.ok ? 'pte-voice' : 'pte-voice bad';
  const failed = PTE_PLAY.voiceError ? ' 上次朗读失败：' + PTE_PLAY.voiceError + '。' : '';
  const hint = status.ok ? '' : ' 点「🔊 声音自检」查看原因和安装办法。';
  return `<p class="${cls}" id="pteVoiceStatus">${status.ok ? '🔊 ' : '⚠️ '}${esc(VoiceCheck.shortMessage(status) + failed + hint)}</p>`;
}
function pteModes(st) {
  const btn = (id, label) => `<button type="button" data-pte-act="mode" data-mode="${id}" class="${st.mode === id ? 'on' : ''}">${label}</button>`;
  return `<div class="pte-sub">${btn('wfd', 'WFD')}${btn('rs', 'RS')}${btn('read', '阅读')}${btn('we', 'WE')}${btn('sst', 'SST')}${btn('ra', 'RA')}${btn('di', 'DI')}${btn('swt', 'SWT')}${btn('sgd', 'SGD')}${btn('spell', '拼写')}${btn('drive', '开车')}${btn('mock', '模考')}<button type="button" class="pte-voice-btn" data-pte-act="voice-check">🔊 声音自检</button></div>${pteVoiceLine()}`;
}
function slotOrder(slot, items, ord) {
  const key = slot + '|' + ord + '|' + items.map(item => item.id).join('.');
  if (PTE_PLAY[slot + 'Key'] !== key) {
    PTE_PLAY[slot + 'Order'] = ord === 'num' ? PTELogic.byNumber(items) : PTELogic.shuffle(items, Math.random);
    PTE_PLAY[slot + 'Key'] = key;
    PTE_PLAY[slot + 'Idx'] = 0;
    PTE_PLAY.revealed = false;
    PTE_PLAY.heard = '';
  }
  const order = PTE_PLAY[slot + 'Order'];
  if (!order.length) PTE_PLAY[slot + 'Idx'] = 0;
  else if (PTE_PLAY[slot + 'Idx'] >= order.length) PTE_PLAY[slot + 'Idx'] = 0;
  return order;
}
function advance(slot) {
  const order = PTE_PLAY[slot + 'Order'] || [];
  PTE_PLAY.revealed = false;
  PTE_PLAY.heard = '';
  if (order.length && PTE_PLAY[slot + 'Idx'] + 1 >= order.length) {
    PTE_PLAY[slot + 'Key'] = '';
    PTE_PLAY[slot + 'Idx'] = 0;
  } else PTE_PLAY[slot + 'Idx'] += 1;
}
function bigLine(text) {
  return `<p class="pte-bigline" lang="en" style="font-size:${PTELogic.fontPx(text)}px">${esc(text)}</p>`;
}
function diffBlock(expected, heard) {
  const d = PTELogic.diffWords(expected, heard);
  const line = d.tokens.filter(t => t.t !== 'extra').map(t => {
    const cls = t.t === 'ok' ? 'wok' : (t.t === 'bad' ? 'wbad' : 'wmiss');
    const title = t.t === 'bad' ? ` title="你写成 ${esc(t.heard)}"` : '';
    return `<span class="${cls}"${title}>${esc(t.w)}</span>`;
  }).join(' ');
  const extras = d.tokens.filter(t => t.t === 'extra').map(t => esc(t.w)).join(' ');
  return `<p>重合 ${d.score}% · 绿色写对，红色漏写或写错，橙色多写</p><div class="pte-diff">${line}</div>${extras ? `<p class="wextra">多写了：${extras}</p>` : ''}`;
}
function readTypes() { return pteRead().types || []; }
function readArticles() { return pteRead().articles || []; }
function typeById(id) { return readTypes().find(t => t.id === id) || null; }
function vocabBank(scope) {
  const rows = [];
  readArticles().forEach(article => {
    if (scope && article.id !== scope) return;
    (article.vocab || []).forEach(word => rows.push({
      w: word.w, zh: word.zh, ex: word.ex || '', col: word.col || '',
      source: word.source || PTELogic.vocabSource(article),
      articleId: article.id, title: article.title || ''
    }));
  });
  return rows.filter(word => word.w && word.zh);
}
function lessonBits(list, kind) {
  return (list || []).map(item => `<div class="pte-lesson"><b lang="en">${esc(item.en || item.name || '')}</b> ${item.en ? `<button type="button" class="spk" data-say="${esc(item.en)}">🔊</button>` : ''}<div>${esc(item.zh || '')}</div>${item.col ? `<div>搭配：<span lang="en">${esc(item.col)}</span></div>` : ''}${kind === 'pattern' ? '<div>句型例句，不是阅读原文。</div>' : ''}${item.ex ? `<div lang="en">${esc(item.ex)} <button type="button" class="spk" data-say="${esc(item.ex)}">🔊</button></div>` : ''}</div>`).join('');
}
function lessonHtml(type) {
  if (!type) return '';
  const att = (type.attitudes || []).length ? `<h3>态度词</h3>${lessonBits(type.attitudes)}` : '';
  return `<p>${esc(type.blurb || '')}</p><h3>信号词</h3>${lessonBits(type.connectives)}${att}<h3>句型</h3>${lessonBits(type.patterns, 'pattern')}`;
}
function extraNote(article) {
  const n = article.note || '';
  if (!n || n === '—' || n === '双次转折类' || n === '单次转折类' || n === '并列对比类') return '';
  return n;
}
function pteFlow(id) {
  const st = pteState();
  if (!st.readFlow[id] || typeof st.readFlow[id] !== 'object' || Array.isArray(st.readFlow[id])) st.readFlow[id] = {};
  const note = st.readFlow[id];
  if (!note.steps || typeof note.steps !== 'object' || Array.isArray(note.steps)) note.steps = {};
  ['signals', 'synonyms', 'map', 'summary'].forEach(k => { if (typeof note[k] !== 'string') note[k] = ''; });
  return note;
}
const FLOW_STEPS = [[1, '计时做题', '3–5 分钟', 300], [2, '对答案，并标出错因', '3 分钟', 180], [3, '精读：圈信号词、生词和同义替换', '8–10 分钟', 600], [4, '画出结构', '3 分钟', 180], [5, '用英文写三句摘要', '2 分钟', 120], [6, '打卡：勾第一遍或第二遍', '', 0]];
function flowClock(sec) {
  const n = Math.max(0, sec || 0);
  return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
}
function flowStop() {
  if (PTE_PLAY.flowTick) clearInterval(PTE_PLAY.flowTick);
  PTE_PLAY.flowTick = null;
}
function paintFlow() {
  const el = $('pteFlowClock');
  if (!el) return;
  const step = FLOW_STEPS.find(s => s[0] === PTE_PLAY.flowStep);
  el.textContent = (step ? step[1] + ' ' : '') + flowClock(PTE_PLAY.flowLeft);
}
function flowStart(step) {
  const row = FLOW_STEPS.find(s => s[0] === step);
  if (!row || !row[3]) return;
  flowStop();
  PTE_PLAY.flowStep = step;
  PTE_PLAY.flowLeft = row[3];
  paintFlow();
  PTE_PLAY.flowTick = setInterval(() => {
    PTE_PLAY.flowLeft -= 1;
    if (PTE_PLAY.flowLeft <= 0) { PTE_PLAY.flowLeft = 0; flowStop(); }
    paintFlow();
  }, 1000);
}
function flowHtml(id) {
  const note = pteFlow(id);
  const steps = FLOW_STEPS.map(s => {
    const on = !!note.steps[s[0]];
    const time = s[3] ? `<button type="button" class="btn alt" data-pte-act="flow-go" data-step="${s[0]}">计时 ${esc(s[2])}</button>` : '';
    return `<div class="pte-lesson"><button type="button" class="btn ${on ? 'done' : 'alt'}" data-pte-act="flow-step" data-step="${s[0]}">${on ? '✓' : '○'} ${s[0]}. ${esc(s[1])}${s[2] ? '（' + esc(s[2]) + '）' : ''}</button>${time}</div>`;
  }).join('');
  const box = (key, label, ph) => `<label class="pte-lab">${label}</label><textarea class="pte-box" data-flow="${key}" placeholder="${ph}">${esc(note[key])}</textarea>`;
  const open = PTE_PLAY.flowTick || Object.keys(note.steps).length || note.signals || note.synonyms || note.map || note.summary;
  return `<details class="card" ${open ? 'open' : ''}><summary>精读步骤（可选，约 25–30 分钟）</summary><p class="pte-tip">词汇在上面。这里按你的做法：先计时做题，再标错因，然后记信号词、结构图和三句英文摘要。</p><p id="pteFlowClock" class="pte-clock">${esc(flowClock(PTE_PLAY.flowLeft))}</p><button type="button" class="btn alt" data-pte-act="flow-stop">停止计时</button>${steps}${box('signals', '信号词', '写下这篇里要记的信号词')}${box('synonyms', '同义替换', '例如 however = yet')}${box('map', '结构图', '用几行字写出结构')}${box('summary', '三句英文摘要', 'Write three English sentences.')}</details>`;
}
function passButtons(id) {
  const n = pteState().readPass[id] || 0;
  const one = n === 1 ? 'done' : 'alt';
  const two = n === 2 ? 'done' : 'alt';
  return `<button type="button" class="btn ${one} half" data-pte-act="pass" data-id="${esc(id)}" data-pass="1">${n === 1 ? '✓ 第一遍' : '第一遍'}</button><button type="button" class="btn ${two} half" data-pte-act="pass" data-id="${esc(id)}" data-pass="2">${n === 2 ? '✓ 第二遍' : '第二遍'}</button>`;
}
function errSelect(id) {
  const cur = pteState().readErr[id] || '';
  const opts = `<option value="">错误原因（可选）</option>` + PTELogic.READ_ERRORS.map(e => `<option value="${esc(e)}" ${e === cur ? 'selected' : ''}>${esc(e)}</option>`).join('');
  return `<label class="pte-lab">错因</label><select class="sel" data-err="${esc(id)}">${opts}</select>`;
}
function vocabHtml(article) {
  const src = PTELogic.vocabSource(article);
  const note = src === 'text' ? '<p class="pte-badge">文中词汇</p>' : '<p class="pte-badge">按题目预测 · 原文未提供，考试以真题为准</p>';
  const rows = (article.vocab || []).map(word => {
    const key = article.id + '|' + word.w;
    const known = !!pteState().vocabKnown[key];
    return `<div class="pte-lesson"><div class="pte-word" lang="en">${esc(word.w)} <button type="button" class="spk" data-say="${esc(word.w)}">🔊</button></div><div>${esc(word.zh || '')}</div><div>搭配：<span lang="en">${esc(word.col || '')}</span></div><div lang="en">${esc(word.ex || '')}${word.ex ? ` <button type="button" class="spk" data-say="${esc(word.ex)}">🔊</button>` : ''}</div><button type="button" class="btn ${known ? 'done' : 'alt'}" data-pte-act="known" data-key="${esc(key)}">${known ? '✓ 认识' : '标记认识'}</button></div>`;
  }).join('');
  return note + (rows || '<p>这篇还没有词表。</p>');
}

// WFD makeup drill: optional, and it never changes the default answer path. It
// lists exactly the words that were missed; each one has to be typed correctly,
// then the sentence is re-sat once.
function makeupState() {
  return PTE_PLAY.makeup || (PTE_PLAY.makeup = { words: [], typed: [], done: false });
}
function makeupPanel(item) {
  const misses = (typeof PTELogic !== 'undefined' && PTELogic.wfdMakeup)
    ? PTELogic.wfdMakeup(item.text, PTE_PLAY.heard || '')
    : [];
  const st = makeupState();
  const active = st.item === item.id && st.words.length;
  if (!active) {
    if (!misses.length) return '';
    return `<div class="card pte-makeup"><p class="pte-tip">漏了 ${misses.length} 个词。可以只补敲这几个词，再重考整句（可选）。</p><button type="button" class="btn alt" data-pte-act="makeup-start" data-id="${esc(item.id)}">补敲漏掉的 ${misses.length} 个词</button></div>`;
  }
  const next = st.words.find((word, i) => !st.typed[i]);
  if (!next) {
    return `<div class="card pte-makeup"><p class="pte-tip">${st.words.length} 个词都敲对了。现在重考整句一遍。</p><button type="button" class="btn" data-pte-act="makeup-resit" data-id="${esc(item.id)}">重考整句</button></div>`;
  }
  const progress = st.words.map((word, i) => (st.typed[i] ? `<span class="pte-ok">${esc(word)}</span>` : '<span class="pte-pending">…</span>')).join(' ');
  return `<div class="card pte-makeup"><p class="pte-tip">补敲第 ${st.typed.filter(Boolean).length + 1}/${st.words.length} 个词：${progress}</p><input id="pteMakeupWord" class="pte-box" placeholder="敲这个词" value=""><button type="button" class="btn" data-pte-act="makeup-check" data-id="${esc(item.id)}">对这一个词</button></div>`;
}
function viewWfd(st) {
  const order = slotOrder('wfd', pteWfdPool(), st.wfdOrd);
  const mini = `<div class="pte-mini"><button type="button" data-pte-act="wfd-view" data-view="dict" class="${st.wfdView !== 'list' ? 'on' : ''}">听写</button><button type="button" data-pte-act="wfd-view" data-view="list" class="${st.wfdView === 'list' ? 'on' : ''}">列表</button></div>`;
  const head = `${pteModes(st)}<div class="card"><b>WFD 听写</b><p>Write From Dictation，${PTE.length} 句。和 RS 复述分开练。先听再写，对答案后才出现大字。</p><p>已掌握 ${pteMemCount(pteWfdPool(), st.wfdMem)}/${pteWfdPool().length}</p><label class="pte-lab">分类</label><select id="pteCat" class="sel">${pteCatOptions(st.wfdCat)}</select><label class="pte-lab">顺序</label><select id="pteOrd" class="sel"><option value="rand" ${st.wfdOrd !== 'num' ? 'selected' : ''}>随机顺序</option><option value="num" ${st.wfdOrd === 'num' ? 'selected' : ''}>按题号</option></select>${st.wfdOrd === 'num' ? '' : '<button type="button" class="btn alt" data-pte-act="reshuffle">重新打乱</button>'}${mini}</div>`;
  if (st.wfdView === 'list') {
    const pin = pteFocusPin('wfd', order);
    const listOrder = pin ? [pin].concat(order.filter(row => row !== pin)) : order;
    return head + (pin ? pteFocusNote('wfd') : '') + listOrder.map(item => {
      const on = !!st.wfdMem[item.id];
      const hidden = !!PTE_PLAY.mask[item.id];
      const body = hidden ? '<div class="pte-hidden">句子已隐藏</div>' : `<p class="pte-sent" lang="en">${esc(item.text)}</p>`;
      return `<article class="card ${on ? 'is-mem' : ''}${pin === item ? ' is-focus' : ''}"><div class="pte-kicker">题号 ${item.sourceNumber} · ${esc(item.category)}</div>${body}<button type="button" class="btn alt half" data-pte-act="mask" data-id="${esc(item.id)}">${hidden ? '显示' : '隐藏'}</button><button type="button" class="btn alt half" data-pte-act="hear" data-id="${esc(item.id)}"${pteSayAttr()}>🔊 听</button><button type="button" class="btn ${on ? 'done' : 'alt'}" data-pte-act="mem" data-bag="wfd" data-id="${esc(item.id)}">${on ? '✓ 已掌握' : '标记已掌握'}</button></article>`;
    }).join('');
  }
  const pin = pteFocusPin('wfd', order);
  const item = pin || order[PTE_PLAY.wfdIdx];
  if (!item) return head + '<div class="card"><p>这个分类里没有句子。</p></div>';
  const on = !!st.wfdMem[item.id];
  const answer = PTE_PLAY.revealed ? `${bigLine(item.text)}${diffBlock(item.text, PTE_PLAY.heard)}${makeupPanel(item)}<button type="button" class="btn ${on ? 'done' : 'alt'}" data-pte-act="mem" data-bag="wfd" data-id="${esc(item.id)}">${on ? '✓ 已掌握' : '标记已掌握'}</button><button type="button" class="btn" data-pte-act="wfd-next">下一句</button>` : `<textarea id="pteHeard" class="pte-box" placeholder="在这里写下听到的句子"></textarea><button type="button" class="btn" data-pte-act="check">对答案</button>`;
  return head + (pin ? pteFocusNote('wfd') : '') + `<div class="card"><div class="pte-kicker">${pin ? '错题本定位' : '第 ' + (PTE_PLAY.wfdIdx + 1) + '/' + order.length} · 题号 ${item.sourceNumber} · ${esc(item.category)}</div><button type="button" class="btn" data-pte-act="play-wfd"${pteSayAttr()}>播放</button>${answer}</div>`;
}
function viewRs(st) {
  const list = pteRsList();
  const mini = `<div class="pte-mini"><button type="button" data-pte-act="rs-view" data-view="practice" class="${st.rsView === 'practice' ? 'on' : ''}">跟读</button><button type="button" data-pte-act="rs-view" data-view="exam" class="${st.rsView === 'exam' ? 'on' : ''}">考试模式（隐藏原文）</button><button type="button" data-pte-act="rs-view" data-view="list" class="${st.rsView === 'list' ? 'on' : ''}">列表</button></div>`;
  const head = `${pteModes(st)}<div class="card"><b>Repeat Sentence 复述</b><p>共 ${list.length} 句（周二预测 50 句 + 自制练习句）。跟读模式大字一直显示；考试模式和真考一样只听不看，复述完再揭晓原文对照。</p><p>已练习 ${pteMemCount(list, st.rsMem)}/${list.length}</p>${mini}</div>`;
  if (!list.length) return head + '<div class="card"><p>这套复述句子还没有载入。</p></div>';
  if (st.rsView === 'list') {
    const pin = pteFocusPin('rs', list);
    const numbered = PTELogic.byNumber(list);
    const listOrder = pin ? [pin].concat(numbered.filter(row => row !== pin)) : numbered;
    return head + (pin ? pteFocusNote('rs') : '') + listOrder.map(item => {
      const on = !!st.rsMem[item.id];
      return `<article class="card ${on ? 'is-mem' : ''}${pin === item ? ' is-focus' : ''}"><div class="pte-kicker">题号 ${esc(item.sourceNumber)}</div><p class="pte-sent" lang="en">${esc(item.text)}</p><button type="button" class="btn alt half" data-pte-act="hear" data-id="${esc(item.id)}"${pteSayAttr()}>🔊 听</button><button type="button" class="btn half ${on ? 'done' : 'alt'}" data-pte-act="mem" data-bag="rs" data-id="${esc(item.id)}">${on ? '✓ 已练习' : '未练习'}</button></article>`;
    }).join('');
  }
  const order = slotOrder('rs', list, 'rand');
  const rpin = pteFocusPin('rs', order);
  const item = rpin || order[PTE_PLAY.rsIdx];
  if (!item) return head;
  const on = !!st.rsMem[item.id];
  // v49: the browser's own recognition feeds a word-level comparison; when it is
  // missing the page degrades to listen + manual "已练习" instead of erroring.
  const recOk = typeof window.pteSpeakEvalSupported === 'function' && window.pteSpeakEvalSupported();
  const mic = recOk
    ? `<button type="button" class="btn alt" data-pte-act="rs-eval" data-id="${esc(item.id)}">🎤 自动评级</button>`
    : '<p class="pte-tip">此浏览器不支持自动评级（需要 Chrome / Edge 的语音识别）。可以先听原音跟读，再手动标「已练习」。</p>';
  const evalBox = typeof window.pteSpeakEvalHtml === 'function' ? `<div id="pteSpeakEval">${window.pteSpeakEvalHtml('rs', item.id)}</div>` : '';
  if (st.rsView === 'exam') {
    // Exam mode: audio only, exactly like the real test. The sentence stays
    // hidden until the learner reveals it after repeating aloud.
    const revealed = !!PTE_PLAY.rsRevealed;
    const body = revealed
      ? `${bigLine(item.text)}<p class="pte-tip">对照原文：漏了哪个词、语序对不对？自动评级分数只是浏览器识别的估算，不是 Pearson 官方评分。</p>`
      : '<div class="pte-hidden">🎧 原文已隐藏<br><small>先点播放听一遍，立刻大声复述，再点「揭晓原文」对照</small></div>';
    return head + (rpin ? pteFocusNote('rs') : '') + `<div class="card"><div class="pte-kicker">${rpin ? '错题本定位' : '第 ' + (PTE_PLAY.rsIdx + 1) + '/' + order.length} · 题号 ${esc(item.sourceNumber)} · 考试模式</div>${body}<button type="button" class="btn" data-pte-act="hear" data-id="${esc(item.id)}"${pteSayAttr()}>播放（只听一遍）</button>${mic}${revealed ? '' : '<button type="button" class="btn alt" data-pte-act="rs-reveal">揭晓原文</button>'}<button type="button" class="btn ${on ? 'done' : ''}" data-pte-act="mem" data-bag="rs" data-id="${esc(item.id)}">${on ? '✓ 已练习' : '未练习'}</button><button type="button" class="btn alt" data-pte-act="rs-next">下一句</button>${evalBox}</div>`;
  }
  return head + (rpin ? pteFocusNote('rs') : '') + `<div class="card"><div class="pte-kicker">${rpin ? '错题本定位' : '第 ' + (PTE_PLAY.rsIdx + 1) + '/' + order.length} · 题号 ${esc(item.sourceNumber)}</div>${bigLine(item.text)}<button type="button" class="btn" data-pte-act="hear" data-id="${esc(item.id)}"${pteSayAttr()}>播放</button>${mic}<button type="button" class="btn ${on ? 'done' : ''}" data-pte-act="mem" data-bag="rs" data-id="${esc(item.id)}">${on ? '✓ 已练习' : '未练习'}</button><button type="button" class="btn alt" data-pte-act="rs-next">下一句</button>${evalBox}</div>`;
}
function articleCard(article) {
  const type = typeById(article.type);
  const src = PTELogic.vocabSource(article) === 'text' ? '有原文' : '按题目预测';
  const n = pteState().readPass[article.id] || 0;
  const note = extraNote(article);
  return `<article class="card"><button type="button" class="btn alt" data-pte-act="open" data-id="${esc(article.id)}">${esc(article.title || '未命名')}</button><div class="pte-kicker">题号 ${esc(article.no || article.sourceNumber || '')} · ${esc(type ? type.name : '')} · ${src}${n ? ' · 第 ' + n + ' 遍' : ''}${note ? ' · ' + esc(note) : ''}</div>${passButtons(article.id)}${errSelect(article.id)}</article>`;
}
function viewRead(st) {
  const types = st.readType === '全部' ? readTypes() : readTypes().filter(t => t.id === st.readType);
  const articles = readArticles();
  const filter = `<label class="pte-lab">题型</label><select id="pteReadType" class="sel"><option value="全部" ${st.readType === '全部' ? 'selected' : ''}>全部题型</option>${readTypes().map(t => `<option value="${t.id}" ${st.readType === t.id ? 'selected' : ''}>${esc(t.name)} (${articles.filter(a => a.type === t.id).length})</option>`).join('')}</select>`;
  const decks = vocabBank().length ? `<button type="button" class="btn" data-pte-act="deck" data-scope="all" data-kind="card">抽认全部词汇</button><button type="button" class="btn alt" data-pte-act="deck" data-scope="all" data-kind="quiz">小测全部词汇</button>` : '';
  const groups = types.map(type => {
    const items = articles.filter(a => a.type === type.id).map(articleCard).join('');
    return `<h3 class="pte-group">${esc(type.name)}（${articles.filter(a => a.type === type.id).length}）</h3><p>${esc(type.blurb || '')}</p><details class="pte-ref"><summary>本类信号词和句型</summary>${lessonHtml(type)}</details>${items}`;
  }).join('');
  return `${pteModes(st)}<div class="card"><b>阅读词汇</b><p>${articles.length ? '共 ' + articles.length + ' 篇。' : ''}重点是考试里会再见到的词：英文、中文、例句和搭配。没有原文的词标成按题目预测。信号词和句型按题型讲解。每篇可以勾第一遍或第二遍。</p>${filter}${decks}</div>${groups}`;
}
function viewArticle(st) {
  bindReadSelection();
  const article = readArticles().find(a => a.id === PTE_PLAY.readId);
  if (!article) { PTE_PLAY.readId = ''; return viewRead(st); }
  const type = typeById(article.type);
  const bank = (article.vocab || []).length;
  const picked = PTE_PLAY.readPicked || '';
  const result = PTE_PLAY.readResult || '';
  const pickBar = article.text ? `<div class="card" id="ptePickCard"><h3>收生词</h3><p class="pte-tip">在原文里选中一个英文词（最多三个词），下面会自动显示你选中的词；再点按钮收进错题本。收进来的是「生词」，不算错题，第一次复习是明天。错题本里单独显示「阅读收词」。</p><p class="pte-tip">已选：<b id="ptePickWord">${picked ? esc(picked) : '（还没选中）'}</b></p><button type="button" class="btn" data-pte-act="read-pick" data-id="${esc(article.id)}">收进错题本</button>${result ? `<p class="pte-tip" id="ptePickResult">${esc(result)}</p>` : '<p class="pte-tip" id="ptePickResult"></p>'}</div>` : '';
  const passage = article.text ? `<div class="card"><h3>原文</h3><p lang="en">${esc(article.text)}</p></div>` : '';
  const decks = bank ? `<button type="button" class="btn" data-pte-act="deck" data-scope="${esc(article.id)}" data-kind="card">抽认这篇的词</button><button type="button" class="btn alt" data-pte-act="deck" data-scope="${esc(article.id)}" data-kind="quiz">小测这篇的词</button>` : '';
  const note = extraNote(article);
  return `${pteModes(st)}<button type="button" class="btn alt" data-pte-act="back">返回篇目</button><div class="card"><div class="pte-kicker">${esc(type ? type.name : '')} · 题号 ${esc(article.no || article.sourceNumber || '')}${note ? ' · ' + esc(note) : ''}</div><h2>${esc(article.title || '')}</h2>${passButtons(article.id)}${errSelect(article.id)}</div>${passage}${pickBar}<div class="card"><h3>词汇</h3>${vocabHtml(article)}${decks}</div><div class="card"><h3>${esc(type ? type.name : '这一类')}的信号词和句型</h3>${lessonHtml(type)}</div>${flowHtml(article.id)}`;
}
function viewDeck(st) {
  const cards = PTE_PLAY.cards || [];
  if (!cards.length) return `${pteModes(st)}<div class="card"><p>还没有可以抽的词。</p><button type="button" class="btn alt" data-pte-act="back">返回</button></div>`;
  if (PTE_PLAY.cardIdx >= cards.length) PTE_PLAY.cardIdx = 0;
  const card = cards[PTE_PLAY.cardIdx];
  const key = card.articleId + '|' + card.w;
  const known = !!st.vocabKnown[key];
  const src = card.source === 'text' ? '文中词汇' : '按题目预测';
  let body;
  if (PTE_PLAY.cardMode === 'quiz') {
    if (!PTE_PLAY.quiz || PTE_PLAY.quiz.w !== card.w) {
      PTE_PLAY.quiz = { w: card.w, opts: PTELogic.quizChoices(card, cards, Math.random) };
      PTE_PLAY.quizPicked = '';
    }
    const picked = PTE_PLAY.quizPicked;
    const opts = PTE_PLAY.quiz.opts.map(opt => {
      let cls = 'opt';
      if (picked) cls += opt.zh === card.zh ? ' ok' : (opt.zh === picked ? ' bad' : '');
      return `<button type="button" class="${cls}" data-pte-act="pick" data-zh="${esc(opt.zh)}" ${picked ? 'disabled' : ''}>${esc(opt.zh)}</button>`;
    }).join('');
    const extra = picked ? `<p lang="en">${esc(card.ex || '')}</p><p>搭配：<span lang="en">${esc(card.col || '')}</span></p><button type="button" class="btn" data-pte-act="card-next">下一张</button>` : '';
    body = `<div class="pte-word" lang="en">${esc(card.w)} <button type="button" class="spk" data-say="${esc(card.w)}">🔊</button></div><p>选中文意思</p>${opts}${extra}`;
  } else {
    const back = PTE_PLAY.flip ? `<div>${esc(card.zh)}</div><div>搭配：<span lang="en">${esc(card.col || '')}</span></div><div lang="en">${esc(card.ex || '')}${card.ex ? ` <button type="button" class="spk" data-say="${esc(card.ex)}">🔊</button>` : ''}</div>` : '<p>先回忆中文意思。</p>';
    body = `<div class="pte-word" lang="en">${esc(card.w)} <button type="button" class="spk" data-say="${esc(card.w)}">🔊</button></div>${back}<button type="button" class="btn" data-pte-act="flip">${PTE_PLAY.flip ? '隐藏' : '显示'}</button><button type="button" class="btn ${known ? 'done' : 'alt'}" data-pte-act="known" data-key="${esc(key)}">${known ? '✓ 认识' : '标记认识'}</button><button type="button" class="btn alt" data-pte-act="card-next">下一张</button>`;
  }
  return `${pteModes(st)}<button type="button" class="btn alt" data-pte-act="back">返回</button><div class="card"><small>${PTE_PLAY.cardIdx + 1}/${cards.length} · ${esc(card.title)} · ${src} · 随机顺序</small>${body}</div>`;
}
function viewDrive(st) {
  const rs = pteRsList();
  const items = pteDriveItems();
  const min = PTELogic.PTE_REP_MIN, max = PTELogic.PTE_REP_MAX;
  const cat = st.set === 'wfd' ? `<label class="pte-lab">WFD 分类</label><select id="pteCat" class="sel">${pteCatOptions(st.wfdCat)}</select>` : '';
  const canStart = items.length && !pteVoiceOff();
  return `${pteModes(st)}<p class="pte-warn">开始后不用操作。正在读的英文会全屏大字显示。</p><label class="pte-lab">播放哪一套</label><select id="pteSet" class="sel"><option value="wfd" ${st.set === 'wfd' ? 'selected' : ''}>152 高频句（${PTE.length}）</option><option value="rs" ${st.set === 'rs' ? 'selected' : ''}>周二 50 句（${rs.length}）</option><option value="both" ${st.set === 'both' ? 'selected' : ''}>两套都播（${PTE.length + rs.length}）</option></select>${cat}<p class="pte-tip">默认只播一套。选「两套都播」才会放进同一轮，并且每轮重新打乱。</p><div class="pte-reps"><span>每句遍数</span><button type="button" id="pteRepDown" data-pte-act="rep" data-dir="-1" ${st.rep <= min ? 'disabled' : ''} aria-label="减少遍数">−</button><b id="pteRepVal">${st.rep}</b><button type="button" id="pteRepUp" data-pte-act="rep" data-dir="1" ${st.rep >= max ? 'disabled' : ''} aria-label="增加遍数">+</button></div><button type="button" class="btn pte-start" data-pte-act="start" ${canStart ? '' : 'disabled'}${pteVoiceOff() ? ` title="${PTE_NO_VOICE_TIP}"` : ''}>开始播放</button><p class="pte-tip">每句至少 ${min} 遍，可以加到 ${max} 遍。每遍之间停约 3 秒。随机顺序，这一轮完了会重新打乱。请保持屏幕亮着。锁屏或切到后台时，语音可能会停。</p>`;
}
function pteView() {
  const st = pteState();
  if (st.mode === 'spell' && window.pteSpellView) return window.pteSpellView(st);
  if (st.mode === 'sgd' && window.pteSgdView) return window.pteSgdView(st);
  if (st.mode === 'drive') return viewDrive(st);
  if (st.mode === 'rs') return viewRs(st);
  if (st.mode === 'read') {
    if (PTE_PLAY.deck) return viewDeck(st);
    if (PTE_PLAY.readId) return viewArticle(st);
    return viewRead(st);
  }
  if (st.mode === 'we' && window.pteWeView) return window.pteWeView(st);
  if (st.mode === 'sst' && window.pteSstView) return window.pteSstView(st);
  if (st.mode === 'ra' && window.pteRaView) return window.pteRaView(st);
  if (st.mode === 'di' && window.pteDiView) return window.pteDiView(st);
  if (st.mode === 'swt' && window.pteSwtView) return window.pteSwtView(st);
  if (st.mode === 'mock' && window.pteMockView) return window.pteMockView(st);
  return viewWfd(st);
}
function pteOpen() {
  const root = $('tab-pte');
  if (!root) return;
  const st = pteState();
  root.innerHTML = `<div id="pteRoot" class="${st.mode === 'drive' ? 'pte-dark' : ''}">${pteView()}</div>`;
  if (typeof VoiceCheck !== 'undefined') VoiceCheck.rescan(root);
}
window.pteOpen = pteOpen;
if (typeof VoiceCheck !== 'undefined') {
  VoiceCheck.onChange(() => {
    if (!PTE_PLAY.on && $('tab-pte') && !$('tab-pte').hidden) pteRefresh(true);
  });
}
function pteRefresh(keep) {
  const y = keep ? window.scrollY : 0;
  pteOpen();
  window.scrollTo(0, y);
}
function onPteClick(e) {
  const b = e.target.closest('[data-pte-act]');
  if (!b || !$('tab-pte').contains(b)) return;
  const act = b.dataset.pteAct;
  const st = pteState();
  if (act === 'mode') {
    flowStop();
    const m = b.dataset.mode;
    st.mode = (m === 'rs' || m === 'read' || m === 'drive' || m === 'we' || m === 'sst' || m === 'ra' || m === 'di' || m === 'swt' || m === 'spell' || m === 'sgd' || m === 'mock') ? m : 'wfd';
    if (window.pteSpeakStop) window.pteSpeakStop();
    if (m !== 'mock' && window.pteMockStop) window.pteMockStop();
    if (m !== 'we' && window.pteWeStop) window.pteWeStop();
    if (m !== 'sst' && window.pteSstStop) window.pteSstStop();
    if (m !== 'read') PTE_PLAY.deck = null;
    if (PTE_PLAY.focus && PTE_PLAY.focus.source !== st.mode) PTE_PLAY.focus = null;
    save();
    pteRefresh(false);
    return;
  }
  // The spelling drills own their buttons; their click switch is wired below.
  if (act === 'start') { pteStart(); return; }
  if (act === 'voice-check') {
    if (typeof VoiceCheck === 'undefined') return;
    b.disabled = true;
    PTE_PLAY.voiceError = '';
    VoiceCheck.check().then(() => { if ($('tab-pte') && !$('tab-pte').hidden) pteRefresh(true); });
    return;
  }
  if (act === 'rep') { pteBumpRep(Number(b.dataset.dir) || 0); return; }
  if (act === 'wfd-view') { st.wfdView = b.dataset.view === 'list' ? 'list' : 'dict'; save(); pteRefresh(false); return; }
  if (act === 'rs-view') { st.rsView = b.dataset.view === 'list' ? 'list' : (b.dataset.view === 'exam' ? 'exam' : 'practice'); PTE_PLAY.rsRevealed = false; save(); pteRefresh(false); return; }
  if (act === 'rs-reveal') { PTE_PLAY.rsRevealed = true; pteRefresh(true); return; }
  if (act === 'reshuffle') { PTE_PLAY.focus = null; PTE_PLAY.wfdKey = ''; PTE_PLAY.rsKey = ''; PTE_PLAY.revealed = false; PTE_PLAY.heard = ''; pteRefresh(false); return; }
  if (act === 'play-wfd') {
    const item = pteWfdCurrent(st);
    if (item && typeof say === 'function') say(item.text);
    return;
  }
  if (act === 'check') {
    PTE_PLAY.heard = ($('pteHeard') && $('pteHeard').value) || '';
    PTE_PLAY.makeup = null;
    PTE_PLAY.revealed = true;
    const item = pteWfdCurrent(st);
    if (item) {
      const diff = PTELogic.diffWords(item.text, PTE_PLAY.heard);
      st.wfdTry[item.id] = diff.score;
      // Any missing / extra / wrong word is a miss; only a clean diff is a good answer.
      const clean = diff.tokens.every(token => token.t === 'ok');
      pteMark('wfd', item.id, !clean);
      save();
    }
    pteRefresh(true);
    return;
  }
  if (act === 'makeup-start') {
    const item = pteWfdCurrent(st);
    if (!item) return;
    const words = (typeof PTELogic !== 'undefined' && PTELogic.wfdMakeup) ? PTELogic.wfdMakeup(item.text, PTE_PLAY.heard || '') : [];
    PTE_PLAY.makeup = { item: item.id, words: words, typed: words.map(() => false) };
    pteRefresh(true);
    return;
  }
  if (act === 'makeup-check') {
    const item = pteWfdCurrent(st);
    const mk = PTE_PLAY.makeup;
    if (!item || !mk || !mk.words.length || typeof PTELogic === 'undefined' || !PTELogic.wfdWordOk) return;
    const box = $('pteMakeupWord');
    const index = mk.typed.findIndex(done => !done);
    if (index < 0) return;
    if (PTELogic.wfdWordOk(mk.words[index], box ? box.value : '')) {
      mk.typed[index] = true;
      if (mk.typed.every(Boolean) && typeof StudyPlan !== 'undefined' && StudyPlan.missAnnotate && typeof S !== 'undefined') {
        StudyPlan.missAnnotate(S, StudyPlan.missKey('wfd', item.id), '补敲完成');
        save();
      }
    }
    pteRefresh(true);
    return;
  }
  if (act === 'makeup-resit') {
    PTE_PLAY.makeup = null;
    PTE_PLAY.heard = '';
    PTE_PLAY.revealed = false;
    pteRefresh(true);
    return;
  }
  if (act === 'wfd-next') { PTE_PLAY.focus = null; PTE_PLAY.makeup = null; advance('wfd'); pteRefresh(true); return; }
  if (act === 'rs-next') { PTE_PLAY.focus = null; PTE_PLAY.rsRevealed = false; advance('rs'); pteRefresh(true); return; }
  if (act === 'mask') { PTE_PLAY.mask[b.dataset.id] = !PTE_PLAY.mask[b.dataset.id]; pteRefresh(true); return; }
  if (act === 'open') { PTE_PLAY.readId = b.dataset.id; PTE_PLAY.deck = null; PTE_PLAY.readPicked = ''; PTE_PLAY.readResult = ''; bindReadSelection(); pteRefresh(false); return; }
  if (act === 'back') { flowStop(); PTE_PLAY.readId = ''; PTE_PLAY.deck = null; PTE_PLAY.readPicked = ''; PTE_PLAY.readResult = ''; pteRefresh(false); return; }
  // Reading pick: the selection is a new word, never a wrong answer, so it goes
  // through missCollect (n = 0) instead of missRecord. The click itself collapses
  // the selection on desktop and mobile, so the word is captured continuously by
  // bindReadSelection() before the click and only submitted here.
  if (act === 'read-pick') {
    const id = b.dataset.id || PTE_PLAY.readId;
    const article = readArticles().find(a => a.id === id);
    const word = PTE_PLAY.readPicked || currentPick();
    const setResult = (text, pickedNow) => {
      PTE_PLAY.readResult = text;
      PTE_PLAY.readPicked = pickedNow;
      const wordHost = document.getElementById('ptePickWord');
      const resultHost = document.getElementById('ptePickResult');
      if (wordHost) wordHost.textContent = pickedNow || '（还没选中）';
      if (resultHost) resultHost.textContent = text;
    };
    if (!word) {
      setResult('没选中英文词：先在原文里选中一个单词（最多三个）再点。', '');
      return;
    }
    if (typeof StudyPlan === 'undefined' || !StudyPlan.missCollect || typeof S === 'undefined') {
      setResult('错题本不可用，这次没有记下。', word);
      return;
    }
    const res = StudyPlan.missCollect(S, StudyPlan.missKey('read', word), StudyPlan.localDate(new Date()), {
      why: '阅读收词：' + (article ? (article.title || '') : '')
    });
    if (res && !res.existed) save();
    if (!res) setResult('没记下：这次收词没有成功。', word);
    else if (res.existed && res.cross) setResult(`「${word}」已在错题本里（来源「${StudyPlan.MISS_LABEL[res.source] || res.source}」），不重复添加。`, word);
    else if (res.existed) setResult(`「${word}」已在错题本里，不重复添加。`, word);
    else setResult(`已收：「${word}」，明天第一次复习。`, word);
    return;
  }
  if (act === 'flow-go') { flowStart(Number(b.dataset.step)); return; }
  if (act === 'flow-stop') { flowStop(); PTE_PLAY.flowLeft = 0; paintFlow(); return; }
  if (act === 'flow-step' && PTE_PLAY.readId) {
    const note = pteFlow(PTE_PLAY.readId);
    const step = String(b.dataset.step);
    if (note.steps[step]) delete note.steps[step];
    else note.steps[step] = 1;
    save();
    pteRefresh(true);
    return;
  }
  if (act === 'pass') {
    const n = Number(b.dataset.pass);
    const id = b.dataset.id;
    st.readPass[id] = st.readPass[id] === n ? 0 : n;
    if (!st.readPass[id]) delete st.readPass[id];
    save();
    pteRefresh(true);
    return;
  }
  if (act === 'deck') {
    const scope = b.dataset.scope || 'all';
    PTE_PLAY.deck = scope;
    PTE_PLAY.cardMode = b.dataset.kind === 'quiz' ? 'quiz' : 'card';
    PTE_PLAY.cards = PTELogic.shuffle(vocabBank(scope === 'all' ? '' : scope), Math.random);
    PTE_PLAY.cardIdx = 0;
    PTE_PLAY.flip = false;
    PTE_PLAY.quiz = null;
    PTE_PLAY.quizPicked = '';
    pteRefresh(false);
    return;
  }
  if (act === 'flip') { PTE_PLAY.flip = !PTE_PLAY.flip; pteRefresh(true); return; }
  if (act === 'card-next') {
    PTE_PLAY.cardIdx += 1;
    PTE_PLAY.flip = false;
    PTE_PLAY.quiz = null;
    PTE_PLAY.quizPicked = '';
    if (PTE_PLAY.cardIdx >= PTE_PLAY.cards.length) {
      PTE_PLAY.cards = PTELogic.shuffle(PTE_PLAY.cards, Math.random);
      PTE_PLAY.cardIdx = 0;
    }
    pteRefresh(true);
    return;
  }
  if (act === 'pick') { if (!PTE_PLAY.quizPicked) PTE_PLAY.quizPicked = b.dataset.zh; pteRefresh(true); return; }
  if (act === 'known') {
    const key = b.dataset.key;
    if (st.vocabKnown[key]) delete st.vocabKnown[key];
    else st.vocabKnown[key] = 1;
    save();
    pteRefresh(true);
    return;
  }
  const item = pteById(b.dataset.id);
  if (!item) return;
  if (act === 'hear') {
    if (PTE_PLAY.on) pteStop();
    if (typeof say === 'function') say(item.text);
    return;
  }
  if (act === 'mic') {
    if (typeof rec === 'function') rec(item.text, b.parentElement, score => {
      // RS has no self-rating rows: a low recognition score is the failure.
      if (typeof score === 'number') { pteMark('rs', item.id, score < PTE_RS_GOOD_SCORE); save(); }
    });
    return;
  }
  if (act === 'rs-eval') {
    if (typeof window.pteRsEval === 'function') window.pteRsEval(item, b);
    return;
  }
  if (act === 'mem') {
    const bag = b.dataset.bag === 'rs' ? st.rsMem : st.wfdMem;
    if (bag[item.id]) delete bag[item.id];
    else bag[item.id] = 1;
    save();
    pteRefresh(true);
  }
}
function onPteChange(e) {
  const st = pteState();
  if (e.target.id === 'pteCat') { st.wfdCat = e.target.value; PTE_PLAY.wfdKey = ''; save(); pteRefresh(false); }
  else if (e.target.id === 'pteOrd') { st.wfdOrd = e.target.value === 'num' ? 'num' : 'rand'; PTE_PLAY.wfdKey = ''; save(); pteRefresh(false); }
  else if (e.target.id === 'pteSet') { st.set = e.target.value === 'rs' || e.target.value === 'both' ? e.target.value : 'wfd'; save(); pteRefresh(false); }
  else if (e.target.id === 'pteReadType') { st.readType = e.target.value; save(); pteRefresh(false); }
  else if (e.target.dataset && e.target.dataset.err) {
    const id = e.target.dataset.err;
    if (e.target.value) st.readErr[id] = e.target.value;
    else delete st.readErr[id];
    save();
  }
}
$('tab-pte').addEventListener('input', e => {
  if (!e.target.dataset || !e.target.dataset.flow || !PTE_PLAY.readId) return;
  pteFlow(PTE_PLAY.readId)[e.target.dataset.flow] = e.target.value;
  save();
});
$('tab-pte').addEventListener('click', onPteClick);
// The spelling drills use their own data-spell-act switch, so they get their own
// click entry point while the mode button keeps the shared data-pte-act="mode".
$('tab-pte').addEventListener('click', e => {
  const b = e.target.closest('[data-spell-act]');
  if (!b || !window.PTESpell || !PTESpell.click) return;
  PTESpell.click(b.dataset.spellAct, b);
});
// SGD has a third switch (data-sgd-act) for its template and self-check buttons.
$('tab-pte').addEventListener('click', e => {
  const b = e.target.closest('[data-sgd-act]');
  if (!b || !window.PTESgd || !PTESgd.click) return;
  PTESgd.click(b.dataset.sgdAct, b);
});
$('tab-pte').addEventListener('change', onPteChange);
$('pteOvPause').addEventListener('click', () => { if (!PTE_PLAY.on) return; if (PTE_PLAY.paused) pteResume(); else ptePause(); });
$('pteOvStop').addEventListener('click', () => pteStop());
$('pteOvRepDown').addEventListener('click', () => pteBumpRep(-1));
$('pteOvRepUp').addEventListener('click', () => pteBumpRep(1));

