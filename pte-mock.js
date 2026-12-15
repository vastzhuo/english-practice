// pte-mock.js — sectional mock test （模考） v62.
// Assembles existing banks in exam order with per-item timers that cannot be
// paused: Speaking (RA x3, DI x2, RS x5) -> Writing (SWT + WE) ->
// Reading (vocab quiz from the reading bank) -> Listening (SST + WFD x5).
// Scores reuse the app's own evaluators (PTESpeakEval coverage, PTEWriteEval
// tiers, PTELogic.diffWords) plus self-rating where no recognizer exists.
// Section scores are ESTIMATES mapped onto the PTE 10-90 scale; they are not
// Pearson scores. History lives in localStorage under its own key so the
// main `ep` progress object is never touched.
(function () {
  'use strict';

  var HISTORY_KEY = 'epMockHistory';
  var LINES = {
    competent: { label: 'Competent（四个6）', L: 47, R: 48, W: 51, S: 54 },
    proficient: { label: 'Proficient（四个7）', L: 58, R: 59, W: 69, S: 76 }
  };
  var M = { stage: 'home', items: [], idx: 0, left: 0, tick: null, answers: {}, scores: {}, notes: {}, startedAt: null, result: null, heard: {}, selfRate: {} };

  function escHtml(s) { return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pick(list, n) {
    var pool = (list || []).filter(Boolean).slice();
    for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    return pool.slice(0, n);
  }
  function clock(sec) {
    var n = Math.max(0, Math.round(sec || 0));
    return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
  }
  function wordsOf(text) { return String(text || '').trim().split(/\s+/).filter(Boolean).length; }

  function buildItems() {
    var items = [];
    var ra = (typeof PTE_RA !== 'undefined' && PTE_RA.passages) ? PTE_RA.passages : [];
    pick(ra, 3).forEach(function (p) { items.push({ section: 'S', kind: 'ra', title: 'Read Aloud 朗读', seconds: 75, prep: 35, item: p }); });
    var di = (typeof PTE_DI !== 'undefined' && PTE_DI.charts) ? PTE_DI.charts : [];
    pick(di, 2).forEach(function (c) { items.push({ section: 'S', kind: 'di', title: 'Describe Image 描述图片', seconds: 65, prep: 25, item: c }); });
    var rs = (typeof PTE_RS !== 'undefined' && Array.isArray(PTE_RS)) ? PTE_RS : [];
    pick(rs, 5).forEach(function (r) { items.push({ section: 'S', kind: 'rs', title: 'Repeat Sentence 复述', seconds: 30, item: r }); });
    var swt = (typeof PTE_SWT !== 'undefined' && PTE_SWT.items) ? PTE_SWT.items : [];
    pick(swt, 1).forEach(function (s) { items.push({ section: 'W', kind: 'swt', title: 'Summarize Written Text 书面总结', seconds: 600, item: s }); });
    var we = (typeof PTE_WE !== 'undefined' && PTE_WE.questions) ? PTE_WE.questions : [];
    pick(we, 1).forEach(function (q) { items.push({ section: 'W', kind: 'we', title: 'Write Essay 议论文', seconds: 1200, item: q }); });
    // Reading: the bank has vocabulary, not timed FIB items, so the mock uses
    // a timed meaning quiz drawn from the reading articles' word lists.
    var vocab = [];
    if (typeof PTE_READ !== 'undefined' && PTE_READ.articles) {
      PTE_READ.articles.forEach(function (a) { (a.vocab || []).forEach(function (w) { if (w.w && w.zh) vocab.push(w); }); });
    }
    pick(vocab, 10).forEach(function (w) {
      var distract = pick(vocab.filter(function (x) { return x.zh !== w.zh; }), 3).map(function (x) { return x.zh; });
      var opts = pick(distract.concat([w.zh]), 4);
      items.push({ section: 'R', kind: 'read', title: 'Reading 阅读词汇', seconds: 60, item: w, opts: opts });
    });
    var sst = (typeof PTE_SST !== 'undefined' && PTE_SST.items) ? PTE_SST.items.filter(function (x) { return x.transcript; }) : [];
    pick(sst, 1).forEach(function (s) { items.push({ section: 'L', kind: 'sst', title: 'Summarize Spoken Text 听力总结', seconds: 600, item: s }); });
    var wfd = (typeof PTE !== 'undefined' && Array.isArray(PTE)) ? PTE : [];
    pick(wfd, 5).forEach(function (w) { items.push({ section: 'L', kind: 'wfd', title: 'Write From Dictation 听写', seconds: 45, item: w }); });
    return items;
  }

  function history() {
    try { var h = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); return Array.isArray(h) ? h : []; }
    catch (e) { return []; }
  }
  function saveHistory(entry) {
    var h = history(); h.unshift(entry);
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(h.slice(0, 30))); } catch (e) {}
  }

  function stopTimer() { if (M.tick) clearInterval(M.tick); M.tick = null; }
  function startTimer() {
    stopTimer();
    M.tick = setInterval(function () {
      // Leaving the PTE tab / switching module abandons the mock clock.
      var st = (typeof pteState === 'function') ? pteState() : null;
      if (!st || st.mode !== 'mock' || M.stage !== 'run') { stopTimer(); return; }
      M.left -= 1;
      var el = document.getElementById('mockClock');
      if (el) el.textContent = clock(M.left);
      var phase = document.getElementById('mockPhase');
      var cur = M.items[M.idx];
      if (phase && cur && cur.prep) {
        var elapsed = cur.seconds - M.left;
        phase.textContent = elapsed < cur.prep ? '准备中（默读/看图，不要出声）' : '开始说！';
      }
      if (M.left <= 0) { capture(); advance(); }
    }, 1000);
  }

  function capture() {
    var box = document.getElementById('mockAnswer');
    if (box) M.answers[M.idx] = box.value;
  }

  function scoreItem(i) {
    var it = M.items[i];
    var ans = M.answers[i] || '';
    var heard = M.heard[i] || '';
    var self = M.selfRate[i]; // 1/2/3 fallback
    var selfPct = self === 3 ? 85 : self === 2 ? 60 : self === 1 ? 35 : null;
    if (it.kind === 'ra' || it.kind === 'rs') {
      if (heard && typeof PTESpeakEval !== 'undefined') {
        var cmp = PTESpeakEval.compare(it.item.text, heard);
        M.notes[i] = '识别覆盖 ' + cmp.coverage + '%（估算）';
        return cmp.coverage;
      }
      M.notes[i] = selfPct == null ? '未评分（无识别/未自评）' : '自评估算';
      return selfPct == null ? 0 : selfPct;
    }
    if (it.kind === 'di') {
      var n = wordsOf(heard);
      if (n >= 20) {
        var pct = Math.min(95, 40 + n); // ~55+ words in 40s is a full answer
        M.notes[i] = '识别到约 ' + n + ' 词（估算）';
        return selfPct == null ? pct : Math.round((pct + selfPct) / 2);
      }
      M.notes[i] = selfPct == null ? '未评分（无识别/未自评）' : '自评估算';
      return selfPct == null ? 0 : selfPct;
    }
    if (it.kind === 'swt' || it.kind === 'we' || it.kind === 'sst') {
      if (!ans.trim() || typeof PTEWriteEval === 'undefined') { M.notes[i] = '未作答'; return 0; }
      var prompt = it.kind === 'we' ? (it.item.en || '') : (it.item.transcript || swtPassage(it) || '');
      var rep = PTEWriteEval.report(ans, prompt, it.kind === 'we' ? 'we' : 'swt');
      var map = { 1: 20, 2: 38, 3: 55, 4: 72, 5: 88 };
      M.notes[i] = '本地规则档位 ' + rep.tiers.overall + '/5 · ' + rep.stats.words + ' 词（估算）';
      return map[rep.tiers.overall] || 20;
    }
    if (it.kind === 'read') {
      var ok = ans === it.item.zh;
      M.notes[i] = ok ? '答对' : '答错（正确：' + it.item.zh + '）';
      return ok ? 100 : 0;
    }
    if (it.kind === 'wfd') {
      if (!ans.trim() || typeof PTELogic === 'undefined') { M.notes[i] = '未作答'; return 0; }
      var d = PTELogic.diffWords(it.item.text, ans);
      M.notes[i] = '逐词重合 ' + d.score + '%';
      return d.score;
    }
    return 0;
  }

  function swtPassage(it) {
    if (typeof PTE_SST === 'undefined' || !PTE_SST.items) return '';
    var src = PTE_SST.items.find(function (x) { return x.id === it.item.sourceId; });
    return src ? (src.transcript || '') : '';
  }

  function toPte(pct) { return Math.max(10, Math.min(90, Math.round(10 + pct * 0.8))); }

  function finish() {
    stopTimer();
    M.items.forEach(function (_, i) { M.scores[i] = scoreItem(i); });
    var avg = function (kinds) {
      var rows = M.items.map(function (it, i) { return { kind: it.kind, score: M.scores[i] }; })
        .filter(function (r) { return kinds.indexOf(r.kind) >= 0; });
      if (!rows.length) return 0;
      return rows.reduce(function (a, r) { return a + r.score; }, 0) / rows.length;
    };
    var now = new Date();
    var result = {
      date: now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0'),
      S: toPte(avg(['ra', 'di', 'rs'])),
      W: toPte(avg(['swt', 'we'])),
      R: toPte(avg(['read'])),
      L: toPte(avg(['sst', 'wfd']))
    };
    result.overall = Math.round((result.S + result.W + result.R + result.L) / 4);
    M.result = result;
    M.stage = 'done';
    saveHistory(result);
  }

  function advance() {
    if (M.stage !== 'run') return;
    if (M.idx + 1 >= M.items.length) { finish(); }
    else { M.idx += 1; M.left = M.items[M.idx].seconds; startTimer(); }
    if (typeof pteRefresh === 'function') pteRefresh(false);
  }

  function start() {
    M.items = buildItems();
    M.idx = 0; M.answers = {}; M.scores = {}; M.notes = {}; M.heard = {}; M.selfRate = {};
    M.result = null; M.stage = 'run'; M.startedAt = Date.now();
    M.left = M.items.length ? M.items[0].seconds : 0;
    startTimer();
    if (typeof pteRefresh === 'function') pteRefresh(false);
  }

  // --- speech recognition (optional, estimate only) -------------------------
  function recognize(i, btn) {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    var host = document.getElementById('mockHeard');
    if (!SR) { if (host) host.textContent = '此浏览器不支持语音识别，请用下方自评。'; return; }
    var rec = new SR(); rec.lang = 'en-AU'; rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = true;
    var finalText = '';
    if (btn) { btn.disabled = true; btn.textContent = '🎤 正在听…（说完点「下一题」）'; }
    rec.onresult = function (e) {
      var interim = '';
      for (var k = 0; k < e.results.length; k++) {
        if (e.results[k].isFinal) finalText += e.results[k][0].transcript + ' ';
        else interim += e.results[k][0].transcript;
      }
      M.heard[i] = (finalText + interim).trim();
      if (host) host.textContent = '识别中（估算用）：' + M.heard[i];
    };
    rec.onerror = function () { if (host) host.textContent = '识别出错，请改用自评。'; if (btn) btn.disabled = false; };
    rec.onend = function () { if (btn) { btn.disabled = false; btn.textContent = '🎤 语音识别评分（估算）'; } };
    try { rec.start(); } catch (e) { if (host) host.textContent = '无法启动识别，请改用自评。'; }
    M.rec = rec;
  }
  function stopRec() { if (M.rec) { try { M.rec.stop(); } catch (e) {} M.rec = null; } }

  // --- views -----------------------------------------------------------------
  function sectionName(s) { return { S: 'Speaking 口语', W: 'Writing 写作', R: 'Reading 阅读', L: 'Listening 听力' }[s] || s; }

  function homeView(st) {
    var h = history();
    var rows = h.slice(0, 10).map(function (r) {
      return '<tr><td>' + escHtml(r.date) + '</td><td>' + r.L + '</td><td>' + r.R + '</td><td>' + r.S + '</td><td>' + r.W + '</td><td><b>' + r.overall + '</b></td></tr>';
    }).join('');
    var hist = h.length
      ? '<div class="card"><b>模考历史（估算分）</b><table class="mock-table"><tr><th>日期</th><th>听</th><th>读</th><th>说</th><th>写</th><th>均分</th></tr>' + rows + '</table></div>'
      : '<div class="card"><p>还没有模考记录。做完一次，这里会保存历史成绩，方便看进步曲线。</p></div>';
    return pteModes(st) +
      '<div class="card"><b>模考 · 分项模拟</b>' +
      '<p>按真考顺序组卷：口语 RA×3 + DI×2 + RS×5（隐藏原文）→ 写作 SWT + WE（作文限时 20 分钟）→ 阅读词汇 10 题 → 听力 SST + WFD×5。</p>' +
      '<p>全程约 55 分钟，<b>每题计时、不能暂停</b>，时间到自动下一题。口语可用语音识别估算覆盖率，没有识别时用三档自评。</p>' +
      '<p class="pte-warn">⚠️ 成绩是本地规则 + 识别覆盖率换算的<b>估算分</b>，不是 Pearson 官方评分；阅读部分用的是词汇题（题库暂无限时 FIB），估算会偏乐观。用来看趋势和短板，不要当真考成绩。</p>' +
      '<button type="button" class="btn" data-mock-act="start">开始模考</button></div>' + hist;
  }

  function selfRateRow(i) {
    var cur = M.selfRate[i] || 0;
    var btn = function (v, label) {
      return '<button type="button" data-mock-act="self" data-v="' + v + '" class="' + (cur === v ? 'on' : '') + '">' + label + '</button>';
    };
    return '<p class="pte-tip">自评（没有语音识别时用这个估算）：</p><div class="pte-mini">' + btn(1, '卡顿/说不完') + btn(2, '一般') + btn(3, '流畅完整') + '</div>';
  }

  function itemView(st) {
    var it = M.items[M.idx];
    var total = M.items.length;
    var pct = Math.round(100 * M.idx / total);
    var head = pteModes(st) +
      '<div class="card"><div class="pte-kicker">' + sectionName(it.section) + ' · ' + escHtml(it.title) + ' · 第 ' + (M.idx + 1) + '/' + total + ' 题</div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
      '<p id="mockClock" class="pte-clock">' + clock(M.left) + '</p>' +
      (it.prep ? '<p id="mockPhase" class="pte-tip" style="text-align:center">准备中（默读/看图，不要出声）</p>' : '') +
      '</div>';
    var body = '';
    var ans = M.answers[M.idx] || '';
    if (it.kind === 'ra') {
      body = '<div class="card"><h2>' + escHtml(it.item.title) + '</h2><p class="pte-sent" lang="en" style="font-size:1.12rem;line-height:1.7">' + escHtml(it.item.text) + '</p>' +
        '<button type="button" class="btn alt" data-mock-act="rec">🎤 语音识别评分（估算）</button><p id="mockHeard" class="pte-tip"></p>' + selfRateRow(M.idx) + '</div>';
    } else if (it.kind === 'di') {
      var chart = (typeof PTELogic !== 'undefined' && PTELogic.svgChart) ? PTELogic.svgChart(it.item) : '';
      body = '<div class="card"><h2>' + escHtml(it.item.title) + '</h2>' + chart +
        '<p class="pte-tip">结构：Overview → 最高/最低 → 对比 → Conclusion。说满 40 秒，不要停。</p>' +
        '<button type="button" class="btn alt" data-mock-act="rec">🎤 语音识别评分（估算）</button><p id="mockHeard" class="pte-tip"></p>' + selfRateRow(M.idx) + '</div>';
    } else if (it.kind === 'rs') {
      body = '<div class="card"><div class="pte-hidden">🎧 原文已隐藏<br><small>点播放听一遍，立刻大声复述</small></div>' +
        '<button type="button" class="btn" data-mock-act="play">播放</button>' +
        '<button type="button" class="btn alt" data-mock-act="rec">🎤 语音识别评分（估算）</button><p id="mockHeard" class="pte-tip"></p>' + selfRateRow(M.idx) + '</div>';
    } else if (it.kind === 'swt') {
      body = '<div class="card"><h3>原文</h3><p lang="en">' + escHtml(swtPassage(it)) + '</p></div>' +
        '<div class="card"><b>写一句 5–75 词的总结</b><p id="mockCount" class="pte-tip">' + wordsOf(ans) + ' 词</p>' +
        '<textarea id="mockAnswer" class="pte-box" style="min-height:120px" placeholder="One sentence only.">' + escHtml(ans) + '</textarea></div>';
    } else if (it.kind === 'we') {
      body = '<div class="card"><h3>题目</h3><p lang="en">' + escHtml(it.item.en || '') + '</p><p class="pte-tip">' + escHtml(it.item.zh || '') + '</p></div>' +
        '<div class="card"><b>200–300 词，限时 20 分钟</b><p id="mockCount" class="pte-tip">' + wordsOf(ans) + ' 词</p>' +
        '<textarea id="mockAnswer" class="pte-box" style="min-height:220px" placeholder="Write your essay here.">' + escHtml(ans) + '</textarea></div>';
    } else if (it.kind === 'read') {
      var opts = it.opts.map(function (o) {
        return '<button type="button" class="opt' + (ans === o ? ' ok' : '') + '" data-mock-act="pick" data-v="' + escHtml(o) + '">' + escHtml(o) + '</button>';
      }).join('');
      body = '<div class="card"><div class="pte-word" lang="en">' + escHtml(it.item.w) + '</div><p>选中文意思（阅读词汇估算）</p>' + opts + '</div>';
    } else if (it.kind === 'sst') {
      var audio = it.item.mp3 ? '<audio controls preload="auto" style="width:100%" src="' + escHtml(it.item.mp3) + '"></audio>' : '<button type="button" class="btn" data-mock-act="play-sst">播放讲座（TTS）</button>';
      body = '<div class="card"><h3>' + escHtml(it.item.title || 'Lecture') + '</h3>' + audio +
        '<p class="pte-tip">听完写 50–70 词总结。音频为公开练习音频，未核验为考场原音。</p>' +
        '<p id="mockCount" class="pte-tip">' + wordsOf(ans) + ' 词</p>' +
        '<textarea id="mockAnswer" class="pte-box" style="min-height:140px" placeholder="Summarize the lecture in 50-70 words.">' + escHtml(ans) + '</textarea></div>';
    } else if (it.kind === 'wfd') {
      body = '<div class="card"><div class="pte-hidden">🎧 听写<br><small>点播放，把听到的句子完整写下来</small></div>' +
        '<button type="button" class="btn" data-mock-act="play">播放</button>' +
        '<textarea id="mockAnswer" class="pte-box" placeholder="Type the sentence you hear.">' + escHtml(ans) + '</textarea></div>';
    }
    var nextLabel = M.idx + 1 >= total ? '交卷看成绩' : '下一题';
    return head + body + '<button type="button" class="btn" data-mock-act="next">' + nextLabel + '</button>' +
      '<button type="button" class="btn alt" data-mock-act="quit">放弃本次模考</button>';
  }

  function resultView(st) {
    var r = M.result;
    var line = function (name, score, comp, prof) {
      var tag = score >= prof ? '✅ 已过 Proficient 线' : score >= comp ? '已过 Competent，距 Proficient 还差 ' + (prof - score) : '距 Competent 还差 ' + (comp - score);
      return '<tr><td>' + name + '</td><td><b>' + score + '</b></td><td>' + comp + '</td><td>' + prof + '</td><td>' + tag + '</td></tr>';
    };
    var detail = M.items.map(function (it, i) {
      return '<tr><td>' + escHtml(it.title) + '</td><td>' + Math.round(M.scores[i]) + '</td><td>' + escHtml(M.notes[i] || '') + '</td></tr>';
    }).join('');
    return pteModes(st) +
      '<div class="card"><b>模考成绩（估算）</b><p class="pte-warn">⚠️ 本地估算分，不是 Pearson 官方成绩。口语靠识别覆盖/自评，写作靠本地规则，阅读是词汇题估算。看趋势和短板，别当真考分。</p>' +
      '<table class="mock-table"><tr><th>科目</th><th>估算</th><th>Competent</th><th>Proficient</th><th>差距</th></tr>' +
      line('Listening 听力', r.L, LINES.competent.L, LINES.proficient.L) +
      line('Reading 阅读', r.R, LINES.competent.R, LINES.proficient.R) +
      line('Speaking 口语', r.S, LINES.competent.S, LINES.proficient.S) +
      line('Writing 写作', r.W, LINES.competent.W, LINES.proficient.W) +
      '</table><p>四科均分估算：<b>' + r.overall + '</b> · 已保存到模考历史（' + escHtml(r.date) + '）</p>' +
      '<button type="button" class="btn" data-mock-act="start">再来一次</button>' +
      '<button type="button" class="btn alt" data-mock-act="home">回模考首页</button></div>' +
      '<div class="card"><b>逐题明细（百分制估算）</b><table class="mock-table"><tr><th>题型</th><th>得分</th><th>说明</th></tr>' + detail + '</table></div>';
  }

  window.pteMockView = function (st) {
    if (M.stage === 'run' && M.items.length) return itemView(st);
    if (M.stage === 'done' && M.result) return resultView(st);
    return homeView(st);
  };
  window.pteMockStop = function () { stopTimer(); stopRec(); if (M.stage === 'run') M.stage = 'home'; };

  document.addEventListener('DOMContentLoaded', function () {
    var root = document.getElementById('tab-pte');
    if (!root) return;
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-mock-act]');
      if (!b || !root.contains(b)) return;
      var act = b.dataset.mockAct;
      if (act === 'start') { start(); return; }
      if (act === 'home') { M.stage = 'home'; if (typeof pteRefresh === 'function') pteRefresh(false); return; }
      if (act === 'quit') { stopTimer(); stopRec(); M.stage = 'home'; if (typeof pteRefresh === 'function') pteRefresh(false); return; }
      if (act === 'next') { capture(); stopRec(); advance(); return; }
      if (act === 'self') { M.selfRate[M.idx] = Number(b.dataset.v) || 0; if (typeof pteRefresh === 'function') pteRefresh(true); return; }
      if (act === 'pick') { M.answers[M.idx] = b.dataset.v; advance(); return; }
      if (act === 'rec') { recognize(M.idx, b); return; }
      if (act === 'play') {
        var it = M.items[M.idx];
        if (it && typeof say === 'function') say(it.item.text);
        return;
      }
      if (act === 'play-sst') {
        var s = M.items[M.idx];
        if (s && typeof say === 'function') say(s.item.transcript || '');
        return;
      }
    });
    root.addEventListener('input', function (e) {
      if (e.target && e.target.id === 'mockAnswer') {
        M.answers[M.idx] = e.target.value;
        var c = document.getElementById('mockCount');
        if (c) c.textContent = wordsOf(e.target.value) + ' 词';
      }
    });
  });
})();
