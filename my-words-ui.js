// My Words tab: daily flashcards, phone-side add/export, and Driving Mode.
(function () {
  const LOAD_MS = 3500;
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
      idx: 0,
      tok: 0,
      silent: null,
      unlocked: false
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

  let enVoice = null;
  let zhVoice = null;
  function pickVoices() {
    if (!('speechSynthesis' in window)) return;
    const voices = speechSynthesis.getVoices() || [];
    enVoice = voices.find(v => /en[-_]AU/i.test(v.lang))
      || voices.find(v => /^en[-_]GB/i.test(v.lang))
      || voices.find(v => /^en/i.test(v.lang))
      || null;
    zhVoice = voices.find(v => /zh[-_]CN/i.test(v.lang))
      || voices.find(v => /^zh/i.test(v.lang))
      || null;
  }
  if ('speechSynthesis' in window) {
    pickVoices();
    speechSynthesis.addEventListener('voiceschanged', pickVoices);
  }

  function speakOnce(text, zh) {
    return new Promise(resolve => {
      if (!('speechSynthesis' in window) || !text) return resolve(false);
      pickVoices();
      try { speechSynthesis.cancel(); } catch (e) {}
      const u = new SpeechSynthesisUtterance(text);
      u.lang = zh ? 'zh-CN' : (enVoice && enVoice.lang) || 'en-AU';
      if (zh && zhVoice) u.voice = zhVoice;
      if (!zh && enVoice) u.voice = enVoice;
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(true); } };
      u.onend = finish;
      u.onerror = finish;
      setTimeout(finish, 4000 + String(text).length * 180);
      try { speechSynthesis.speak(u); } catch (e) { finish(); }
    });
  }

  function speakFallback(text, zh) {
    speakOnce(text, zh);
  }

  let playTok = 0;
  let hearTok = 0;

  function stopSilentIfIdle() {
    if (MW.drive.on) return;
    if (MW.drive.silent) try { MW.drive.silent.pause(); } catch (e) {}
  }

  function waitMs(ms, tok) {
    return new Promise(resolve => {
      const start = Date.now();
      const tick = () => {
        if ((tok != null && tok !== MW.drive.tok) || Date.now() - start >= ms) resolve();
        else setTimeout(tick, 80);
      };
      tick();
    });
  }

  function playElement(au, src, loadMs) {
    return new Promise(resolve => {
      if (!au || !src) return resolve(false);
      const tok = ++playTok;
      let settled = false;
      const finish = ok => {
        if (settled) return;
        settled = true;
        au.removeEventListener('ended', onEnded);
        au.removeEventListener('error', onError);
        au.removeEventListener('playing', onPlaying);
        clearTimeout(loadTimer);
        clearTimeout(playTimer);
        if (tok !== playTok) return resolve(false);
        if (!ok) try { au.pause(); } catch (e) {}
        resolve(ok);
      };
      const onEnded = () => finish(true);
      const onError = () => finish(false);
      let playTimer = 0;
      const onPlaying = () => {
        clearTimeout(loadTimer);
        const dur = Number(au.duration);
        const cap = Number.isFinite(dur) && dur > 0 ? (dur * 1000) + 2500 : 20000;
        playTimer = setTimeout(() => {
          const nearEnd = au.ended || (Number.isFinite(dur) && dur > 0 && au.currentTime >= dur - 0.35);
          finish(nearEnd);
        }, cap);
      };
      const loadTimer = setTimeout(() => finish(false), loadMs || LOAD_MS);
      au.addEventListener('ended', onEnded);
      au.addEventListener('error', onError);
      au.addEventListener('playing', onPlaying);
      try { au.pause(); } catch (e) {}
      au.src = src;
      const play = au.play();
      if (play && play.catch) play.catch(() => finish(false));
    });
  }

  async function playSrc(src) {
    const au = player();
    if (!au || !src) return false;
    return playElement(au, src, LOAD_MS);
  }

  async function hear(w, kind) {
    const tok = ++hearTok;
    unlockPlayback();
    const src = clipOf(w, kind || 'en');
    if (src) {
      const ok = await playSrc(src);
      if (tok !== hearTok) return;
      if (ok) {
        stopSilentIfIdle();
        return;
      }
    }
    if (tok !== hearTok || MW.drive.on) {
      stopSilentIfIdle();
      return;
    }
    await speakOnce(kind === 'zh' ? w.zh : kind === 'ex' ? (w.example || w.word) : w.word, kind === 'zh');
    if (tok === hearTok) stopSilentIfIdle();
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
      if (w.example_zh) row.example_zh = w.example_zh;
      if (w.collocations && w.collocations.length) row.collocations = w.collocations;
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

  function fillCollocations(host, w) {
    const rows = (w && w.collocations) || [];
    if (!host || !rows.length) return;
    const box = document.createElement('div');
    box.className = 'mw-colloc';
    const label = document.createElement('small');
    label.textContent = '搭配';
    box.appendChild(label);
    rows.forEach(item => {
      const line = document.createElement('div');
      const en = document.createElement('span');
      en.lang = 'en';
      en.textContent = item.en || '';
      const zh = document.createElement('span');
      zh.className = 'mw-colloc-zh';
      zh.textContent = item.zh || '';
      line.appendChild(en);
      line.appendChild(document.createTextNode(' '));
      line.appendChild(zh);
      box.appendChild(line);
    });
    host.appendChild(box);
  }

  function fillWordList(host) {
    if (!host) return;
    MW.words.forEach(item => {
      const row = document.createElement('div');
      row.className = 'mw-row';
      const word = document.createElement('b');
      word.textContent = item.word || '';
      const pos = document.createElement('small');
      pos.textContent = item.pos || '';
      const zh = document.createElement('div');
      zh.textContent = item.zh || '';
      row.appendChild(word);
      row.appendChild(document.createTextNode(' '));
      row.appendChild(pos);
      row.appendChild(zh);
      fillCollocations(row, item);
      if (item.example) {
        const ex = document.createElement('div');
        ex.className = 'ex';
        ex.lang = 'en';
        ex.textContent = item.example;
        row.appendChild(ex);
      }
      if (item.example_zh) {
        const exZh = document.createElement('div');
        exZh.className = 'mw-ex-zh';
        exZh.textContent = item.example_zh;
        row.appendChild(exZh);
      }
      host.appendChild(row);
    });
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
    el.innerHTML = `<div class="card">
        <b>我的生词</b>
        <p class="mw-note">每天手写的新词。先看英文，点喇叭听读音，再显示中文。开车请用下面的开车模式，锁屏也能继续播。</p>
        <div class="stats"><div class="stat"><b id="mwLeft"></b>今日待复习</div><div class="stat"><b id="mwTotal"></b>词库总数</div></div>
        <button class="btn study-go" id="mwDriveOpen" type="button">🚗 开车复习</button>
      </div>
      <div class="card mw-card" id="mwDone" hidden><b>今天的生词复习完成</b><p class="mw-note" id="mwDoneNote"></p>
        <button class="btn" id="mwAgain">再练一遍到期词</button></div>
      <div class="card mw-card" id="mwActive" hidden>
        <small id="mwProgress"></small>
        <div class="word mw-word"><span id="mwWordText"></span> <button class="spk" id="mwHear" type="button" aria-label="播放读音">🔊</button></div>
        <div class="mw-pos" id="mwPos"></div>
        <div id="mwRevealBox" hidden>
          <div class="mean" id="mwMean"></div>
          <div id="mwColloc"></div>
          <div class="ex" lang="en" id="mwExBox" hidden><span id="mwExText"></span> <button class="spk" id="mwHearEx" type="button">🔊</button><div class="mw-ex-zh" id="mwExZh"></div></div>
          <button class="btn alt" id="mwHearZh" type="button">🔊 中文</button>
        </div>
        <button class="btn alt" id="mwReveal" type="button">显示中文、搭配和例句</button>
        <div class="mw-rate">
          <button class="btn mw-know" id="mwKnow" type="button">认识</button>
          <button class="btn alt mw-dont" id="mwDont" type="button">不认识</button>
        </div>
      </div>
      <details class="card mw-add"><summary>在手机上添加生词</summary>
        <p class="mw-note">每行一个，格式：<code>word adj. 中文</code>。保存在这台手机里。长期保存请导出，或把词补进仓库的 <code>data/my-words.json</code>。</p>
        <textarea id="mwPaste" class="mw-box" rows="5" placeholder="strict adj. 严格的&#10;I don't wish to 我不想…"></textarea>
        <button class="btn" id="mwAdd" type="button">加入列表</button>
        <p class="mw-note" id="mwAddNote"></p>
        <button class="btn alt" id="mwExportLocal" type="button">导出手机新增的词</button>
        <button class="btn alt" id="mwExportAll" type="button">导出全部词（JSON）</button>
      </details>
      <details class="card" id="mwAllWords"><summary id="mwAllSummary"></summary>
        <div class="mw-list" id="mwList"></div>
      </details>`;
    document.getElementById('mwLeft').textContent = String(left);
    document.getElementById('mwTotal').textContent = String(total);
    document.getElementById('mwAllSummary').textContent = '全部生词（' + total + '）';
    document.getElementById('mwDone').hidden = !done;
    document.getElementById('mwActive').hidden = done;
    if (done) {
      document.getElementById('mwDoneNote').textContent = '共 ' + total + ' 个词 · 今日已标记 ' + reviewed + ' 次。到期的词明天还会再来。';
    } else {
      document.getElementById('mwProgress').textContent = (MW.i + 1) + ' / ' + MW.queue.length + ' · 今日新词和到期词';
      document.getElementById('mwRevealBox').hidden = !MW.revealed;
      document.getElementById('mwReveal').hidden = MW.revealed;
      document.getElementById('mwExBox').hidden = !w.example;
    }
    const allWords = document.getElementById('mwAllWords');
    if (allWords) allWords.ontoggle = () => {
      const list = document.getElementById('mwList');
      if (allWords.open && list && !list.childNodes.length) fillWordList(list);
    };
    const wordText = document.getElementById('mwWordText');
    if (wordText && w) wordText.textContent = w.word || '';
    const posEl = document.getElementById('mwPos');
    if (posEl && w) posEl.textContent = w.pos || '';
    const mean = document.getElementById('mwMean');
    if (mean && w) mean.textContent = w.zh || '（还没有中文）';
    fillCollocations(document.getElementById('mwColloc'), w);
    const exText = document.getElementById('mwExText');
    if (exText && w) exText.textContent = w.example || '';
    const exZh = document.getElementById('mwExZh');
    if (exZh && w) exZh.textContent = w.example_zh || '';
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
    return due.length ? due : MW.words;
  }

  function silentLoop() {
    if (MW.drive.silent) return MW.drive.silent;
    const sr = 8000, n = sr * 2, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
    const ws = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    ws(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); ws(8, 'WAVEfmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true);
    v.setUint16(34, 16, true); ws(36, 'data'); v.setUint32(40, n * 2, true);
    const a = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
    a.loop = true;
    a.volume = 0.01;
    a.setAttribute('playsinline', '');
    MW.drive.silent = a;
    return a;
  }

  function unlockPlayback() {
    MW.drive.unlocked = true;
    const silent = silentLoop();
    silent.play().catch(() => {});
    if ('speechSynthesis' in window) {
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        speechSynthesis.speak(u);
      } catch (e) {}
    }
    const au = driveAudio();
    if (au) {
      au.setAttribute('playsinline', '');
      au.playsInline = true;
    }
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
    const item = MW.drive.playlist[MW.drive.idx] || MW.drive.playlist[0] || null;
    if (!item) return MW.drive.starts[0] || null;
    return { id: item.id, word: item.word, zh: item.zh };
  }

  function paintDrive() {
    const ov = document.getElementById('mwDriveOverlay');
    if (!ov || ov.hidden) return;
    const cur = currentDriveWord();
    const n = MW.drive.starts.length;
    const i = cur ? Math.max(0, MW.drive.starts.findIndex(x => x.id === cur.id)) : 0;
    const now = document.getElementById('mwDvNow');
    if (now) now.innerHTML = cur
      ? `<div class="mw-dv-kicker">${i + 1} / ${n}</div><div class="mw-dv-word">${esc(cur.word)}</div>`
      : `<div class="mw-dv-word">准备好了</div>`;
    const play = document.getElementById('mwDvPlay');
    if (play) play.textContent = MW.drive.on ? '暂停' : '开始';
    setMedia(cur, MW.drive.on);
  }

  function prepareDrive() {
    const status = document.getElementById('mwDvStatus');
    const words = driveWords();
    MW.drive.playlist = MyWords.buildPlaylist(words, MW.state.drive, MW.manifest);
    MW.drive.starts = MyWords.wordStarts(MW.drive.playlist);
    MW.drive.idx = 0;
    if (!MW.drive.playlist.length) {
      if (status) status.textContent = '还没有可播放的词。';
      return false;
    }
    if (status) status.textContent = '点开始后立即播放。MP3 不可用时会改用手机朗读。';
    return true;
  }

  async function playClip(item, tok) {
    if (!item || tok !== MW.drive.tok) return;
    if (item.role === 'pause') {
      await waitMs(Math.max(0.4, Number(item.s) || 1) * 1000, tok);
      return;
    }
    if (item.src) {
      const ok = await playElement(driveAudio(), item.src, LOAD_MS);
      if (ok || tok !== MW.drive.tok) return;
    }
    if (item.speak) await speakOnce(item.speak, item.lang === 'zh');
  }

  async function driveRun(tok) {
    while (MW.drive.on && tok === MW.drive.tok) {
      if (!MW.drive.playlist.length) break;
      if (MW.drive.idx >= MW.drive.playlist.length) MW.drive.idx = 0;
      paintDrive();
      await playClip(MW.drive.playlist[MW.drive.idx], tok);
      if (tok !== MW.drive.tok) return;
      MW.drive.idx = (MW.drive.idx + 1) % MW.drive.playlist.length;
    }
  }

  async function drivePlay(on) {
    if (on) {
      hearTok += 1;
      unlockPlayback();
      if (window.studyStop) window.studyStop();
      if (typeof dvPlay === 'function') try { dvPlay(false); } catch (e) {}
      if (!MW.drive.playlist.length) prepareDrive();
      if (!MW.drive.playlist.length) {
        paintDrive();
        return;
      }
      MW.drive.on = true;
      const tok = ++MW.drive.tok;
      paintDrive();
      driveRun(tok);
    } else {
      MW.drive.on = false;
      MW.drive.tok += 1;
      const au = driveAudio();
      if (au) try { au.pause(); } catch (e) {}
      if (MW.drive.silent) try { MW.drive.silent.pause(); } catch (e) {}
      if ('speechSynthesis' in window) try { speechSynthesis.cancel(); } catch (e) {}
      paintDrive();
    }
  }

  function driveMove(dir) {
    if (!MW.drive.starts.length) return;
    const cur = currentDriveWord();
    let i = cur ? MW.drive.starts.findIndex(x => x.id === cur.id) : 0;
    if (i < 0) i = 0;
    i = (i + dir + MW.drive.starts.length) % MW.drive.starts.length;
    const target = MW.drive.starts[i];
    const idx = MW.drive.playlist.findIndex(item => item.id === target.id && item.role === 'en');
    MW.drive.idx = idx >= 0 ? idx : 0;
    if (MW.drive.on) {
      const au = driveAudio();
      if (au) try { au.pause(); } catch (e) {}
      if ('speechSynthesis' in window) try { speechSynthesis.cancel(); } catch (e) {}
      const tok = ++MW.drive.tok;
      driveRun(tok);
    }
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
      prepareDrive();
      if (was) await drivePlay(true);
      paintDrive();
    };
    document.getElementById('mwDvGap').onchange = rebuild;
    document.getElementById('mwDvRep').onchange = rebuild;
    document.getElementById('mwDvSpell').onchange = rebuild;
    prepareDrive();
    paintDrive();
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
    au.setAttribute('playsinline', '');
    au.playsInline = true;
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
