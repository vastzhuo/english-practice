// My Words tab: daily flashcards, phone-side add/export, and MP3 Driving Mode.
(function () {
  const MW = {
    bank: [],
    words: [],
    manifest: null,
    state: MyWords.loadState(),
    queue: [],
    i: 0,
    revealed: false,
    ready: null,
    drive: {
      on: false,
      playlist: [],
      starts: [],
      url: null,
      idx: 0,
      building: false
    }
  };

  const player = () => document.getElementById('mwPlayer');
  const driveAudio = () => document.getElementById('mwDrivePlayer');

  function persist() { MyWords.saveState(MW.state); }

  function refreshWords() {
    MW.words = MyWords.merge(MW.bank, MW.state.extra);
    MW.queue = MyWords.todayQueue(MW.words, MW.state, TK);
    if (MW.i >= MW.queue.length) MW.i = 0;
  }

  async function loadBank() {
    if (MW.ready) return MW.ready;
    MW.ready = (async () => {
      try {
        const res = await fetch('data/my-words.json', { cache: 'no-cache' });
        MW.bank = res.ok ? await res.json() : [];
      } catch (e) { MW.bank = []; }
      try {
        const res = await fetch('data/my-words-audio.json', { cache: 'no-cache' });
        MW.manifest = res.ok ? await res.json() : { clips: {}, letters: {}, silence: {} };
      } catch (e) { MW.manifest = { clips: {}, letters: {}, silence: {} }; }
      refreshWords();
    })();
    return MW.ready;
  }

  function clipOf(w, kind) {
    const clip = MW.manifest && MW.manifest.clips && MW.manifest.clips[w.id];
    return clip && clip[kind];
  }

  function playSrc(src) {
    const au = player();
    if (!au || !src) return Promise.resolve();
    au.pause();
    au.src = src;
    return au.play().catch(() => {});
  }

  function speakFallback(text, zh) {
    if (!('speechSynthesis' in window) || !text) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = zh ? 'zh-CN' : 'en-AU';
    speechSynthesis.speak(u);
  }

  function hear(w, kind) {
    const src = clipOf(w, kind || 'en');
    if (src) return playSrc(src);
    speakFallback(kind === 'zh' ? w.zh : kind === 'ex' ? (w.example || w.word) : w.word, kind === 'zh');
  }

  function download(name, text, type) {
    const blob = new Blob([text], { type: type || 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function exportAll() {
    const rows = MW.words.map(w => {
      const row = { word: w.word, pos: w.pos || '', zh: w.zh || '', added: w.added };
      if (w.example) row.example = w.example;
      return row;
    });
    download('my-words-export.json', JSON.stringify(rows, null, 2) + '\n');
  }

  function exportLocal() {
    download('my-words-local.json', JSON.stringify(MW.state.extra, null, 2) + '\n');
  }

  function addFromBox() {
    const box = document.getElementById('mwPaste');
    const added = MyWords.parsePaste(box ? box.value : '', TK);
    if (!added.length) {
      const note = document.getElementById('mwAddNote');
      if (note) note.textContent = '没有读到新词。每行一个，例如：strict adj. 严格的';
      return;
    }
    const have = new Set(MW.words.map(w => w.id));
    let n = 0;
    added.forEach(item => {
      if (have.has(item.id)) return;
      MW.state.extra.push(item);
      have.add(item.id);
      n++;
    });
    persist();
    refreshWords();
    myWords();
    const note = document.getElementById('mwAddNote');
    if (note) note.textContent = n ? ('已加入 ' + n + ' 个词。开车朗读要等这些词写进 data/my-words.json 并生成音频。') : '这些词已经在列表里了。';
  }

  function current() { return MW.queue[MW.i]; }

  function mark(know) {
    const w = current();
    if (!w) return;
    MyWords.rate(MW.state, w.id, know, TK);
    persist();
    if (!know) MW.queue.push(w);
    MW.i += 1;
    MW.revealed = false;
    if (MW.i >= MW.queue.length) {
      refreshWords();
      MW.i = 0;
    }
    myWords();
  }

  function myWords() {
    const el = document.getElementById('tab-mywords');
    if (!el) return;
    const total = MW.words.length;
    const left = Math.max(0, MW.queue.length - MW.i);
    const w = current();
    const done = !w;
    const reviewed = MW.state.reviewed[TK] || 0;
    let card = '';
    if (done) {
      card = `<div class="card mw-card"><b>今天的生词复习完成</b><p class="mw-note">共 ${total} 个词 · 今日已标记 ${reviewed} 次。到期的词明天还会再来。</p>
        <button class="btn" id="mwAgain">再练一遍到期词</button></div>`;
    } else {
      card = `<div class="card mw-card">
        <small>${MW.i + 1} / ${MW.queue.length} · 今日新词和到期词</small>
        <div class="word mw-word">${esc(w.word)} <button class="spk" id="mwHear" type="button" aria-label="播放读音">🔊</button></div>
        ${w.pos ? `<div class="mw-pos">${esc(w.pos)}</div>` : ''}
        ${MW.revealed ? `<div class="mean">${esc(w.zh || '（还没有中文）')}</div>
          ${w.example ? `<div class="ex" lang="en">${esc(w.example)} <button class="spk" id="mwHearEx" type="button">🔊</button></div>` : ''}
          <button class="btn alt" id="mwHearZh" type="button">🔊 中文</button>`
        : `<button class="btn alt" id="mwReveal" type="button">显示中文和例句</button>`}
        <div class="mw-rate">
          <button class="btn mw-know" id="mwKnow" type="button">认识</button>
          <button class="btn alt mw-dont" id="mwDont" type="button">不认识</button>
        </div>
      </div>`;
    }
    el.innerHTML = `<div class="card">
        <b>我的生词</b>
        <p class="mw-note">每天手写的新词。先看英文，点喇叭听读音，再显示中文。开车请用下面的开车模式，锁屏也能继续播。</p>
        <div class="stats"><div class="stat"><b>${left}</b>今日待复习</div><div class="stat"><b>${total}</b>词库总数</div></div>
        <button class="btn study-go" id="mwDriveOpen" type="button">🚗 开车复习</button>
      </div>` + card +
      `<details class="card mw-add"><summary>在手机上添加生词</summary>
        <p class="mw-note">每行一个，格式：<code>word adj. 中文</code>。保存在这台手机里。长期保存请导出，或把词补进仓库的 <code>data/my-words.json</code>。</p>
        <textarea id="mwPaste" class="mw-box" rows="5" placeholder="strict adj. 严格的&#10;I don't wish to 我不想…"></textarea>
        <button class="btn" id="mwAdd" type="button">加入列表</button>
        <p class="mw-note" id="mwAddNote"></p>
        <button class="btn alt" id="mwExportLocal" type="button">导出手机新增的词</button>
        <button class="btn alt" id="mwExportAll" type="button">导出全部词（JSON）</button>
      </details>
      <details class="card"><summary>全部生词（${total}）</summary>
        <div class="mw-list">${MW.words.map(item => `<div class="mw-row"><b>${esc(item.word)}</b> <small>${esc(item.pos || '')}</small><div>${esc(item.zh || '')}</div></div>`).join('')}</div>
      </details>`;
    const hearBtn = document.getElementById('mwHear');
    if (hearBtn) hearBtn.onclick = () => hear(w, 'en');
    const rev = document.getElementById('mwReveal');
    if (rev) rev.onclick = () => { MW.revealed = true; myWords(); hear(w, 'en'); };
    const hx = document.getElementById('mwHearEx');
    if (hx) hx.onclick = () => hear(w, 'ex');
    const hz = document.getElementById('mwHearZh');
    if (hz) hz.onclick = () => hear(w, 'zh');
    const know = document.getElementById('mwKnow');
    if (know) know.onclick = () => mark(true);
    const dont = document.getElementById('mwDont');
    if (dont) dont.onclick = () => mark(false);
    const again = document.getElementById('mwAgain');
    if (again) again.onclick = () => { refreshWords(); MW.i = 0; MW.revealed = false; myWords(); };
    document.getElementById('mwDriveOpen').onclick = () => openDrive();
    document.getElementById('mwAdd').onclick = addFromBox;
    document.getElementById('mwExportLocal').onclick = exportLocal;
    document.getElementById('mwExportAll').onclick = exportAll;
  }

  function driveWords() {
    const due = MyWords.todayQueue(MW.words, MW.state, TK);
    const withAudio = (due.length ? due : MW.words).filter(w => clipOf(w, 'en'));
    return withAudio;
  }

  function setMedia(w, playing) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: w ? w.word : 'My Words',
        artist: w ? (w.zh || '') : '',
        album: 'My Words · Driving'
      });
      navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
      const h = {
        play: () => drivePlay(true),
        pause: () => drivePlay(false),
        stop: () => drivePlay(false),
        nexttrack: () => driveMove(1),
        previoustrack: () => driveMove(-1),
        seekforward: () => driveMove(1),
        seekbackward: () => driveMove(-1)
      };
      for (const k in h) { try { navigator.mediaSession.setActionHandler(k, h[k]); } catch (e) {} }
    } catch (e) {}
  }

  function currentDriveWord() {
    const au = driveAudio();
    const t = au ? au.currentTime : 0;
    let cur = MW.drive.starts[0] || null;
    for (const row of MW.drive.starts) {
      if (row.t <= t + 0.05) cur = row;
      else break;
    }
    return cur;
  }

  function paintDrive() {
    const ov = document.getElementById('mwDriveOverlay');
    if (!ov || ov.hidden) return;
    const cur = currentDriveWord();
    const n = MW.drive.starts.length;
    const i = cur ? MW.drive.starts.findIndex(x => x.id === cur.id) : 0;
    const now = document.getElementById('mwDvNow');
    if (now) now.innerHTML = cur
      ? `<div class="mw-dv-kicker">${i + 1} / ${n}</div><div class="mw-dv-word">${esc(cur.word)}</div>`
      : `<div class="mw-dv-word">准备好了</div>`;
    const play = document.getElementById('mwDvPlay');
    if (play) play.textContent = MW.drive.on ? '暂停' : '开始';
    setMedia(cur, MW.drive.on);
  }

  function stripId3(u8) {
    let start = 0;
    if (u8.length > 10 && u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) {
      const size = (u8[6] << 21) | (u8[7] << 14) | (u8[8] << 7) | u8[9];
      start = 10 + size;
    }
    let end = u8.length;
    if (end >= 128 && u8[end - 128] === 0x54 && u8[end - 127] === 0x41 && u8[end - 126] === 0x47) end -= 128;
    return u8.subarray(start, end);
  }

  async function concatPlaylist(playlist) {
    const cache = new Map();
    const parts = [];
    for (const item of playlist) {
      if (!cache.has(item.src)) {
        const res = await fetch(item.src);
        if (!res.ok) throw new Error('audio ' + item.src);
        cache.set(item.src, stripId3(new Uint8Array(await res.arrayBuffer())));
      }
      parts.push(cache.get(item.src));
    }
    return URL.createObjectURL(new Blob(parts, { type: 'audio/mpeg' }));
  }

  async function prepareDrive() {
    const status = document.getElementById('mwDvStatus');
    const words = driveWords();
    MW.drive.playlist = MyWords.buildPlaylist(words, MW.state.drive, MW.manifest);
    MW.drive.starts = MyWords.wordStarts(MW.drive.playlist);
    if (!MW.drive.playlist.length) {
      if (status) status.textContent = '还没有可播放的音频。请先把词写进 data/my-words.json 并生成 MP3。';
      return false;
    }
    if (status) status.textContent = '正在准备连续音频…';
    MW.drive.building = true;
    try {
      if (MW.drive.url) URL.revokeObjectURL(MW.drive.url);
      MW.drive.url = await concatPlaylist(MW.drive.playlist);
      const au = driveAudio();
      au.src = MW.drive.url;
      au.loop = true;
      if (status) status.textContent = '锁屏后也会继续播放。请不要看屏幕。';
      return true;
    } catch (e) {
      if (status) status.textContent = '音频加载失败，请检查网络后重试。';
      return false;
    } finally {
      MW.drive.building = false;
    }
  }

  async function drivePlay(on) {
    const au = driveAudio();
    if (!au) return;
    if (on) {
      if (window.studyStop) window.studyStop();
      if (typeof dvPlay === 'function') try { dvPlay(false); } catch (e) {}
      if (!MW.drive.url) {
        const ok = await prepareDrive();
        if (!ok) return;
      }
      MW.drive.on = true;
      try { await au.play(); } catch (e) { MW.drive.on = false; }
    } else {
      MW.drive.on = false;
      au.pause();
    }
    paintDrive();
  }

  function driveMove(dir) {
    const au = driveAudio();
    if (!au || !MW.drive.starts.length) return;
    const cur = currentDriveWord();
    let i = cur ? MW.drive.starts.findIndex(x => x.id === cur.id) : 0;
    i = (i + dir + MW.drive.starts.length) % MW.drive.starts.length;
    au.currentTime = MW.drive.starts[i].t + 0.01;
    paintDrive();
  }

  function openDrive() {
    const ov = document.getElementById('mwDriveOverlay');
    ov.hidden = false;
    document.body.classList.add('mw-driving');
    const gap = MW.state.drive.gap;
    const rep = MW.state.drive.rep;
    ov.innerHTML = `<div class="mw-dv-warn">开车时请听，不要看屏幕</div>
      <div id="mwDvNow" class="mw-dv-now"><div class="mw-dv-word">我的生词</div></div>
      <p id="mwDvStatus" class="mw-dv-status">点开始后自动循环今日复习词。</p>
      <button type="button" class="mw-dv-play" id="mwDvPlay">开始</button>
      <div class="mw-dv-nav">
        <button type="button" class="mw-dv-side" id="mwDvPrev">上一个</button>
        <button type="button" class="mw-dv-side" id="mwDvNext">下一个</button>
      </div>
      <details class="mw-dv-set">
        <summary>出发前设置</summary>
        <label>停顿
          <select id="mwDvGap">${[2, 3, 5, 8].map(n => `<option value="${n}" ${n === gap ? 'selected' : ''}>${n} 秒</option>`).join('')}</select>
        </label>
        <label>每词遍数
          <select id="mwDvRep">${[1, 2, 3].map(n => `<option value="${n}" ${n === rep ? 'selected' : ''}>${n} 遍</option>`).join('')}</select>
        </label>
        <label class="mw-dv-check"><input type="checkbox" id="mwDvSpell" ${MW.state.drive.spell ? 'checked' : ''}> 拼读字母（默认关）</label>
      </details>
      <button type="button" class="mw-dv-close" id="mwDvClose">退出开车模式</button>`;
    document.getElementById('mwDvPlay').onclick = () => drivePlay(!MW.drive.on);
    document.getElementById('mwDvPrev').onclick = () => driveMove(-1);
    document.getElementById('mwDvNext').onclick = () => driveMove(1);
    document.getElementById('mwDvClose').onclick = closeDrive;
    const rebuild = async () => {
      MW.state.drive.gap = +document.getElementById('mwDvGap').value;
      MW.state.drive.rep = +document.getElementById('mwDvRep').value;
      MW.state.drive.spell = document.getElementById('mwDvSpell').checked;
      persist();
      const was = MW.drive.on;
      drivePlay(false);
      MW.drive.url = null;
      if (was) await drivePlay(true);
      else await prepareDrive();
      paintDrive();
    };
    document.getElementById('mwDvGap').onchange = rebuild;
    document.getElementById('mwDvRep').onchange = rebuild;
    document.getElementById('mwDvSpell').onchange = rebuild;
    prepareDrive().then(paintDrive);
  }

  function closeDrive() {
    drivePlay(false);
    const ov = document.getElementById('mwDriveOverlay');
    if (ov) ov.hidden = true;
    document.body.classList.remove('mw-driving');
  }

  function bindDriveAudio() {
    const au = driveAudio();
    if (!au || au.dataset.bound) return;
    au.dataset.bound = '1';
    au.addEventListener('timeupdate', paintDrive);
    au.addEventListener('play', () => { MW.drive.on = true; paintDrive(); });
    au.addEventListener('pause', () => { if (!au.ended) { MW.drive.on = false; paintDrive(); } });
    au.addEventListener('ended', () => {
      if (!MW.drive.on) return;
      au.currentTime = 0;
      au.play().catch(() => {});
    });
  }

  window.myWordsOpen = async function () {
    await loadBank();
    bindDriveAudio();
    myWords();
  };
  window.myWordsCloseDrive = closeDrive;

  const driveBtn = () => {
    const tab = document.getElementById('tab-drive');
    if (!tab || document.getElementById('dvMyWords')) return;
    const b = document.createElement('button');
    b.id = 'dvMyWords';
    b.className = 'dvb';
    b.type = 'button';
    b.textContent = '📝 我的生词开车复习';
    b.onclick = async () => { await loadBank(); bindDriveAudio(); openDrive(); };
    tab.insertBefore(b, tab.firstChild);
  };
  const _drive = window.drive;
  if (typeof drive === 'function') {
    const orig = drive;
    drive = function () { orig(); driveBtn(); };
  }

  loadBank();
})();
