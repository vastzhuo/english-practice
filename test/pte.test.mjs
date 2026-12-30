import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '..');

function load() {
  const context = { console };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'pte-logic.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'pte.js'), 'utf8') + '\nglobalThis.PTE = PTE;\n', context);
  return { PTELogic: context.PTELogic, PTE: context.PTE };
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Compare source text across typographic quotes and punctuation.
function tight(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

const UNIT_GLOBALS = {
  'pte-logic.js': 'PTELogic',
  'pte.js': 'PTE',
  'pte-ra.js': 'PTE_RA',
  'pte-di.js': 'PTE_DI',
  'pte-swt.js': 'PTE_SWT',
  'pte-sst.js': 'PTE_SST',
  'pte-read.js': 'PTE_READ'
};

function unit(files) {
  const context = { console };
  vm.createContext(context);
  for (const file of files) {
    const tail = UNIT_GLOBALS[file] ? '\nglobalThis.' + UNIT_GLOBALS[file] + ' = ' + UNIT_GLOBALS[file] + ';\n' : '';
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8') + tail, context);
  }
  return context;
}

const { PTELogic, PTE } = load();

test('sentence bank has the five category counts and speakable English', () => {
  assert.equal(PTE.length, 152);
  const counts = {};
  const ids = new Set();
  const nums = new Set();
  for (const item of PTE) {
    counts[item.category] = (counts[item.category] || 0) + 1;
    assert.equal(ids.has(item.id), false);
    assert.equal(nums.has(item.sourceNumber), false);
    ids.add(item.id);
    nums.add(item.sourceNumber);
    assert.equal(PTELogic.speakText(item), item.text);
    assert.equal(/[\u3400-\u9fff]/.test(item.text), false);
    assert.equal(item.text.includes('/'), false);
    assert.equal(item.text.includes('('), false);
    assert.equal(item.text.trim(), item.text);
    assert.ok(item.text.length > 0);
  }
  assert.deepEqual(counts, { '学术场景': 65, '科学技术': 48, '社会经济': 25, '职业与发展': 10, '环境与规划': 4 });
  assert.deepEqual(JSON.parse(JSON.stringify(PTELogic.categories(PTE))), ['学术场景', '科学技术', '社会经济', '职业与发展', '环境与规划']);
  const spokenOriginals = PTE.filter(item => item.text !== item.original);
  assert.ok(spokenOriginals.length > 0);
  for (const item of spokenOriginals) assert.equal(PTELogic.speakText(item).includes('英'), false);
});

test('repeats default to 5 and only adjust upward to the cap', () => {
  assert.equal(PTELogic.PTE_REP_MIN, 5);
  assert.equal(PTELogic.PTE_PAUSE_MS, 3000);
  assert.equal(PTELogic.clampRep(undefined), 5);
  assert.equal(PTELogic.clampRep(1), 5);
  assert.equal(PTELogic.clampRep(4), 5);
  assert.equal(PTELogic.clampRep(5), 5);
  assert.equal(PTELogic.clampRep(6), 6);
  assert.equal(PTELogic.clampRep(20), 20);
  assert.equal(PTELogic.clampRep(21), 20);
});

test('glance size stays large for every sentence', () => {
  assert.equal(PTELogic.fontPx('Short enough for a glance.'), 68);
  for (const item of PTE) assert.ok(PTELogic.fontPx(item.text) >= 48);
});

test('shuffle is a permutation and the next loop does not repeat the last sentence', () => {
  const src = [1, 2, 3, 4];
  assert.deepEqual(PTELogic.shuffle(src, () => 0), [2, 3, 4, 1]);
  assert.deepEqual(src, [1, 2, 3, 4]);
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  const order = PTELogic.nextOrder(items, () => 0, 'b');
  assert.deepEqual(order.map(item => item.id), ['c', 'b', 'd', 'a']);
  const pool = PTELogic.pool(PTE, '环境与规划');
  assert.equal(pool.length, 4);
  assert.equal(PTELogic.pool(PTE, '全部').length, 152);
});

test('playback reads each sentence five times, pauses, then reshuffles', async () => {
  const items = [
    { id: 'a', text: 'Alpha sentence here.', sourceNumber: 1, category: '学术场景' },
    { id: 'b', text: 'Beta sentence here.', sourceNumber: 2, category: '学术场景' },
    { id: 'c', text: 'Gamma sentence here.', sourceNumber: 3, category: '学术场景' }
  ];
  const spoken = [];
  const gaps = [];
  let stop = false;
  await PTELogic.runLoop({
    items: () => items,
    reps: () => 2,
    rand: mulberry32(7),
    pauseMs: 3000,
    stopped: () => stop,
    show() {},
    speak(text) {
      spoken.push(text);
      if (spoken.length >= 30) stop = true;
      return 'end';
    },
    wait(ms) { gaps.push(ms); return 'ok'; }
  });
  assert.equal(spoken.length, 30);
  const groups = [];
  for (let i = 0; i < spoken.length; i += 5) groups.push(spoken[i]);
  assert.equal(groups.length, 6);
  for (let g = 0; g < groups.length; g++) {
    for (let k = 0; k < 5; k++) assert.equal(spoken[g * 5 + k], groups[g]);
  }
  assert.deepEqual([...new Set(groups.slice(0, 3))].sort(), items.map(item => item.text).sort());
  assert.deepEqual([...new Set(groups.slice(3, 6))].sort(), items.map(item => item.text).sort());
  assert.notEqual(groups[2], groups[3]);
  assert.ok(gaps.every(ms => ms === 3000));
  assert.equal(groups[0] === groups[1], false);
});

test('raising the repeat count mid-sentence adds more reads and never drops below 5', async () => {
  const items = [{ id: 'a', text: 'Only this sentence is playing now.', sourceNumber: 1, category: '学术场景' }];
  const spoken = [];
  let reps = 5;
  let stop = false;
  await PTELogic.runLoop({
    items: () => items,
    reps: () => reps,
    pauseMs: 10,
    stopped: () => stop,
    show() {},
    speak(text) {
      spoken.push(text);
      if (spoken.length === 3) reps = 8;
      if (spoken.length >= 8) stop = true;
      return 'end';
    },
    wait() { return 'ok'; }
  });
  assert.equal(spoken.length, 8);
  assert.ok(spoken.every(text => text === items[0].text));

  const five = [];
  let done = false;
  await PTELogic.runLoop({
    items: () => items,
    reps: () => 1,
    pauseMs: 10,
    stopped: () => done,
    show() {},
    speak(text) {
      five.push(text);
      if (five.length >= 5) done = true;
      return 'end';
    },
    wait() { return 'ok'; }
  });
  assert.equal(five.length, 5);
});

test('PTE progress is stored beside existing ep data', () => {
  const S = {
    days: { '2024-04-02': 1 },
    learned: ['resilient'],
    best: 4,
    cat: 'All',
    goal: 50,
    customFlag: true,
    pte: { mem: { '123061': 1 }, rep: 6, cat: '学术场景', ord: 'num' }
  };
  const st = PTELogic.ensureState(S, PTELogic.categories(PTE));
  st.mem['123056'] = 1;
  assert.equal(S.learned[0], 'resilient');
  assert.equal(S.days['2024-04-02'], 1);
  assert.equal(S.best, 4);
  assert.equal(S.cat, 'All');
  assert.equal(S.goal, 50);
  assert.equal(S.customFlag, true);
  assert.equal(st.wfdMem['123061'], 1);
  assert.equal(S.pte.rep, 6);
  assert.equal(st.wfdCat, '学术场景');
  assert.equal(st.wfdOrd, 'num');
  assert.equal(st.set, 'wfd');
  S.pte.set = 'both';
  assert.equal(PTELogic.ensureState(S, PTELogic.categories(PTE)).set, 'both');
  S.pte.set = 'rs';
  assert.equal(PTELogic.ensureState(S, PTELogic.categories(PTE)).set, 'rs');
  const fresh = {};
  const created = PTELogic.ensureState(fresh, PTELogic.categories(PTE));
  assert.equal(created.rep, 5);
  assert.equal(created.wfdCat, '全部');
  assert.equal(created.wfdOrd, 'rand');
  assert.equal(created.set, 'wfd');
  assert.equal(JSON.stringify(created.wfdMem), '{}');
  assert.equal(JSON.stringify(created.rsMem), '{}');
  assert.equal(JSON.stringify(created.readFlow), '{}');
  const kept = { learned: ['resilient'], pte: { readFlow: { '063020': { signals: 'however', steps: { '1': 1 } } }, readPass: { '063020': 2 }, readErr: { '063020': '词不认识' } } };
  const back = PTELogic.ensureState(kept, []);
  assert.equal(kept.learned[0], 'resilient');
  assert.equal(back.readFlow['063020'].signals, 'however');
  assert.equal(back.readPass['063020'], 2);
  assert.equal(back.readErr['063020'], '词不认识');
});

test('version bump keeps the PTE files, the new practice modules and the existing tabs', () => {
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const drive = fs.readFileSync(path.join(root, 'drive.js'), 'utf8');
  const pteApp = fs.readFileSync(path.join(root, 'pte-app.js'), 'utf8');
  const speakUi = fs.readFileSync(path.join(root, 'pte-speak-ui.js'), 'utf8');
  // Read the version from index.html so a bump never needs a test edit.
  const version = (index.match(/<small\s+id="ver"[^>]*>v(\d+)</) || [])[1];
  assert.ok(version, 'index.html must carry a v## version label');
  const previous = String(Number(version) - 1);
  assert.match(index, new RegExp('>v' + version + '<'));
  assert.match(index, /id="tab-pte"/);
  assert.match(index, /data-t="learn"/);
  assert.match(index, /data-t="quiz"/);
  assert.match(index, /data-t="shadow"/);
  assert.match(index, /data-t="drive"/);
  assert.match(index, /data-t="mywords"/);
  assert.match(index, /data-t="grammar"/);
  assert.match(index, /id="tab-grammar"/);
  assert.match(index, /data-t="progress"/);
  assert.match(app, /今日学习/);
  for (const file of ['style.css', 'words.js', 'synonyms.js', 'pte.js', 'pte-rs.js', 'pte-read.js', 'pte-logic.js', 'pte-write-eval.js', 'pte-speak-eval.js', 'pte-we.js', 'pte-sst.js', 'pte-ra.js', 'pte-di.js', 'pte-swt.js', 'pte-templates.js', 'study-plan.js', 'study-plan-ui.js', 'grammar.js', 'voice-check.js', 'pte-spelling.js', 'pte-sgd.js', 'pte-app.js', 'pte-we-ui.js', 'pte-sst-ui.js', 'pte-speak-ui.js', 'study-ui.js', 'grammar-ui.js', 'app.js', 'drive.js', 'my-words.js', 'my-words-ui.js']) {
    assert.match(index, new RegExp(file.replace('.', '\\.') + '\\?v=' + version));
  }
  assert.equal(index.includes('?v=' + previous), false);
  assert.match(sw, new RegExp('ep-v' + version));
  assert.equal(sw.includes('ep-v' + previous), false);
  assert.match(sw, /skipWaiting/);
  assert.match(sw, /clients\.claim/);
  assert.match(sw, new RegExp('synonyms\\.js\\?v=' + version));
  assert.match(sw, new RegExp('grammar\\.js\\?v=' + version));
  assert.match(sw, new RegExp('study-plan\\.js\\?v=' + version));
  for (const file of ['pte-ra.js', 'pte-di.js', 'pte-swt.js', 'pte-templates.js', 'pte-speak-ui.js', 'pte-write-eval.js', 'pte-speak-eval.js', 'voice-check.js', 'pte-spelling.js', 'pte-sgd.js', 'study-plan-ui.js']) {
    assert.match(sw, new RegExp(file.replace('.', '\\.') + '\\?v=' + version));
    assert.match(index, new RegExp(file.replace('.', '\\.') + '\\?v=' + version));
  }
  assert.match(app, /t==='pte'/);
  assert.match(app, /studyClose/);
  assert.match(drive, /pteStop/);
  assert.match(drive, /studyStop/);
  // the PTE tab now has eleven sub-modules, including RA, DI, SWT, SGD and 拼写
  assert.match(pteApp, /btn\('ra', 'RA'\)/);
  assert.match(pteApp, /btn\('di', 'DI'\)/);
  assert.match(pteApp, /btn\('swt', 'SWT'\)/);
  assert.match(pteApp, /window\.pteRaView/);
  assert.match(pteApp, /window\.pteDiView/);
  assert.match(pteApp, /window\.pteSwtView/);
  assert.match(pteApp, /pteSpeakStop/);
  assert.match(speakUi, /pteSwtCount/);
  assert.match(speakUi, /pteSwtWarn/);
  assert.match(speakUi, /save\(\)/);
  assert.match(speakUi, /pteRefresh/);
  assert.match(speakUi, /swtFit/);
  assert.match(speakUi, /svgChart/);
  assert.match(speakUi, /pteSpClock/);
  assert.equal(speakUi.includes('new Image'), false);
  // Every PTE sub-tab shares one voice detection and disables playback without it.
  assert.match(pteApp, /data-pte-act="voice-check"/);
  assert.match(pteApp, /pteSayAttr/);
  assert.match(pteApp, /resolve\('fatal'\)/);
  assert.match(speakUi, /pteSayAttr/);
  assert.match(index, /voice-check\.js\?v=/);
});

test('dictation diff marks missing and extra words without changing the answer sentence', () => {
  const same = PTELogic.diffWords('The faculty staff are friendly.', 'The faculty staff are friendly.');
  assert.equal(same.score, 100);
  assert.ok(same.tokens.every(token => token.t === 'ok'));
  const missed = PTELogic.diffWords('The faculty staff are friendly.', '');
  assert.equal(missed.score, 0);
  assert.ok(missed.tokens.every(token => token.t === 'miss'));
  const extra = PTELogic.diffWords('Students need a plan.', 'Students really need a plan now');
  assert.ok(extra.tokens.some(token => token.t === 'extra' && token.w.toLowerCase() === 'really'));
  assert.ok(extra.tokens.some(token => token.t === 'extra' && token.w.toLowerCase() === 'now'));
  assert.ok(extra.tokens.some(token => token.t === 'ok' && token.w === 'Students'));
});

test('driving plays one set and never mixes WFD with RS', () => {
  const wfd = [{ id: 'w1', text: 'Write this down.' }];
  const rs = [{ id: 'r1', text: 'Say this aloud.' }];
  assert.deepEqual(PTELogic.drivePool('wfd', wfd, rs).map(item => item.id), ['w1']);
  assert.deepEqual(PTELogic.drivePool('rs', wfd, rs).map(item => item.id), ['r1']);
  assert.deepEqual(PTELogic.drivePool('both', wfd, rs).map(item => item.id), ['w1', 'r1']);
  assert.deepEqual(PTELogic.drivePool('both', wfd, rs).map(item => item.driveSet), ['wfd', 'rs']);
  const parsed = PTELogic.parseRsLines('1|4821|The library closes at noon.\n2｜4822｜Students must show an ID card.\n');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].text, 'The library closes at noon.');
  assert.equal(parsed[1].id, 'rs-4822');
  assert.equal(PTELogic.asRs(parsed)[1].text, 'Students must show an ID card.');
  assert.equal(PTELogic.parseRsLines('27|020767|Current statistical evidence indicates that further research is required')[0].text.endsWith('.'), false);
  const rsContext = {};
  vm.createContext(rsContext);
  vm.runInContext(fs.readFileSync(path.join(root, 'pte-rs.js'), 'utf8') + '\nglobalThis.PTE_RS = PTE_RS;\n', rsContext);
  const rsItems = PTELogic.asRs(rsContext.PTE_RS);
  assert.equal(rsItems.length, 50);
  assert.equal(new Set(rsItems.map(item => item.id)).size, 50);
  assert.equal(rsItems[0].sourceNumber, '020793');
  assert.equal(rsItems[0].text, 'Unless properly maintained, the equipment could malfunction and compromise the entire experiment.');
  assert.equal(rsItems.find(item => item.sourceNumber === '020767').text, 'Current statistical evidence indicates that further research is required');
  assert.equal(rsItems.find(item => item.sourceNumber === '020743').text, 'Mobile phone charges very differently from one place to another');
  assert.equal(rsItems.find(item => item.sourceNumber === '020751'), undefined);
});

test('write essay bank has 56 prompts: 35 bank + 21-day plan, six types, and sentence cards', () => {
  const context = {};
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'pte-we.js'), 'utf8') + '\nglobalThis.PTE_WE = PTE_WE;\n', context);
  const bank = context.PTE_WE;
  assert.equal(bank.questions.length, 56);
  assert.equal(bank.planTotal, 21);
  assert.ok(bank.planNote && bank.planNote.includes('2026'));
  assert.equal(bank.topics.length, 7);
  assert.equal(bank.types.length, 6);
  const bankQs = bank.questions.filter(q => !q.day);
  const planQs = bank.questions.filter(q => q.day).slice().sort((a, b) => a.day - b.day);
  assert.equal(bankQs.length, 35);
  assert.equal(planQs.length, 21);
  assert.deepEqual([...planQs.map(q => q.day)], Array.from({ length: 21 }, (_, i) => i + 1));
  assert.equal(planQs[0].id, 'd01');
  assert.equal(planQs[0].zh, '课程设置中应该包括让学生学习几个世纪前的戏剧吗？');
  for (const q of planQs) {
    assert.match(q.words, /^200–300$/, 'word target on ' + q.id);
    assert.equal(q.minutes, 20, 'time target on ' + q.id);
    assert.ok(q.hint && q.hint.length <= 80, 'short self-written hint: ' + q.id);
    const sentences = q.hint.split(/[.!?。！？]+/).map(text => text.trim()).filter(Boolean);
    assert.ok(sentences.length <= 2, 'hint stays under three sentences: ' + q.id);
  }
  const types = {};
  const topics = {};
  const ids = new Set();
  for (const q of bank.questions) {
    types[q.type] = (types[q.type] || 0) + 1;
    topics[q.topic] = (topics[q.topic] || 0) + 1;
    assert.equal(ids.has(q.id), false);
    ids.add(q.id);
    assert.ok(q.zh && q.en);
    assert.equal(/[\u3400-\u9fff]/.test(q.en), false);
  }
  assert.deepEqual(types, { agree: 21, two: 11, pros: 11, open: 5, choose: 6, example: 2 });
  assert.deepEqual(topics, { society: 13, work: 9, media: 4, business: 7, environment: 4, tech: 5, education: 14 });
  assert.equal(bank.questions.filter(q => q.personal).map(q => q.id).join(','), '077055,076014,d12,d17');
  for (const type of bank.types) {
    assert.equal(bank.cards[type.id].length, 3);
    for (const card of bank.cards[type.id]) {
      assert.ok(card.intro && card.conclusion && card.note);
      assert.equal(/[\u3400-\u9fff]/.test(card.intro), false);
      assert.equal(/[\u3400-\u9fff]/.test(card.conclusion), false);
    }
  }
  assert.equal(bank.experiences.length, 2);
  const source = fs.readFileSync(path.join(root, 'pte-we.js'), 'utf8');
  for (const bad of ['大西瓜', 'melon', '培生', '折扣码']) assert.equal(source.includes(bad), false, 'no course branding: ' + bad);
  assert.equal(/[\u4e00-\u9fff]{60,}/.test(source), false, 'no copied Chinese paragraphs');
  assert.equal(PTELogic.wordCount('one  two\nthree'), 3);
  assert.equal(PTELogic.wordCount(''), 0);
  assert.equal(PTELogic.essayFit(200), 'ok');
  assert.equal(PTELogic.essayFit(300), 'ok');
  assert.equal(PTELogic.essayFit(199), 'short');
  assert.equal(PTELogic.essayFit(301), 'over');
  const S = { learned: ['resilient'], pte: { we: { notes: { '077055': { stance: 'city' } }, view: 'essay' } } };
  const st = PTELogic.ensureState(S, []);
  assert.equal(S.learned[0], 'resilient');
  assert.equal(st.we.notes['077055'].stance, 'city');
  assert.equal(st.we.view, 'essay');
  assert.equal(st.mode, 'wfd');
  S.pte.we.api = { key: 'should-be-removed' };
  S.pte.we.notes['077055'].chat = [{ role: 'user', content: '考我' }];
  const again = PTELogic.ensureState(S, []);
  assert.equal(again.we.api, undefined);
  assert.equal(again.we.notes['077055'].chat, undefined);
  assert.equal(again.we.notes['077055'].stance, 'city');
  const copied = PTELogic.weCopyPrompt(bank.questions[0], '两问', '社会、法律与政府', {
    stance: 'I prefer the city while studying.', arg1: 'jobs', arg2: 'transit', c1: 'public transport', opening: 'Some people prefer cities.'
  });
  assert.match(copied, /Some people prefer to live in cities/);
  assert.match(copied, /两问/);
  assert.match(copied, /I prefer the city while studying/);
  assert.match(copied, /jobs/);
  assert.match(copied, /transit/);
  assert.match(copied, /public transport/);
  assert.match(copied, /请帮我记住这道 PTE Write Essay 的关键句和答题策略/);
});

test('the 21-day plan unlocks one day at a time and tracks streak and completion', () => {
  const plan = (done, today) => PTELogic.wePlan({ done: done }, 21, today);
  let r = plan({}, '2024-06-01');
  assert.equal(r.total, 21);
  assert.equal(r.current, 1);
  assert.equal(r.doneCount, 0);
  assert.equal(r.percent, 0);
  assert.equal(r.streak, 0);
  assert.equal(r.days.length, 21);
  assert.equal(r.days[0].open, true);
  assert.equal(r.days[1].locked, true);
  r = plan({ 1: '2024-06-01' }, '2024-06-01');
  assert.equal(r.current, 2);
  assert.equal(r.days[0].done, true);
  assert.equal(r.days[1].open, true);
  assert.equal(r.days[2].locked, true);
  assert.equal(r.streak, 1);
  assert.equal(r.percent, 5);
  r = plan({ 1: '2024-06-01', 2: '2024-06-02' }, '2024-06-03');
  assert.equal(r.streak, 2, 'yesterday still counts before today ends');
  r = plan({ 1: '2024-06-01', 2: '2024-06-03' }, '2024-06-03');
  assert.equal(r.streak, 1, 'a gap restarts the streak');
  const all = {};
  for (let day = 1; day <= 21; day++) all[day] = '2024-06-' + String(day).padStart(2, '0');
  r = plan(all, '2024-06-21');
  assert.equal(r.allDone, true);
  assert.equal(r.current, 22);
  assert.equal(r.percent, 100);
  assert.equal(r.streak, 21);
  assert.equal(r.days.every(row => row.open && !row.locked), true);
  // Old saves load clean, and junk plan rows are thrown away.
  const S = { pte: { we: { view: 'plan', plan: { done: { 1: '2024-06-01', 22: '2024-06-02', 0: '2024-06-02', 3: 'nope', '02': '2024-06-02' } }, planOpen: 3 } } };
  const st = PTELogic.ensureState(S, []);
  assert.equal(st.we.view, 'plan');
  assert.deepEqual(Object.keys(st.we.plan.done), ['1']);
  assert.equal(st.we.planOpen, 3);
  assert.equal(PTELogic.wePlan(st.we.plan, 21, '2024-06-01').doneCount, 1);
  const old = { pte: { we: { notes: { '077055': { stance: 'city' } } } } };
  const fixed = PTELogic.ensureState(old, []);
  assert.deepEqual(Object.keys(fixed.we.plan.done), []);
  assert.equal(fixed.we.planOpen, 0);
  assert.equal(fixed.we.notes['077055'].stance, 'city');
});

test('SST real data keeps fifty items, warnings, and saved progress', () => {
  const context = {};
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'pte-sst.js'), 'utf8') + '\nglobalThis.PTE_SST = PTE_SST;\n', context);
  const items = context.PTE_SST.items;
  const byId = Object.fromEntries(items.map(item => [item.id, item]));
  assert.equal(items.length, 50);
  assert.equal(items.filter(item => item.group === 'public').length, 37);
  assert.equal(items.filter(item => item.group === 'tts').length, 8);
  assert.equal(items.filter(item => item.group === 'reference').length, 2);
  assert.equal(items.filter(item => item.group === 'model').length, 3);
  assert.equal(JSON.stringify(items.filter(item => item.group === 'reference').map(item => item.id).sort()), JSON.stringify(['100096', '100192']));
  for (const id of ['100141', '100121', '100111']) {
    assert.equal(byId[id].group, 'model');
    assert.equal(byId[id].transcript, '');
    assert.ok(byId[id].model_answer);
    assert.match(byId[id].audio_kind, /范文答案/);
  }
  assert.equal(byId['100198'].title_content_mismatch, true);
  assert.match(byId['100198'].content_note, /蜜蜂/);
  assert.equal(byId['100058'].is_recalled_version, true);
  assert.equal(byId['100198'].is_recalled_version, true);
  assert.equal(byId['100190'].transcript.includes(byId['100190'].model_answer), false);
  const days = PTELogic.sstDays(items);
  assert.equal(days.flat().length, 47);
  assert.equal(days.flat().some(item => item.group === 'model'), false);
  assert.ok(days[0].every(item => item.group === 'public'));
  assert.equal(days.filter(day => day.length === 5).length, 9);
  assert.equal(days[days.length - 1].length, 2);
  assert.equal(PTELogic.sstFit(60), 'ok');
  assert.equal(PTELogic.sstParagraphs('One paragraph only.'), 1);
  const S = { learned: ['resilient'], pte: { sst: { done: { '100200': 1 } }, we: { notes: { '077055': { stance: 'keep' } } } } };
  const st = PTELogic.ensureState(S, []);
  assert.equal(st.sst.done['100200'], 1);
  assert.equal(st.we.notes['077055'].stance, 'keep');
  assert.equal(S.learned[0], 'resilient');
});

test('reading vocab is topic-predicted only when the article has no source text', () => {
  const context = {};
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'pte-read.js'), 'utf8') + '\nglobalThis.PTE_READ = PTE_READ;\n', context);
  const read = context.PTE_READ;
  assert.equal(read.articles.length, 70);
  const typeCounts = {};
  const ids = new Set();
  for (const article of read.articles) {
    typeCounts[article.type] = (typeCounts[article.type] || 0) + 1;
    assert.equal(ids.has(article.id), false);
    ids.add(article.id);
    assert.equal(article.text, null);
    assert.equal(PTELogic.vocabSource(article), 'predicted');
    assert.ok(article.vocab.length >= 4);
    for (const word of article.vocab) {
      assert.equal(word.source, 'predicted');
      assert.ok(word.w && word.zh && word.ex && word.col);
      assert.equal(/[\u3400-\u9fff]/.test(word.ex), false);
      assert.equal(/[\u3400-\u9fff]/.test(word.col), false);
    }
  }
  assert.deepEqual(typeCounts, { double: 5, single: 16, parallel: 21, none: 28 });
  assert.equal(read.types.length, 4);
  for (const type of read.types) {
    assert.ok(type.connectives.length >= 3);
    for (const item of type.connectives) {
      assert.ok(item.zh && item.ex && item.en);
      assert.equal(/[\u3400-\u9fff]/.test(item.ex), false);
      assert.equal(/[\u3400-\u9fff]/.test(item.zh), true);
    }
    for (const pattern of type.patterns) {
      assert.ok(pattern.zh && pattern.ex && pattern.name);
      assert.equal(/[\u3400-\u9fff]/.test(pattern.ex), false);
    }
  }
  assert.equal(PTELogic.vocabSource({}), 'predicted');
  assert.equal(PTELogic.vocabSource({ text: '   ' }), 'predicted');
  assert.equal(PTELogic.vocabSource({ text: 'Cities added roads.' }), 'text');
  for (const article of read.articles) {
    assert.ok(article.title);
    if (!article.text) {
      assert.equal(PTELogic.vocabSource(article), 'predicted');
      for (const word of article.vocab || []) assert.equal(word.source || 'predicted', 'predicted');
    } else {
      const hay = article.text.toLowerCase();
      for (const word of article.vocab || []) assert.ok(hay.includes(String(word.w).toLowerCase()));
    }
  }
  const choices = PTELogic.quizChoices(
    { w: 'limited', zh: '有限的' },
    [{ w: 'limited', zh: '有限的' }, { w: 'significant', zh: '显著的' }, { w: 'however', zh: '然而' }, { w: 'because', zh: '因为' }],
    () => 0.5
  );
  assert.equal(choices[0] && choices.length >= 2, true);
  assert.equal(new Set(choices.map(item => item.zh)).size, choices.length);
});

test('today study queue follows completion dates', () => {
  const context = { console, Date, Math, Object, String, Array };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'study-plan.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'pte-sst.js'), 'utf8') + '\nglobalThis.PTE_SST = PTE_SST;\n', context);
  vm.runInContext(fs.readFileSync(path.join(root, 'pte.js'), 'utf8') + '\nglobalThis.PTE = PTE;\n', context);
  vm.runInContext(fs.readFileSync(path.join(root, 'pte-rs.js'), 'utf8') + '\nglobalThis.PTE_RS = PTE_RS;\n', context);
  const Plan = context.StudyPlan;
  const pools = { wfd: context.PTE, rs: context.PTE_RS };
  const items = context.PTE_SST.items;
  const day = '2024-06-10';
  assert.equal(Plan.localDate(new Date(2024, 5, 10, 15, 0, 0)), day);
  assert.equal(Plan.heading(), '今天');
  const st = { learned: {}, done: {} };
  Plan.lockDay(st, day, items);
  const today = Plan.tasks(day, st, items, pools);
  const fresh = today.filter(task => task.kind === 'sst-new').map(task => task.sstId);
  const sorted = items.map(item => item.id).slice().sort();
  assert.equal(fresh.length, Plan.NEW_PER_DAY);
  assert.equal(JSON.stringify(fresh), JSON.stringify(sorted.slice(0, Plan.NEW_PER_DAY)));
  assert.equal(today.some(task => task.kind === 'sst-review'), false);
  assert.equal(today.filter(task => task.kind === 'wfd').length, 20);
  assert.equal(today.filter(task => task.kind === 'rs').length, 10);
  assert.equal(today.filter(task => task.kind === 'ra').length, 6);
  assert.equal(today.filter(task => task.kind === 'write').length, 2);
  assert.equal(today.filter(task => task.kind === 'di').length, 3);
  assert.equal(today.some(task => task.kind === 'mock' || task.kind === 'sleep' || task.kind === 'check' || task.kind === 'skeleton'), false);
  const rsIds = new Set(today.filter(task => task.kind === 'rs').map(task => task.id));
  assert.equal(today.filter(task => task.kind === 'ra').some(task => rsIds.has(task.id.replace(':ra:', ':rs:'))), false);
  const drive = Plan.driveTasks(today);
  assert.equal(drive.some(task => task.kind === 'write' || task.kind === 'di'), false);
  assert.ok(drive.some(task => task.kind === 'wfd'));
  st.learned[fresh[0]] = day;
  const sameDay = Plan.tasks(day, st, items, pools);
  assert.equal(JSON.stringify(sameDay.filter(task => task.kind === 'sst-new').map(task => task.sstId)), JSON.stringify(fresh));
  assert.equal(sameDay.some(task => task.sstId === fresh[0] && task.kind === 'sst-review'), false);
  const reviewState = { learned: { [fresh[0]]: day }, done: {} };
  assert.ok(Plan.tasks('2024-06-11', reviewState, items, pools).some(task => task.sstId === fresh[0] && task.gap === 1));
  assert.ok(Plan.tasks('2024-06-13', reviewState, items, pools).some(task => task.sstId === fresh[0] && task.gap === 3));
  assert.ok(Plan.tasks('2024-06-17', reviewState, items, pools).some(task => task.sstId === fresh[0] && task.gap === 7));
  assert.equal(Plan.tasks('2024-06-12', reviewState, items, pools).some(task => task.sstId === fresh[0] && task.kind === 'sst-review'), false);
  Plan.lockDay(st, '2024-06-11', items);
  const next = Plan.tasks('2024-06-11', st, items, pools);
  assert.equal(next.some(task => task.sstId === fresh[0] && task.kind === 'sst-new'), false);
  assert.equal(next.filter(task => task.kind === 'sst-new').length, Plan.NEW_PER_DAY);
  const model = items.find(item => item.group === 'model' || item.audio_content_type === 'model_answer');
  assert.ok(Plan.notesFor(model).some(note => note.includes('不是讲座')));
  const warned = Plan.notesFor({ id: 'sample', title_content_mismatch: true, content_note: 'mismatch-note', is_recalled_version: true, recall_note: 'recall-note' });
  assert.ok(warned.indexOf('mismatch-note') >= 0);
  assert.ok(warned.indexOf('recall-note') >= 0);
  assert.equal(Plan.resumeIndex(today, { [today[0].id]: day, [today[1].id]: day }), 2);
  const bag = { learned: ['keep-me'], days: { '2024-04-02': 1 }, pte: { wfdMem: { a: 1 } }, study: { learned: { bad: 'yesterday', [fresh[0]]: day } } };
  const kept = Plan.ensure(bag);
  assert.equal(kept.learned[fresh[0]], day);
  assert.equal(kept.learned.bad, undefined);
  assert.deepEqual(bag.learned, ['keep-me']);
  assert.equal(bag.pte.wfdMem.a, 1);
  assert.equal(bag.days['2024-04-02'], 1);
});

// The mistake book lives in study-plan.js so the scheduling rules stay pure and
// testable: no DOM, no timers, only the `ep` state object.
function planContext() {
  const context = { console };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'study-plan.js'), 'utf8'), context);
  return context.StudyPlan;
}

test('old saves without a mistake book initialise and keep the rest of the progress', () => {
  const Plan = planContext();
  const S = { days: { '2024-01-02': 1 }, learned: ['resilient'], best: 3 };
  assert.equal(Plan.missEnsure(S) && typeof Plan.missEnsure(S), 'object');
  assert.equal(JSON.stringify(Plan.missEnsure(S)), '{}');
  assert.equal(S.best, 3);
  assert.equal(JSON.stringify(S.learned), JSON.stringify(['resilient']));
  assert.equal(JSON.stringify(S.days), JSON.stringify({ '2024-01-02': 1 }));
  const overview = Plan.missOverview(S, '2024-06-10');
  assert.equal(overview.total, 0);
  assert.equal(overview.due, 0);
  assert.equal(JSON.stringify(overview.groups), JSON.stringify({ quiz: 0, wfd: 0, rs: 0, ra: 0, swt: 0, spell: 0, sgd: 0, read: 0, write: 0, speak: 0 }));
  assert.equal(Plan.missingToday(S, '2024-06-10').length, 0);
  // A non-object field is replaced; a broken row is dropped; valid rows survive.
  S.miss = 'oops';
  assert.equal(JSON.stringify(Plan.missEnsure(S)), '{}');
  S.miss = { 'quiz:apple': 'oops', 'quiz:pear': { n: 1, last: '2024-06-10', due: '2024-06-11', ok: 0 } };
  assert.equal(JSON.stringify(Object.keys(Plan.missEnsure(S))), JSON.stringify(['quiz:pear']));
  assert.ok(Plan.ensure(S));
  assert.equal(S.best, 3);
});

test('mistake book schedules with FSRS, retires after two correct answers and filters due items', () => {
  const Plan = planContext();
  const S = { days: {}, learned: [] };
  const day = '2024-06-10';
  const key = Plan.missKey('quiz', 'apple');
  assert.equal(key, 'quiz:apple');
  assert.equal(Plan.missKey('', 'apple'), '');
  assert.equal(Plan.missKey('quiz', '   '), '');
  // The v50 ladder stays exported: it is what an old row migrates to.
  assert.equal(Plan.missGap(1), 1);
  assert.equal(Plan.missGap(2), 3);
  assert.equal(Plan.missGap(3), 7);
  assert.equal(Plan.missGap(9), 7);
  assert.equal(Plan.missGap(0), 1);
  // Local dates, including month and year rollover.
  assert.equal(Plan.addDays('2024-06-30', 1), '2024-07-01');
  assert.equal(Plan.addDays('2024-12-29', 7), '2025-01-05');
  assert.equal(Plan.missDue(1, day), '2024-06-11');
  assert.equal(Plan.missDue(2, day), '2024-06-13');
  assert.equal(Plan.missDue(3, day), '2024-06-17');

  const first = Plan.missRecord(S, key, day);
  assert.equal(first.n, 1);
  assert.equal(first.last, day);
  assert.equal(first.due, '2024-06-11');       // "again" at day resolution: tomorrow
  assert.equal(first.state, 1, 'a brand-new mistake is in the learning state');
  assert.equal(first.d, 6.81, 'initial difficulty comes from the FSRS weights');
  assert.equal(first.s, 0.4, 'initial stability comes from the FSRS weights');
  assert.equal(first.ok, 0);
  assert.equal(S.miss[key].n, 1);
  assert.equal(Plan.missingToday(S, day).length, 0, 'a fresh mistake is not due today');
  assert.equal(Plan.missingToday(S, '2024-06-11').length, 1);
  assert.equal(JSON.stringify(Plan.missingToday(S, '2024-06-11').map(row => row.key)), JSON.stringify([key]));
  assert.equal(Plan.missingToday(S, '2024-06-12').length, 1, 'still due after the due date has passed');

  // Every further wrong answer is "again": due tomorrow again, difficulty rises,
  // and a still-learning card keeps its small stability instead of inflating it.
  S.miss[key].ok = 1;
  const second = Plan.missRecord(S, key, '2024-06-15');
  assert.equal(second.n, 2);
  assert.equal(second.due, '2024-06-16');
  assert.ok(second.d > first.d, 'repeated failures raise difficulty');
  assert.equal(second.s, 0.4, 'a card that was never recalled keeps its learning stability');
  assert.equal(second.ok, 0);
  const third = Plan.missRecord(S, key, '2024-06-20');
  assert.equal(third.n, 3);
  assert.equal(third.due, '2024-06-21');
  const fourth = Plan.missRecord(S, key, '2024-06-28');
  assert.equal(fourth.n, 4);
  assert.equal(fourth.due, '2024-06-30', 'the fourth wrong in a row puts the card down for two days');
  assert.equal(fourth.wr, 4);
  assert.ok(fourth.d >= third.d && third.d >= second.d, 'difficulty never drops on failures');

  // Two good answers in a row retire the item; one wrong answer resets the count.
  const other = Plan.missKey('wfd', '123061');
  Plan.missRecord(S, other, day);
  assert.equal(Plan.missOk(S, other, '2024-06-11'), 'kept');
  assert.equal(S.miss[other].ok, 1);
  assert.equal(S.miss[other].state, 2, 'a recalled card moves to review');
  assert.ok(S.miss[other].due > '2024-06-11', 'a recalled card is rescheduled forward');
  Plan.missRecord(S, other, '2024-06-11');
  assert.equal(S.miss[other].ok, 0);
  assert.equal(Plan.missOk(S, other, '2024-06-12'), 'kept');
  assert.equal(Plan.missOk(S, other, '2024-06-13'), 'resolved');
  assert.equal(S.miss[other], undefined);
  assert.equal(Plan.missOk(S, other), '');
  assert.equal(Plan.missResolve(S, other), false);
  assert.equal(Plan.missResolve(S, key), true);
  assert.equal(S.miss[key], undefined);
});

test('a v50 mistake row migrates to FSRS fields without losing what is saved', () => {
  const Plan = planContext();
  const S = { days: {}, learned: [], miss: { 'wfd:123061': { n: 3, last: '2024-06-01', due: '2024-06-08', ok: 0 } } };
  const row = Plan.missEnsure(S)['wfd:123061'];
  assert.equal(row.n, 3);
  assert.equal(row.last, '2024-06-01');
  assert.equal(row.due, '2024-06-08', 'the saved due date survives the upgrade');
  assert.equal(row.s, 7, 'the old 1/3/7 gap becomes the initial stability');
  assert.equal(row.d, 5, 'a migrated row gets the neutral difficulty');
  assert.equal(row.state, 2, 'a migrated row counts as being in review');
  assert.equal(row.reps, 3);
  assert.equal(row.lapses, 2);
  assert.equal(Number.isFinite(row.s) && Number.isFinite(row.d), true, 'no NaN after migration');

  // Forgetting a review card lowers its stability and counts a lapse.
  const lapse = Plan.missRecord(S, 'wfd:123061', '2024-06-09');
  assert.equal(lapse.state, 3, 'a forgotten review card goes to relearning');
  assert.ok(lapse.s < 7, 'forgetting shortens stability');
  assert.equal(S.miss['wfd:123061'].lapses, 3);

  // Recalling it again moves it back to review and pushes the due date out.
  Plan.missOk(S, 'wfd:123061', '2024-06-12');
  const recalled = S.miss['wfd:123061'];
  assert.equal(recalled.state, 2);
  assert.ok(recalled.s > lapse.s, 'recall grows stability again');
  assert.ok(recalled.due > '2024-06-12');
});

test('a card missed four times in a row gets a two-day cooldown instead of coming back every day', () => {
  const Plan = planContext();
  assert.equal(Plan.MISS_COOLDOWN_AFTER, 4);
  assert.equal(Plan.MISS_COOLDOWN_DAYS, 2);
  const S = { days: {}, learned: [] };
  const key = Plan.missKey('quiz', 'stubborn');
  const dues = ['2024-06-01', '2024-06-02', '2024-06-03', '2024-06-04']
    .map(day => Plan.missRecord(S, key, day).due);
  assert.deepEqual(dues.slice(0, 3), ['2024-06-02', '2024-06-03', '2024-06-04'], 'the first three misses are due tomorrow');
  assert.equal(dues[3], '2024-06-06', 'the fourth miss parks the card for two days');
  assert.equal(S.miss[key].wr, 4);
  assert.equal(Plan.missRows(S)[0].wr, 4, 'the row carries the streak so the UI can explain the cooldown');
  // One correct answer clears the streak, so the next miss is back to tomorrow.
  Plan.missOk(S, key, '2024-06-06');
  assert.equal(S.miss[key].wr, 0);
  const again = Plan.missRecord(S, key, '2024-06-08');
  assert.equal(again.due, '2024-06-09');
  assert.equal(again.wr, 1);
});

test('a word collected while reading is a new card, not a mistake', () => {
  const Plan = planContext();
  const S = { days: {}, learned: [] };
  const key = Plan.missKey('read', 'glance');
  const first = Plan.missCollect(S, key, '2024-06-10', { why: '阅读收词：The Faculty of Arts' });
  assert.equal(first.n, 0, 'a collected word has never been answered wrong');
  assert.equal(first.due, '2024-06-11');
  assert.equal(S.miss[key].n, 0);
  assert.equal(S.miss[key].state, 0, 'it starts as a new card');
  assert.equal(S.miss[key].reps, 0);
  assert.equal(S.miss[key].lapses, 0);
  assert.equal(S.miss[key].why, '阅读收词：The Faculty of Arts');
  // n = 0 rows must survive a normal read of the state, not be cleaned away.
  assert.equal(Object.keys(Plan.missEnsure(S)).length, 1);
  assert.equal(S.miss[key].n, 0);
  // It is its own source in the overview, separate from exercise mistakes.
  const overview = Plan.missOverview(S, '2024-06-12');
  assert.equal(overview.groups.read, 1);
  assert.equal(overview.groups.quiz, 0);
  assert.equal(overview.rows[0].collected, true);
  // Collecting the same word again never resets the row.
  const again = Plan.missCollect(S, key, '2024-06-11');
  assert.equal(again.existed, true);
  assert.equal(S.miss[key].n, 0);
  // The first real wrong answer turns it into a normal mistake row (n = 1).
  const wrong = Plan.missRecord(S, key, '2024-06-12');
  assert.equal(wrong.n, 1);
  assert.equal(S.miss[key].state, 1, 'new -> learning on the first wrong answer');
  assert.equal(S.miss[key].col, undefined, 'it is a plain mistake row now');
});

test('reading picks only accept a short English selection', () => {
  const { PTELogic } = load();
  assert.equal(PTELogic.readPick('  Glance  '), 'glance');
  assert.equal(PTELogic.readPick('"glance,"'), 'glance');
  assert.equal(PTELogic.readPick('break the ice'), 'break the ice');
  assert.equal(PTELogic.readPick('look forward to'), 'look forward to');
  assert.equal(PTELogic.readPick("don't"), "don't");
  assert.equal(PTELogic.readPick(''), '');
  assert.equal(PTELogic.readPick('   '), '');
  assert.equal(PTELogic.readPick('这是一个中文句子'), '');
  assert.equal(PTELogic.readPick('one two three four'), '', 'more than three words is not a word');
  assert.equal(PTELogic.readPick('a'), '', 'a single letter is not a word');
  assert.equal(PTELogic.readPick('He glanced at the clock and hurried out of the room before the meeting started'), '');
});

test('a collected word already in the book from another source is not added twice', () => {
  const Plan = planContext();
  const S = { days: {}, learned: [] };
  Plan.missRecord(S, Plan.missKey('quiz', 'glance'), '2024-06-10');
  const res = Plan.missCollect(S, Plan.missKey('read', 'glance'), '2024-06-11');
  assert.equal(res.existed, true, 'the word is already in the book');
  assert.equal(res.cross, true, 'it came from a different source');
  assert.equal(res.source, 'quiz');
  assert.equal(Object.keys(S.miss).length, 1, 'no second row for the same word');
  assert.equal(S.miss['quiz:glance'].n, 1, 'the quiz row is untouched');
  assert.equal(S.miss['read:glance'], undefined);
});

test('the WFD makeup drill asks only for the words that were missed', () => {
  const { PTELogic } = load();
  const expected = 'Students need a plan before the exam starts';
  assert.equal(JSON.stringify(PTELogic.wfdMakeup(expected, 'Students need before the starts')), JSON.stringify(['a', 'plan', 'exam']));
  assert.equal(JSON.stringify(PTELogic.wfdMakeup(expected, expected)), '[]', 'a clean attempt needs no drill');
  assert.equal(JSON.stringify(PTELogic.wfdMakeup(expected, expected + ' okay')), '[]', 'extra words are not re-typed');
  assert.equal(PTELogic.wfdWordOk('plan', ' Plan '), true);
  assert.equal(PTELogic.wfdWordOk('plan', 'plans'), false);
  assert.equal(PTELogic.wfdWordOk("don't", 'Don\u2019t'), true);
  assert.equal(PTELogic.wfdWordOk('', ''), false);
});

test('finishing the makeup drill annotates the row without rescheduling or recounting it', () => {
  const Plan = planContext();
  const S = { days: {}, learned: [] };
  const key = Plan.missKey('wfd', '123061');
  const first = Plan.missRecord(S, key, '2024-06-10');
  assert.equal(Plan.missAnnotate(S, key, '补敲完成'), true);
  assert.equal(S.miss[key].n, 1, 'the mistake count is unchanged');
  assert.equal(S.miss[key].due, first.due, 'the due date is unchanged');
  assert.equal(S.miss[key].why, '补敲完成');
  // A clean re-sit keeps the row on the first correct answer (it retires after two)
  // and pushes the due date out through FSRS.
  assert.equal(Plan.missOk(S, key, '2024-06-12'), 'kept');
  assert.equal(S.miss[key].ok, 1);
  assert.ok(S.miss[key].due > '2024-06-12', 'the interval grows after a clean re-sit');
  assert.equal(Plan.missAnnotate(S, 'wfd:nope', 'x'), false);
});

// The v51 upgrade changes when an item comes back, so the size of the "due
// today" queue changes too. This pins that change: the same deterministic
// learner runs through both schedulers for 60 days and the queues are compared.
// Measured when the FSRS scheduler landed (2026-12-02):
//   3 misses/day, 60% correct -> fsrs 715 vs ladder 363 (x1.97), peaks 17 vs 11
//   2 misses/day, 70% correct -> fsrs 438 vs ladder 354 (x1.24), peaks  9 vs  9
//   3 misses/day, 80% correct -> fsrs 493 vs ladder 379 (x1.30), peaks  9 vs 10
// So the queue grows with the failure rate, up to about double on a hard run.
// The bands below are the guard against a future change quietly multiplying it.
test('the FSRS due queue stays in the same ballpark as the v50 ladder', () => {
  const Plan = planContext();

  function simulate(newPerDay, correctPct) {
    const keys = [];
    for (let i = 0; i < 40; i++) keys.push(Plan.missKey('quiz', 'k' + i));
    const answer = (index, dayIndex) => ((index * 7 + dayIndex * 3) % 10) < correctPct;
    const gap = n => (n <= 1 ? 1 : n === 2 ? 3 : 7);

    // FSRS
    const S = { days: {}, learned: [] };
    let fsrsTotal = 0;
    let fsrsPeak = 0;
    let day = '2024-06-01';
    for (let d = 0; d < 60; d++) {
      for (let j = 0; j < newPerDay; j++) Plan.missRecord(S, keys[(d * 7 + j) % 40], day);
      const due = Plan.missingToday(S, day);
      fsrsTotal += due.length;
      fsrsPeak = Math.max(fsrsPeak, due.length);
      due.forEach(row => {
        const index = keys.indexOf(row.key);
        if (answer(index, d)) Plan.missOk(S, row.key, day);
        else Plan.missRecord(S, row.key, day);
      });
      day = Plan.addDays(day, 1);
    }

    // v50 ladder, reimplemented here so the comparison does not depend on the
    // legacy exports having stayed untouched.
    const rows = {};
    const miss = (key, date) => {
      const row = rows[key] || { n: 0 };
      row.n += 1;
      row.last = date;
      row.due = Plan.addDays(date, gap(row.n));
      row.ok = 0;
      rows[key] = row;
    };
    const good = key => {
      const row = rows[key];
      row.ok = (row.ok || 0) + 1;
      if (row.ok >= 2) delete rows[key];
    };
    let ladderTotal = 0;
    let ladderPeak = 0;
    let date = '2024-06-01';
    for (let d = 0; d < 60; d++) {
      for (let j = 0; j < newPerDay; j++) miss(keys[(d * 7 + j) % 40], date);
      const due = Object.keys(rows).filter(key => rows[key].due <= date);
      ladderTotal += due.length;
      ladderPeak = Math.max(ladderPeak, due.length);
      due.forEach(key => {
        const index = keys.indexOf(key);
        if (answer(index, d)) good(key);
        else miss(key, date);
      });
      date = Plan.addDays(date, 1);
    }
    return { fsrsTotal, ladderTotal, fsrsPeak, ladderPeak, ratio: fsrsTotal / ladderTotal };
  }

  const mild = simulate(2, 7);
  assert.ok(mild.ratio >= 0.9 && mild.ratio <= 1.6, `a steady learner stays close to the old queue (x${mild.ratio.toFixed(2)})`);
  assert.ok(mild.fsrsPeak <= mild.ladderPeak + 4, 'the daily peak does not balloon on a steady learner');

  const hard = simulate(3, 6);
  assert.ok(hard.ratio >= 1.0 && hard.ratio <= 2.2, `a struggling learner queues more, but bounded (x${hard.ratio.toFixed(2)})`);
  assert.ok(hard.fsrsPeak <= 30, 'the daily queue stays a size a person can clear');

  const mixed = simulate(3, 8);
  assert.ok(mixed.ratio >= 0.9 && mixed.ratio <= 1.6, `a strong learner is not punished by the scheduler (x${mixed.ratio.toFixed(2)})`);
});

test('mistake book overview counts every source and only lists what is due', () => {
  const Plan = planContext();
  const S = { days: {}, learned: [] };
  const day = '2024-06-01';
  Plan.missRecord(S, Plan.missKey('quiz', 'apple'), day);
  Plan.missRecord(S, Plan.missKey('quiz', 'pear'), day);
  Plan.missRecord(S, Plan.missKey('wfd', '123061'), day);
  Plan.missRecord(S, Plan.missKey('rs', 'rs-020743'), day);
  Plan.missRecord(S, Plan.missKey('ra', 'p1'), day);
  Plan.missRecord(S, Plan.missKey('swt', 's1'), day);
  Plan.missRecord(S, Plan.missKey('wfd', 'future'), '2024-06-10');
  const overview = Plan.missOverview(S, '2024-06-10');
  assert.equal(JSON.stringify(overview.groups), JSON.stringify({ quiz: 2, wfd: 2, rs: 1, ra: 1, swt: 1, spell: 0, sgd: 0, read: 0, write: 0, speak: 0 }));
  assert.equal(overview.total, 7);
  assert.equal(overview.due, 6);
  assert.equal(overview.dueRows.some(row => row.id === 'future'), false);
  assert.equal(overview.rows[0].key, 'quiz:apple', 'oldest due date first');
  Plan.missResolve(S, 'quiz:pear');
  assert.equal(Plan.missOverview(S, '2024-06-10').groups.quiz, 1);
});

// --- UK/US spelling drills (pte-spelling.js) -------------------------------
function spellingContext(extra = []) {
  const context = { console };
  vm.createContext(context);
  for (const file of extra) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  vm.runInContext(
    fs.readFileSync(path.join(root, 'pte-spelling.js'), 'utf8') +
    '\nglobalThis.PTE_SPELLING = PTE_SPELLING;\nglobalThis.PTESpell = PTESpell;\n',
    context
  );
  return context;
}

const spellCtx = spellingContext();
const SPELLING = spellCtx.PTE_SPELLING;
const Spell = spellCtx.PTESpell;

test('spelling bank holds at least 150 unique, lowercase UK/US pairs and no lesson text', () => {
  const seenRules = new Set();
  const seenUk = new Set();
  for (const rule of SPELLING.rules) {
    assert.ok(rule.id && rule.title && rule.hint, 'every rule needs id/title/hint');
    assert.equal(seenRules.has(rule.id), false, 'rule id repeated: ' + rule.id);
    seenRules.add(rule.id);
    assert.ok(rule.hint.length <= 120, 'hint stays one short line: ' + rule.id);
    assert.ok(rule.pairs.length > 0);
    for (const pair of rule.pairs) {
      assert.match(pair.uk, /^[a-z]+$/, 'lowercase UK spelling: ' + pair.uk);
      assert.match(pair.us, /^[a-z]+$/, 'lowercase US spelling: ' + pair.us);
      assert.notEqual(pair.uk, pair.us);
      assert.equal(seenUk.has(pair.uk), false, 'duplicate UK word: ' + pair.uk);
      seenUk.add(pair.uk);
    }
  }
  assert.ok(SPELLING.count >= 150, 'expected at least 150 pairs, got ' + SPELLING.count);
  assert.equal(SPELLING.all.length, SPELLING.count);
  assert.equal(new Set(SPELLING.all.map(pair => pair.uk + '|' + pair.us)).size, SPELLING.count);
  for (const pair of SPELLING.all) {
    assert.equal(seenRules.has(pair.rule), true, 'flattened row points at a rule');
    assert.equal(typeof pair.title, 'string');
  }
  // Same-meaning word swaps are reference only and stay out of the drills.
  assert.ok(SPELLING.extras.length > 0);
  for (const extra of SPELLING.extras) {
    assert.notEqual(extra.uk, extra.us);
    assert.match(extra.note, /同义/);
    assert.equal(SPELLING.all.some(pair => pair.uk === extra.uk && pair.us === extra.us), false);
  }
  const source = fs.readFileSync(path.join(root, 'pte-spelling.js'), 'utf8');
  assert.equal(source.includes('大西瓜'), false, 'no course branding in the public repo');
  assert.equal(/[\u4e00-\u9fff]{40,}/.test(source), false, 'no copied prose paragraphs');
});

test('spelling drills grade case-insensitively and always offer four unique options', () => {
  assert.equal(Spell.norm('  COLOUR '), 'colour');
  assert.equal(Spell.norm('colour.'), 'colour');
  assert.equal(Spell.check(' COLOR ', 'color'), true);
  assert.equal(Spell.check('color', 'colour'), false);
  assert.equal(Spell.check('', 'color'), false);
  assert.equal(Spell.pair('colour').us, 'color');
  assert.equal(Spell.pair('nope'), null);
  assert.equal(Spell.rule('our-or').title, '-our / -or');
  for (const pair of SPELLING.all) {
    for (const dir of ['uk2us', 'us2uk']) {
      const options = Spell.options(pair, dir);
      assert.equal(options.length, 4);
      assert.equal(new Set(options).size, 4);
      assert.ok(options.includes(dir === 'uk2us' ? pair.us : pair.uk));
      assert.equal(options.every(word => /^[a-z]+$/.test(word)), true);
    }
  }
});

test('a wrong spelling enters the shared mistake book under source spell', () => {
  const ctx = spellingContext(['study-plan.js']);
  const Plan = ctx.StudyPlan;
  const S = { days: {}, learned: [] };
  assert.ok(Plan.MISS_SOURCES.indexOf('spell') >= 0, 'spell is a registered source');
  assert.equal(Plan.MISS_LABEL.spell, '拼写');
  assert.ok(Plan.MISS_SOURCES.indexOf('read') >= 0, 'read is a registered source');
  assert.equal(Plan.MISS_LABEL.read, '阅读收词');
  assert.equal(ctx.PTESpell.mark('colour', true, S), true);
  assert.equal(S.miss['spell:colour'].n, 1);
  assert.equal(S.miss['spell:colour'].due, Plan.addDays(Plan.localDate(new Date()), 1));
  assert.equal(Plan.missOverview(S, Plan.localDate(new Date())).groups.spell, 1);
  assert.equal(ctx.PTESpell.mark('colour', false, S), true);
  assert.equal(S.miss['spell:colour'].ok, 1);
  assert.equal(ctx.PTESpell.mark('colour', false, S), true);
  assert.equal(S.miss['spell:colour'], undefined, 'two correct answers retire the row');
  assert.equal(ctx.PTESpell.mark('', true, S), false);
  assert.equal(ctx.PTESpell.mark('colour', true, null), false);
});

test('the 拼写 module is wired into the PTE tab and the precache list', () => {
  const app = fs.readFileSync(path.join(root, 'pte-app.js'), 'utf8');
  const logic = fs.readFileSync(path.join(root, 'pte-logic.js'), 'utf8');
  const plan = fs.readFileSync(path.join(root, 'study-plan.js'), 'utf8');
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const version = (index.match(/<small\s+id="ver"[^>]*>v(\d+)</) || [])[1];
  assert.ok(version);
  assert.match(app, /btn\('spell', '拼写'\)/);
  assert.match(app, /window\.pteSpellView/);
  assert.match(app, /PTESpell\.click/);
  assert.match(app, /PTESpell\.focus/);
  assert.match(logic, /st\.mode !== 'spell'/);
  assert.match(plan, /'spell'/);
  assert.match(plan, /拼写/);
  // The drill data ships in the precached file, so every pair is available offline.
  assert.match(index, new RegExp('pte-spelling\\.js\\?v=' + version));
  assert.match(sw, new RegExp('pte-spelling\\.js\\?v=' + version));
});

// --- Sentence skeletons (pte-templates.js) and the SGD drill (pte-sgd.js) ---

function templateContext(extra = []) {
  const context = { console };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'pte-templates.js'), 'utf8'), context);
  for (const file of extra) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  return context;
}

const TPL = templateContext().PTETemplate;
const TPL_DATA = TPL.data;

test('skeleton data is self-made scaffolding: fixed counts, slots, short hints', () => {
  assert.ok(TPL_DATA.note && /自写/.test(TPL_DATA.note), 'a provenance note is shown with the panels');
  assert.deepEqual([...TPL.weSections], ['intro', 'body', 'conclusion']);
  assert.equal(TPL_DATA.we.intro.length, 3);
  assert.equal(TPL_DATA.we.body.length, 4);
  assert.equal(TPL_DATA.we.conclusion.length, 2);
  assert.equal(TPL_DATA.we.checklist.length, 6);
  assert.equal(TPL_DATA.swt.frames.length, 4);
  assert.equal(TPL_DATA.swt.tips.length, 4);
  const seenIds = new Set();
  const collect = rows => rows.forEach(row => {
    assert.ok(row.id, 'every frame needs an id');
    assert.equal(seenIds.has(row.id), false, 'frame id repeated: ' + row.id);
    seenIds.add(row.id);
    assert.ok(row.frame && row.hint, row.id + ' needs a frame and a hint');
  });
  collect(TPL_DATA.we.intro);
  collect(TPL_DATA.we.body);
  collect(TPL_DATA.we.conclusion);
  collect(TPL_DATA.swt.frames);
  // One set per chart type, four lines each: opening, trend, comparison, closing.
  const types = TPL.diTypes();
  assert.deepEqual(Array.from(types.map(type => type.id)), ['line', 'bar', 'pie', 'process']);
  for (const type of types) {
    assert.ok(type.name, type.id + ' needs a display name');
    for (const key of ['opening', 'trend', 'comparison', 'closing']) {
      assert.ok(type[key], type.id + ' is missing ' + key);
      assert.match(type[key], /\[[^\]]+\]/, type.id + ' ' + key + ' needs a fill-in slot');
    }
  }
  assert.equal(TPL.diType('bar').id, 'bar');
  assert.equal(TPL.diType('nope'), null);
  // SGD: six self-made briefs, one three-blank template and a three-row self-check each.
  assert.equal(TPL_DATA.sgd.items.length, 6);
  assert.equal(TPL_DATA.sgd.self.length, 3);
  for (const item of TPL_DATA.sgd.items) {
    assert.ok(item.zh, item.id + ' needs a topic line');
    assert.ok(item.brief.length >= 3, item.id + ' needs the speakers brief');
    assert.equal(TPL.blanks(item.template).length, 3, item.id + ' needs three blanks');
    assert.equal(item.blanks.length, 3, item.id + ' needs three blank hints');
  }
  // No hint is longer than two sentences, and nothing reads like copied prose.
  const hints = TPL.hints();
  assert.ok(hints.length >= 30, 'expected the hints of every panel, got ' + hints.length);
  for (const hint of hints) {
    const sentences = hint.split(/[.!?。！？]+/).map(text => text.trim()).filter(Boolean);
    assert.ok(sentences.length <= 2, 'hint has more than two sentences: ' + hint);
    assert.ok(hint.length <= 180, 'hint is not a paragraph: ' + hint);
    assert.equal(/[\u4e00-\u9fff]{30,}/.test(hint), false, 'no copied Chinese prose: ' + hint);
  }
  // The {{n}} templates split into text and blanks in order.
  assert.deepEqual(Array.from(TPL.parts('A {{1}} B {{2}} C').map(seg => seg.b || seg.t)), ['A ', '1', ' B ', '2', ' C']);
  assert.deepEqual(Array.from(TPL.blanks('no blanks here')), []);
});

function viewContext() {
  const context = { console, window: {}, document: { addEventListener() {} } };
  vm.createContext(context);
  context.$ = () => ({ addEventListener() {} });
  context.esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  context.pteModes = () => '';
  context.pteFocusNote = () => '';
  context.pteRefresh = () => {};
  context.save = () => {};
  context.pteState = () => ({ we: {}, sgd: {} });
  vm.runInContext(fs.readFileSync(path.join(root, 'pte-logic.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'pte-we.js'), 'utf8') + '\nglobalThis.PTE_WE = PTE_WE;\n', context);
  vm.runInContext(fs.readFileSync(path.join(root, 'pte-templates.js'), 'utf8'), context);
  for (const file of ['pte-we-ui.js', 'pte-speak-ui.js', 'pte-sgd.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  }
  return context;
}

test('the 21-day plan view renders the unlock grid, the stats and the day question', () => {
  const rendered = viewContext();
  rendered.TK = '2024-06-01';
  const html = rendered.pteWeView({ we: { view: 'plan', plan: { done: {} }, planOpen: 0 } });
  assert.match(html, /WE 21 天计划/);
  assert.match(html, /已练 <b>0\/21<\/b>/);
  assert.match(html, /连续 <b>0<\/b> 天/);
  assert.match(html, /完成度 <b>0%<\/b>/);
  assert.match(html, /未练 <b>21<\/b> 天/);
  assert.equal((html.match(/data-we-act="plan-open"/g) || []).length, 21);
  assert.match(html, /class="we-day open" data-we-act="plan-open" data-day="1"/);
  assert.match(html, /class="we-day lock" data-we-act="plan-open" data-day="2" disabled/);
  assert.match(html, /课程设置中应该包括让学生学习几个世纪前的戏剧吗？/);
  assert.match(html, /第 1 天 · 教育/);
  assert.match(html, /字数 200–300 · 时间 20 分钟/);
  assert.match(html, /标记「第 1 天」练完/);
  assert.match(html, /20 分钟，200–300 词/);
  const done = rendered.pteWeView({ we: { view: 'plan', plan: { done: { 1: '2024-06-01' } }, planOpen: 2 } });
  assert.match(done, /已练 <b>1\/21<\/b>/);
  assert.match(done, /连续 <b>1<\/b> 天/);
  assert.match(done, /标记「第 2 天」练完/);
  assert.match(done, /class="we-day done" data-we-act="plan-open" data-day="1"/);
});

test('the three skeleton panels render their frames without any model essay', () => {
  const rendered = viewContext();
  vm.runInContext('globalThis.WE_HTML = pteWeView({ we: { view: "skel" } });', rendered);
  const we = rendered.WE_HTML;
  assert.match(we, /WE 模版骨架 · 写作公式/);
  assert.match(we, /Intro 开头骨架 · 3 条/);
  assert.match(we, /Body 主体骨架 · 4 条/);
  assert.match(we, /Conclusion 结尾骨架 · 2 条/);
  assert.match(we, /交卷前自查清单 · 6 条/);
  assert.equal((we.match(/class="skel-frame"/g) || []).length, 9, 'nine WE frames, no sample essay');
  for (const item of TPL_DATA.we.intro) assert.ok(we.includes(item.frame), 'missing intro frame ' + item.id);
  vm.runInContext('globalThis.SWT_HTML = swtSkeletonHtml();', rendered);
  const swt = rendered.SWT_HTML;
  assert.match(swt, /一句话骨架 · 4 条句式 \+ 4 条提示/);
  assert.equal((swt.match(/class="skel-frame"/g) || []).length, 4);
  for (const tip of TPL_DATA.swt.tips) assert.ok(swt.includes(tip), 'missing SWT tip: ' + tip);
  vm.runInContext('globalThis.DI_HTML = diSkeletonHtml({ type: "bar" });', rendered);
  const di = rendered.DI_HTML;
  assert.match(di, /按图型的口述骨架 · 当前 柱状图 Bar/);
  for (const label of ['开头句', '趋势 / 推进', '比较', '结尾']) assert.ok(di.includes(label), 'missing DI label ' + label);
  for (const type of TPL_DATA.di.types) assert.ok(di.includes(type.name), 'missing DI type ' + type.id);
});

test('the SGD view renders a three-blank template and the structure self-check', () => {
  const rendered = viewContext();
  vm.runInContext('globalThis.SGD_HTML = pteSgdView({ sgd: {} });', rendered);
  const html = rendered.SGD_HTML;
  assert.match(html, /SGD 小组讨论总结 · Summarize Group Discussion/);
  assert.match(html, /SGD 一句话模版/);
  assert.match(html, /结构自评/);
  assert.equal((html.match(/data-sgd-blank="\d"/g) || []).length, 3, 'three fill-in blanks');
  assert.match(html, /data-sgd-act="sgd-self"/);
  assert.match(html, /data-sgd-act="sgd-done"/);
  assert.match(html, /data-sgd-act="sgd-next"/);
  assert.match(html, /data-sgd-act="sgd-reset"/);
  const item = TPL_DATA.sgd.items[0];
  assert.match(html, new RegExp('data-sgd-id="' + item.id + '"'));
  for (const line of item.brief) assert.ok(html.includes(line), 'missing brief line: ' + line);
  // The brief and the template are the only English shown; no transcript block.
  assert.equal(html.includes('lang="en"'), true);
});

test('SGD structure self-check feeds the shared mistake book', () => {
  const context = { console };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'study-plan.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'pte-templates.js'), 'utf8'), context);
  vm.runInContext(
    fs.readFileSync(path.join(root, 'pte-sgd.js'), 'utf8') + '\nglobalThis.PTESgd = PTESgd;\n',
    context
  );
  vm.runInContext(`
    globalThis.S = { days: {}, learned: [] };
    globalThis.pteMark = function (source, id, wrong) {
      const key = StudyPlan.missKey(source, id);
      if (!key) return;
      if (wrong) StudyPlan.missRecord(S, key, StudyPlan.localDate(new Date()));
      else StudyPlan.missOk(S, key);
    };
  `, context);
  const Sgd = context.PTESgd;
  const rows = Sgd.selfRows();
  assert.deepEqual(Array.from(rows.map(row => row.k)), ['open', 'cover', 'close']);
  const st = { pte: {} };
  const bag = Sgd.ensure(st);
  assert.equal(Object.keys(bag.answers).length, 0);
  assert.equal(Object.keys(bag.self).length, 0);
  assert.equal(bag.idx, 0);
  assert.equal(Sgd.current(st).id, Sgd.items()[0].id);
  // A worst tier is a mistake, two good answers retire the row.
  Sgd.mark(st, 'sgd-lecture-recording', rows, { open: 1 }, 1);
  assert.equal(context.S.miss['sgd:sgd-lecture-recording'].n, 1);
  const plan = context.StudyPlan;
  assert.equal(plan.missOverview(context.S, plan.localDate(new Date())).groups.sgd, 1);
  Sgd.mark(st, 'sgd-lecture-recording', rows, { open: 2, cover: 2, close: 2 }, 2);
  Sgd.mark(st, 'sgd-lecture-recording', rows, { open: 2, cover: 2, close: 2 }, 2);
  assert.equal(context.S.miss['sgd:sgd-lecture-recording'], undefined);
  // A bag saved before this module existed still loads clean.
  const old = { pte: { sgd: { answers: { gone: { 1: 'x' } }, idx: 99 } } };
  const fixed = Sgd.ensure(old);
  assert.equal(Object.keys(fixed.answers).length, 0);
  assert.equal(fixed.idx, 0);
});

test('v46 wires the skeleton panels and the SGD drill into the PTE tab without touching v45', () => {
  const app = fs.readFileSync(path.join(root, 'pte-app.js'), 'utf8');
  const logic = fs.readFileSync(path.join(root, 'pte-logic.js'), 'utf8');
  const weUi = fs.readFileSync(path.join(root, 'pte-we-ui.js'), 'utf8');
  const speakUi = fs.readFileSync(path.join(root, 'pte-speak-ui.js'), 'utf8');
  const plan = fs.readFileSync(path.join(root, 'study-plan.js'), 'utf8');
  const shell = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const version = (index.match(/<small\s+id="ver"[^>]*>v(\d+)</) || [])[1];
  assert.ok(Number(version) >= 46, 'v45 landing plus this change is v46 or later');
  for (const file of ['pte-templates.js', 'pte-sgd.js']) {
    assert.match(index, new RegExp(file.replace('.', '\\.') + '\\?v=' + version));
    assert.match(sw, new RegExp(file.replace('.', '\\.') + '\\?v=' + version));
  }
  assert.match(app, /btn\('sgd', 'SGD'\)/);
  assert.match(app, /window\.pteSgdView/);
  assert.match(app, /PTESgd\.click/);
  assert.match(app, /PTESgd\.focus/);
  assert.match(logic, /st\.mode !== 'sgd'/);
  assert.match(logic, /we\.view !== 'skel'/);
  assert.match(weUi, /btn\('skel', '模版骨架'\)/);
  assert.match(weUi, /function weSkeleton/);
  assert.match(speakUi, /function swtSkeletonHtml/);
  assert.match(speakUi, /function diSkeletonHtml/);
  assert.match(plan, /'sgd', 'read', 'write', 'speak'\]/);
  assert.match(plan, /sgd: 'SGD'/);
  assert.match(shell, /source==='sgd'/);
  // The v45 spelling module and its mistake-book source must still be there.
  assert.match(app, /btn\('spell', '拼写'\)/);
  assert.match(app, /window\.pteSpellView/);
  assert.match(plan, /spell: '拼写'/);
});

test('v47 wires the 21-day plan into WE without disturbing spelling, skeletons or SGD', () => {
  const weUi = fs.readFileSync(path.join(root, 'pte-we-ui.js'), 'utf8');
  const weData = fs.readFileSync(path.join(root, 'pte-we.js'), 'utf8');
  const logic = fs.readFileSync(path.join(root, 'pte-logic.js'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'pte-app.js'), 'utf8');
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const version = (index.match(/<small\s+id="ver"[^>]*>v(\d+)</) || [])[1];
  assert.ok(Number(version) >= 47, 'v47 landing plus later changes are v47 or later');
  assert.match(weUi, /btn\('plan', '21 天'\)/);
  assert.match(weUi, /function wePlanView/);
  assert.match(weUi, /function wePlanQ/);
  assert.match(weUi, /data-we-act="plan-open"/);
  assert.match(weUi, /data-we-act="plan-done"/);
  assert.match(weUi, /data-we-act="plan-essay"/);
  assert.match(weData, /planTotal: 21/);
  assert.match(weData, /planNote:/);
  assert.match(logic, /function wePlan\(/);
  assert.match(logic, /wePlan: wePlan/);
  assert.match(logic, /we\.view !== 'plan'/);
  assert.match(logic, /we\.plan\.done/);
  for (const file of ['pte-we.js', 'pte-we-ui.js', 'pte-logic.js', 'style.css']) {
    assert.match(index, new RegExp(file.replace('.', '\\.') + '\\?v=' + version), file + ' in index.html');
    assert.match(sw, new RegExp(file.replace('.', '\\.') + '\\?v=' + version), file + ' in sw.js');
  }
  assert.match(sw, new RegExp("const C='ep-v" + version + "'"));
  // v45 spelling and v46 skeletons / SGD stay wired in the same tab.
  assert.match(app, /btn\('spell', '拼写'\)/);
  assert.match(app, /btn\('sgd', 'SGD'\)/);
  assert.match(weUi, /btn\('skel', '模版骨架'\)/);
  assert.match(logic, /we\.view !== 'skel'/);
  assert.match(logic, /st\.mode !== 'sgd'/);
});

test('the 8-炸 plan and the listening plan keep real numbers and two-sentence tips', () => {
  const context = { console };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'study-plan.js'), 'utf8'), context);
  const data = context.StudyPlan;
  const joel = data.PLAN_JOEL;
  const listen = data.PLAN_LISTENING;

  // Own wording only: no institution name, no marketing line, no copied prose.
  const plan = JSON.stringify({ joel: joel, listen: listen });
  for (const banned of ['大西瓜', '培生', '课程', '折扣', '扫码', '报名', '微信', '群聊', '机构', '独家']) {
    assert.equal(plan.includes(banned), false, 'plan data must not carry "' + banned + '"');
  }

  // 8-炸 table: four skills, the source's section totals, and the 题型/时长/每日量 triple.
  assert.equal(joel.id, 'joel');
  assert.equal(joel.target, '四项 79+（8 炸）');
  assert.equal(joel.total, '7–9 小时/天');
  assert.deepEqual(Array.from(joel.sections.map(section => section.name)), ['口语', '写作', '阅读', '听力']);
  assert.deepEqual(Array.from(joel.sections.map(section => section.time)), ['2–3 小时', '2 小时', '2 小时', '1–2 小时']);
  const rows = joel.sections.flatMap(section => section.rows);
  assert.equal(rows.length, 18);
  for (const row of rows) {
    assert.ok(row.type && row.time && row.amount && row.tip, 'incomplete plan row: ' + JSON.stringify(row));
  }
  const byType = {};
  rows.forEach(row => { byType[row.type] = row; });
  assert.equal(byType['RA'].time, '早晚各 10 分钟');
  assert.equal(byType['RA'].amount, '精练 2 段');
  assert.equal(byType['RS'].amount, '50 句');
  assert.equal(byType['DI'].amount, '1 类图 2 张');
  assert.equal(byType['ASQ'].amount, '10 题');
  assert.equal(byType['SGD'].amount, '3 题');
  assert.equal(byType['SWT'].time, '60 分钟');
  assert.equal(byType['Essay'].amount, '3 题');
  assert.equal(byType['FIB（R&W）'].amount, '10 题');
  assert.equal(byType['RO'].amount, '10 题');
  assert.equal(byType['SST'].amount, '2 题');
  assert.equal(byType['WFD'].amount, '50 句');
  assert.equal(byType['FIB（听力）'].time, '10 分钟');

  // Listening plan: 5–10 items a day, four rounds, first round's four steps.
  assert.equal(listen.id, 'listen');
  assert.match(listen.daily, /5–10 题/);
  assert.match(listen.time, /20–30 分钟/);
  assert.equal(listen.materials.length, 3);
  assert.deepEqual(Array.from(listen.rounds.map(round => round.name)), ['第一轮', '第二轮', '第三轮', '第 N 轮']);
  assert.equal(listen.rounds[0].steps.length, 4);
  assert.equal(listen.rounds[1].steps.length, 2);
  assert.ok(listen.pitfalls.length >= 4, 'the pitfall list is the point of the card');
  listen.pitfalls.forEach(row => assert.ok(row.name && row.fix, 'pitfall needs a name and a fix'));

  // Every tip is at most two sentences, short, and never a copied paragraph.
  const tips = [
    ...rows.map(row => row.type + ' ' + row.tip),
    ...listen.materials,
    ...listen.rounds.flatMap(round => [round.goal, ...round.steps]),
    ...listen.pitfalls.flatMap(row => [row.name, row.fix]),
    joel.note,
    listen.note
  ];
  for (const tip of tips) {
    const sentences = tip.split(/[.!?。！？]+/).map(text => text.trim()).filter(Boolean);
    assert.ok(sentences.length <= 2, 'more than two sentences: ' + tip);
    assert.ok(tip.length <= 180, 'a tip must not be a paragraph: ' + tip);
    assert.equal(/[\u4e00-\u9fff]{30,}/.test(tip), false, 'looks like copied prose: ' + tip);
  }
});

function planRenderContext() {
  const context = { console };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'study-plan.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'study-plan-ui.js'), 'utf8'), context);
  return context;
}

test('the Progress plan cards render both tables collapsed and open on demand', () => {
  const rendered = planRenderContext();
  const closed = rendered.studyPlanCards({ joel: false, listen: false });
  assert.match(closed, /Joel 8 炸 · 每日练习计划/);
  assert.match(closed, /泛听 · 混动式每日建议/);
  assert.equal((closed.match(/class="card plan-card"/g) || []).length, 2, 'two plan cards');
  assert.equal((closed.match(/class="plan-body" id="plan-body-(?:joel|listen)" hidden/g) || []).length, 2, 'both start closed');
  assert.equal((closed.match(/data-plan-toggle="(?:joel|listen)"/g) || []).length, 2, 'two toggles');
  assert.equal((closed.match(/aria-expanded="false"/g) || []).length, 2, 'both toggles start collapsed');
  assert.equal((closed.match(/<th>题型<\/th><th>建议时长<\/th><th>每日练习量<\/th>/g) || []).length, 4, 'one table per skill');
  assert.equal((closed.match(/<tr><td>/g) || []).length, 18, 'every plan row renders');
  assert.match(closed, /<h4 class="plan-sec">口语 <small>2–3 小时<\/small><\/h4>/);
  assert.match(closed, /材料类型/);
  assert.match(closed, /做法（按轮次）/);
  assert.match(closed, /常见坑/);
  assert.equal(/onclick=|onload=/.test(closed), false, 'the cards print data only');

  const openJoel = rendered.studyPlanCards({ joel: true, listen: false });
  assert.equal((openJoel.match(/class="plan-body" id="plan-body-joel">/g) || []).length, 1, 'joel body opens');
  assert.match(openJoel, /aria-expanded="true"[^>]*>收起/, 'the joel toggle flips to 收起');
  assert.equal((openJoel.match(/class="plan-body" id="plan-body-listen" hidden/g) || []).length, 1, 'listen stays closed');
  const openBoth = rendered.studyPlanCards({ joel: true, listen: true });
  assert.equal((openBoth.match(/class="plan-body" id="plan-body-(?:joel|listen)">/g) || []).length, 2, 'both can be open');
});

test('v49 wires the plan cards into Progress without disturbing the other tabs', () => {
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const plan = fs.readFileSync(path.join(root, 'study-plan.js'), 'utf8');
  const ui = fs.readFileSync(path.join(root, 'study-plan-ui.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
  const version = (index.match(/<small\s+id="ver"[^>]*>v(\d+)</) || [])[1];
  assert.ok(Number(version) >= 49, 'this change lands as v49');
  assert.match(index, /study-plan-ui\.js\?v=\d+/);
  assert.match(sw, /study-plan-ui\.js\?v=\d+/);
  assert.match(sw, /const C='ep-v\d+'/);
  assert.match(plan, /PLAN_JOEL: PLAN_JOEL/);
  assert.match(plan, /PLAN_LISTENING: PLAN_LISTENING/);
  assert.match(ui, /data-plan-toggle/);
  assert.match(ui, /class="plan-body"/);
  assert.match(ui, /plan-body-' \+ plan\.id/);
  assert.match(ui, /root\.studyPlanCards = cards/);
  assert.match(app, /function planCards\(\)/);
  assert.match(app, /\$\{missBook\(\)\}\$\{planCards\(\)\}/, 'Progress tab appends the cards');
  assert.match(app, /body\.hidden=!PLAN_OPEN\[id\]/);
  assert.match(app, /aria-expanded/);
  assert.match(css, /\.plan-table/);
  assert.match(css, /\.plan-body\[hidden\]/);
  // v45 spelling, v46 skeletons/SGD, v47 WE 21-day view and the mistake book stay wired.
  const pteApp = fs.readFileSync(path.join(root, 'pte-app.js'), 'utf8');
  const weUi = fs.readFileSync(path.join(root, 'pte-we-ui.js'), 'utf8');
  const logic = fs.readFileSync(path.join(root, 'pte-logic.js'), 'utf8');
  assert.match(index, /id="tab-progress"/);
  assert.match(app, /StudyPlan\.missOverview/);
  assert.match(pteApp, /btn\('spell', '拼写'\)/);
  assert.match(pteApp, /btn\('sgd', 'SGD'\)/);
  assert.match(weUi, /btn\('plan', '21 天'\)/);
  assert.match(logic, /we\.plan\.done/);
});

test('synonym comparisons cover high-frequency words and leave the rest for later', () => {
  const context = { console };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'words.js'), 'utf8') + '\nglobalThis.WORDS = WORDS;\n', context);
  vm.runInContext(fs.readFileSync(path.join(root, 'synonyms.js'), 'utf8'), context);
  const bank = new Set(context.WORDS.map(word => String(word.w).trim().toLowerCase()));
  const seen = new Set();
  const optional = new Set(['gaze', 'peek']);
  assert.ok(context.SYNONYMS.groups.length >= 30);
  for (const group of context.SYNONYMS.groups) {
    assert.ok(group.line && /[\u3400-\u9fff]/.test(group.line));
    assert.ok(group.items.length >= 2 && group.items.length <= 4);
    for (const item of group.items) {
      const key = item.w.toLowerCase();
      assert.equal(seen.has(key), false);
      seen.add(key);
      assert.ok(item.zh && item.scene && item.tone && item.col && item.en && item.cn);
      assert.equal(/[\u3400-\u9fff]/.test(item.en), false);
      assert.ok(/[\u3400-\u9fff]/.test(item.cn));
      assert.ok(/[\u3400-\u9fff]/.test(item.scene));
      if (!optional.has(key)) assert.equal(bank.has(key), true, key);
    }
  }
  const glance = context.SYNONYMS.lookup('Glance');
  assert.ok(glance.items.some(item => item.w === 'stare'));
  assert.ok(glance.items.some(item => item.w === 'gaze'));
  assert.equal(context.SYNONYMS.lookup('  job '), context.SYNONYMS.lookup('job'));
  assert.equal(context.SYNONYMS.lookup('larger'), context.SYNONYMS.lookup('large'));
  assert.equal(context.SYNONYMS.lookup('biggest'), context.SYNONYMS.lookup('big'));
  assert.equal(context.SYNONYMS.lookup('jobs'), context.SYNONYMS.lookup('job'));
  assert.equal(context.SYNONYMS.lookup('stroller'), null);
  assert.equal(context.SYNONYMS.lookup('not-a-real-headword'), null);
  const ice = context.SYNONYMS.lookup('break the ice');
  assert.equal(ice.solo, true);
  assert.equal(ice.item.w, 'break the ice');
  const modest = context.SYNONYMS.lookup('modest');
  assert.equal(modest.solo, true);
  for (const item of context.SYNONYMS.solos) {
    const key = item.w.toLowerCase();
    assert.equal(seen.has(key), false, key);
    seen.add(key);
    assert.equal(bank.has(key), true, key);
    assert.ok(item.zh && item.scene && item.tone && item.col && item.en && item.cn);
    assert.equal(/[\u3400-\u9fff]/.test(item.en), false);
    assert.ok(/[\u3400-\u9fff]/.test(item.cn));
    assert.ok(/[\u3400-\u9fff]/.test(item.scene));
  }
  const covered = context.WORDS.filter(word => context.SYNONYMS.lookup(word.w)).length;
  assert.ok(covered >= 1000);
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(app, /同义词对比/);
  assert.match(app, /即将推出/);
  assert.match(app, /无常见同义词/);
  assert.match(app, /一句话区分/);
});

test('grammar path follows the DK guide in bank order', () => {
  const context = { console };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'words.js'), 'utf8') + '\nglobalThis.WORDS = WORDS;\n', context);
  vm.runInContext(fs.readFileSync(path.join(root, 'grammar.js'), 'utf8') + '\nglobalThis.GRAMMAR = GRAMMAR;\n', context);
  const book = context.WORDS.filter(word => String(word.c).startsWith('DK 英语语法指南 Grammar:'));
  assert.equal(context.GRAMMAR.length, book.length);
  assert.equal(context.GRAMMAR.length, 360);
  const chapters = [];
  for (let i = 0; i < book.length; i++) {
    const point = context.GRAMMAR[i];
    const chapter = String(book[i].c).split(': ').slice(1).join(': ');
    const mark = String(book[i].m).match(/^【([^】]+)】(.*)$/);
    assert.ok(mark, book[i].m);
    assert.equal(point.chapter, chapter);
    assert.equal(point.en, book[i].w);
    assert.equal(point.title, mark[1]);
    assert.equal(point.sub, mark[2].trim());
    if (chapters[chapters.length - 1] !== chapter) chapters.push(chapter);
  }
  assert.equal(context.GRAMMAR[0].title, '一般现在时');
  assert.equal(chapters[0], '时态');
  assert.equal(chapters[chapters.length - 1], '介词与连词');
  assert.equal(chapters.length, 12);
  const ui = fs.readFileSync(path.join(root, 'grammar-ui.js'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(ui, /下一知识点/);
  assert.match(ui, /S\.grammar/);
  assert.match(ui, /save\(\)/);
  assert.equal(ui.includes('例句'), false);
  assert.match(app, /grammarOpen/);
});

test('read aloud passages are real source text of about sixty words', () => {
  const context = unit(['pte-logic.js', 'pte-sst.js', 'pte-ra.js']);
  const ra = context.PTE_RA;
  const byId = Object.fromEntries(context.PTE_SST.items.map(item => [item.id, item]));
  assert.equal(ra.passages.length, 12);
  const ids = new Set();
  for (const passage of ra.passages) {
    assert.equal(ids.has(passage.id), false, passage.id);
    ids.add(passage.id);
    assert.ok(byId[passage.sourceId], passage.sourceId);
    assert.match(passage.note, /取自/);
    assert.ok(passage.words >= ra.minWords && passage.words <= ra.maxWords, passage.id + ' ' + passage.words);
    assert.equal(context.PTELogic.wordCount(passage.text), passage.words);
    assert.equal(/[\u3400-\u9fff]/.test(passage.text), false);
    assert.equal(tight(byId[passage.sourceId].transcript).includes(tight(passage.text)), true, passage.id);
  }
  // nothing is invented when a reading article has no body
  assert.equal(ra.fromRead([{ id: 'a', title: 'Empty', text: null }]).length, 0);
  assert.equal(ra.fromRead([]).length, 0);
  // a reading article with a real body becomes the first choice
  const fromRead = ra.fromRead([{
    id: '063020',
    title: 'Cities and roads',
    text: 'Cities added more roads to reduce congestion. The change did not cut traffic. Drivers simply made longer trips, and bus journeys slowed down. The evidence suggests that new lanes invite new cars rather than shortening the queue.'
  }]);
  assert.equal(fromRead.length, 1);
  assert.equal(fromRead[0].id, 'ra-read-063020');
  assert.equal(fromRead[0].note, '取自阅读原文');
  assert.equal(fromRead[0].sourceKind, '阅读原文');
  assert.ok(fromRead[0].words >= 20);
  assert.ok(fromRead[0].text.startsWith('Cities added more roads'));
  assert.equal(context.PTELogic.readSpan('', 60).words, 0);
  const span = context.PTELogic.readSpan('One two three. Four five six. Seven eight nine.', 4);
  assert.equal(span.text, 'One two three. Four five six.');
});

test('read aloud, describe image and written summary use the exam time limits', () => {
  assert.ok(PTELogic.RA_PREP_SEC >= 30 && PTELogic.RA_PREP_SEC <= 40);
  assert.equal(PTELogic.RA_READ_SEC, 40);
  assert.equal(PTELogic.DI_PREP_SEC, 25);
  assert.equal(PTELogic.DI_SPEAK_SEC, 40);
  assert.equal(PTELogic.SWT_SEC, 600);
  assert.equal(PTELogic.SWT_MIN, 5);
  assert.equal(PTELogic.SWT_MAX, 75);
  assert.equal(PTELogic.SP_SELF_MIN, 1);
  assert.equal(PTELogic.SP_SELF_MAX, 3);
  assert.equal(PTELogic.raNext('idle'), 'prep');
  assert.equal(PTELogic.raNext('prep'), 'read');
  assert.equal(PTELogic.raNext('read'), 'listen');
  assert.equal(PTELogic.raNext('listen'), 'assess');
  assert.equal(PTELogic.raNext('assess'), 'idle');
  assert.equal(PTELogic.raNext('nonsense'), 'idle');
  assert.equal(PTELogic.diNext('idle'), 'prep');
  assert.equal(PTELogic.diNext('prep'), 'speak');
  assert.equal(PTELogic.diNext('speak'), 'review');
  assert.equal(PTELogic.diNext('review'), 'idle');
  assert.equal(PTELogic.swtFit(0), 'short');
  assert.equal(PTELogic.swtFit(4), 'short');
  assert.equal(PTELogic.swtFit(5), 'ok');
  assert.equal(PTELogic.swtFit(75), 'ok');
  assert.equal(PTELogic.swtFit(76), 'over');
});

test('describe image charts are drawn offline as inline SVG in five forms', () => {
  const context = unit(['pte-logic.js', 'pte-di.js']);
  const charts = context.PTE_DI.charts;
  const types = new Set(charts.map(chart => chart.type));
  assert.ok(types.size >= 3);
  for (const type of ['bar', 'line', 'pie', 'table', 'flow']) assert.equal(types.has(type), true, type);
  assert.equal(context.PTE_DI.types.length, 5);
  for (const chart of charts) {
    assert.ok(chart.id && chart.title);
    assert.match(chart.note, /自制/);
    assert.ok(chart.structure && chart.structure.overview && chart.structure.conclusion);
    assert.ok(Array.isArray(chart.structure.features) && chart.structure.features.length >= 2);
    assert.ok(chart.model);
    const svg = context.PTELogic.svgChart(chart);
    assert.match(svg, /^<svg /);
    assert.match(svg, /role="img"/);
    assert.match(svg, /viewBox="0 0 340 210"/);
    assert.equal((svg.match(/<script/gi) || []).length, 0);
    assert.equal((svg.match(/<img/gi) || []).length, 0);
    if (chart.type === 'bar') assert.equal((svg.match(/<rect /g) || []).length, chart.values.length);
    if (chart.type === 'line') {
      assert.equal((svg.match(/<circle /g) || []).length, chart.values.length);
      assert.match(svg, /<polyline /);
    }
    if (chart.type === 'pie') assert.equal((svg.match(/<path /g) || []).length, chart.values.length);
    if (chart.type === 'table') assert.match(svg, /<text /);
    if (chart.type === 'flow') assert.equal((svg.match(/<rect /g) || []).length, chart.nodes.length);
  }
  const pie = charts.find(chart => chart.type === 'pie');
  assert.equal(pie.values.reduce((a, b) => a + b, 0), 100);
  assert.equal(context.PTELogic.svgChart({ type: 'unknown' }), '');
  const escaped = context.PTELogic.svgChart({ type: 'bar', title: 'a "b"', labels: ['<x>'], values: [1] });
  assert.match(escaped, /&lt;x&gt;/);
  assert.equal(escaped.includes('<x>'), false);
});

test('written summary bank reuses SST source text and marks self-made references', () => {
  const context = unit(['pte-logic.js', 'pte-sst.js', 'pte-swt.js']);
  const items = context.PTE_SWT.items;
  const byId = Object.fromEntries(context.PTE_SST.items.map(item => [item.id, item]));
  assert.equal(items.length, 10);
  const ids = new Set();
  for (const item of items) {
    assert.equal(ids.has(item.id), false, item.id);
    ids.add(item.id);
    const source = byId[item.sourceId];
    assert.ok(source && source.transcript, item.sourceId);
    assert.equal(item.ref_kind, 'self-made');
    assert.match(item.note, /自制/);
    assert.match(item.note, /不是官方答案/);
    assert.equal(/[\u3400-\u9fff]/.test(item.ref), false);
    const words = context.PTELogic.wordCount(item.ref);
    assert.ok(words >= context.PTE_SWT.minWords && words <= context.PTE_SWT.maxWords, item.id + ' ' + words);
    assert.equal(/[.!?].*[.!?]/.test(item.ref), false, item.id + ' must be one sentence');
    assert.equal(item.ref.trim(), item.ref);
  }
  assert.equal(context.PTE_SWT.minWords, context.PTELogic.SWT_MIN);
  assert.equal(context.PTE_SWT.maxWords, context.PTELogic.SWT_MAX);
  assert.equal(context.PTE_SWT.limitSec, context.PTELogic.SWT_SEC);
});

test('RA, DI and SWT progress is stored beside the existing PTE data', () => {
  const S = {
    learned: ['resilient'],
    days: { '2024-04-02': 1 },
    best: 4,
    pte: {
      wfdMem: { '123061': 1 },
      rep: 6,
      wfdCat: '学术场景',
      mode: 'read',
      ra: { self: { 'ra-100200': { f: 2, p: 3 } }, done: { 'ra-100200': 1 }, ord: 'num', extra: 'keep' },
      di: { self: { 'di-bar-faculty': { c: 9 } } },
      swt: { answers: { 'swt-100200': 'One sentence.', 'swt-100196': 5 }, submitted: { 'swt-100200': 1 } }
    }
  };
  const st = PTELogic.ensureState(S, PTELogic.categories(PTE));
  assert.equal(S.learned[0], 'resilient');
  assert.equal(S.days['2024-04-02'], 1);
  assert.equal(st.wfdMem['123061'], 1);
  assert.equal(st.rep, 6);
  assert.equal(st.wfdCat, '学术场景');
  assert.equal(st.mode, 'read');
  assert.equal(st.ra.self['ra-100200'].f, 2);
  assert.equal(st.ra.self['ra-100200'].p, 3);
  assert.equal(st.ra.done['ra-100200'], 1);
  assert.equal(st.ra.ord, 'num');
  assert.equal(st.ra.extra, 'keep');
  assert.equal(st.di.self['di-bar-faculty'].c, undefined);
  assert.equal(st.swt.answers['swt-100200'], 'One sentence.');
  assert.equal(st.swt.answers['swt-100196'], undefined);
  assert.equal(st.swt.submitted['swt-100200'], 1);
  const fresh = { pte: {} };
  const made = PTELogic.ensureState(fresh, []);
  assert.equal(made.mode, 'wfd');
  assert.equal(JSON.stringify(made.ra.done), '{}');
  assert.equal(JSON.stringify(made.ra.self), '{}');
  assert.equal(JSON.stringify(made.di.self), '{}');
  assert.equal(JSON.stringify(made.swt.answers), '{}');
  assert.equal(JSON.stringify(made.swt.submitted), '{}');
  assert.equal(made.ra.ord, 'rand');
  for (const mode of ['ra', 'di', 'swt']) {
    assert.equal(PTELogic.ensureState({ pte: { mode } }, []).mode, mode);
  }
  assert.equal(PTELogic.ensureState({ pte: { mode: 'swt', swt: { answers: { a: 'kept' } }, we: { notes: {} } } }, []).swt.answers.a, 'kept');
});

// --- voice availability and the service worker fetch path -------------------

function loadVoice() {
  // The browser module uses timers, so give the sandbox the same helpers.
  const context = { console, setTimeout, clearTimeout };
  vm.createContext(context);
  vm.runInContext(
    fs.readFileSync(path.join(root, 'voice-check.js'), 'utf8') + '\nglobalThis.VoiceCheck = VoiceCheck;\n',
    context
  );
  return context.VoiceCheck;
}

function fakeSynth(voices) {
  const listeners = new Set();
  const list = voices.slice();
  return {
    getVoices() { return list.slice(); },
    addEventListener(type, fn) { if (type === 'voiceschanged') listeners.add(fn); },
    removeEventListener(type, fn) { if (type === 'voiceschanged') listeners.delete(fn); },
    push(voice) { list.push(voice); },
    emit() { listeners.forEach(fn => fn()); },
    listeners
  };
}

const Voice = loadVoice();

test('voice pick prefers en-AU, then en-GB, then en-US, then any English', () => {
  const au = { name: 'Catherine', lang: 'en-AU' };
  const gb = { name: 'Daniel', lang: 'en-GB' };
  const us = { name: 'David', lang: 'en-US' };
  const india = { name: 'Ravi', lang: 'en-IN' };
  const zh = { name: 'Huihui', lang: 'zh-CN' };
  assert.equal(Voice.pickEnglishVoice([zh, us, gb, au]).name, 'Catherine');
  assert.equal(Voice.pickEnglishVoice([us, gb]).name, 'Daniel');
  assert.equal(Voice.pickEnglishVoice([us, india]).name, 'David');
  assert.equal(Voice.pickEnglishVoice([zh, india]).name, 'Ravi');
  assert.equal(Voice.pickEnglishVoice([zh]), null);
  assert.equal(Voice.pickEnglishVoice([]), null);
  assert.equal(Voice.pickEnglishVoice(undefined), null);
  assert.equal(Voice.pickEnglishVoice([null, { lang: '' }, us]).name, 'David');
});

test('voice status separates ok, no English voice and an empty voice list', () => {
  const us = { name: 'David', lang: 'en-US' };
  const ok = Voice.voiceStatus([{ name: 'Huihui', lang: 'zh-CN' }, us]);
  assert.equal(ok.ok, true);
  assert.equal(ok.lang, 'en-US');
  assert.equal(ok.name, 'David');
  assert.equal(ok.voice, us);
  const noEnglish = Voice.voiceStatus([{ name: 'Huihui', lang: 'zh-CN' }]);
  assert.equal(noEnglish.ok, false);
  assert.equal(noEnglish.reason, 'no-english');
  const empty = Voice.voiceStatus([]);
  assert.equal(empty.ok, false);
  assert.equal(empty.reason, 'no-voices');
  assert.equal(Voice.voiceStatus(undefined).reason, 'no-voices');
  assert.equal(Voice.voiceStatus(null).reason, 'no-voices');
  // The failure text has to name the modules that break and the audio that still works.
  assert.match(Voice.statusMessage(noEnglish), /WFD\/RS\/RA/);
  assert.match(Voice.statusMessage(noEnglish), /SST 的录音仍可播放/);
  assert.match(Voice.statusMessage(empty), /SST 的录音仍可播放/);
  assert.match(Voice.statusMessage({ ok: false, reason: 'no-synth' }), /Chrome/);
});

test('voice detection waits for voiceschanged when the first list is empty', async () => {
  const synth = fakeSynth([]);
  const pending = Voice.detect(synth, { timeoutMs: 1000 });
  synth.push({ name: 'David', lang: 'en-US' });
  synth.emit();
  const status = await pending;
  assert.equal(status.ok, true);
  assert.equal(status.lang, 'en-US');
  assert.equal(synth.listeners.size, 0, 'the listener must be removed after it resolves');
});

test('voice detection gives up after the timeout and reports why', async () => {
  const none = await Voice.detect(fakeSynth([]), { timeoutMs: 10 });
  assert.equal(none.ok, false);
  assert.equal(none.reason, 'no-voices');
  const chinese = await Voice.detect(fakeSynth([{ name: 'Huihui', lang: 'zh-CN' }]), { timeoutMs: 10 });
  assert.equal(chinese.ok, false);
  assert.equal(chinese.reason, 'no-english');
  assert.equal((await Voice.detect(null, {})).reason, 'no-synth');
  // an already usable list resolves without waiting
  const ready = await Voice.detect(fakeSynth([{ name: 'Daniel', lang: 'en-GB' }]), { timeoutMs: 0 });
  assert.equal(ready.ok, true);
  assert.equal(ready.name, 'Daniel');
});

test('voice self-check text covers the three states and the fix', () => {
  const ok = Voice.checkMessage({ status: { ok: true, name: 'Daniel', lang: 'en-GB' }, spoke: 'end' });
  assert.match(ok, /正常/);
  assert.match(ok, /Daniel/);
  assert.match(ok, /en-GB/);
  const noEnglish = Voice.checkMessage({ status: { ok: false, reason: 'no-english' }, spoke: 'none' });
  assert.match(noEnglish, /没有英文语音/);
  assert.match(noEnglish, /添加语音|安装英语数据/);
  const noVoices = Voice.checkMessage({ status: { ok: false, reason: 'no-voices' }, spoke: 'none' });
  assert.match(noVoices, /语音列表为空/);
  const noSynth = Voice.checkMessage({ status: { ok: false, reason: 'no-synth' }, spoke: 'none' });
  assert.match(noSynth, /完全没有语音合成器/);
  assert.match(noSynth, /Chrome/);
  // a selected voice that still fails to speak is reported, not hidden
  const failed = Voice.checkMessage({ status: { ok: true, name: 'David', lang: 'en-US' }, spoke: 'error' });
  assert.match(failed, /朗读失败/);
});

function loadServiceWorker(options = {}) {
  const handlers = {};
  const puts = [];
  const matches = [];
  const cache = {
    put(request, response) {
      if (options.putFails) return Promise.reject(new Error('cache.put failed'));
      puts.push({ request, response });
      return Promise.resolve();
    },
    addAll() { return Promise.resolve(); }
  };
  const caches = {
    open() { return Promise.resolve(cache); },
    match(request) { matches.push(request); return Promise.resolve(options.cached); },
    keys() { return Promise.resolve([]); },
    delete() { return Promise.resolve(true); }
  };
  const pending = [];
  const self = {
    addEventListener(type, handler) { handlers[type] = handler; },
    skipWaiting() { return Promise.resolve(); },
    clients: { claim() { return Promise.resolve(); } }
  };
  const context = {
    self, caches, Request, Response, URL,
    fetch: options.fetch || (() => Promise.reject(new Error('offline')))
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), context);
  return {
    puts,
    matches,
    async dispatch(request) {
      let responded = null;
      const event = {
        request,
        respondWith(promise) { responded = promise; },
        waitUntil(promise) { pending.push(Promise.resolve(promise)); }
      };
      handlers.fetch(event);
      const response = await Promise.resolve(responded);
      await Promise.all(pending);
      return response;
    }
  };
}

test('service worker never caches byte-range or partial audio responses', async () => {
  const ranged = loadServiceWorker({ fetch: () => Promise.resolve(new Response('partial', { status: 206 })) });
  const request = new Request('https://example.test/audio/sst/sst-1.mp3', { headers: { Range: 'bytes=0-1023' } });
  const response = await ranged.dispatch(request);
  assert.equal(response.status, 206);
  assert.equal(ranged.puts.length, 0);
  assert.equal(ranged.matches.length, 0, 'a ranged audio request must never read the cache');
  // a media URL without a Range header is still network-only
  const mediaFetches = [];
  const media = loadServiceWorker({ fetch: (request, init) => {
    mediaFetches.push({ request, init });
    return Promise.resolve(new Response('whole', { status: 200 }));
  } });
  const whole = await media.dispatch(new Request('https://example.test/audio/sst/sst-2.mp3'));
  assert.equal(whole.status, 200);
  assert.equal(media.puts.length, 0);
  assert.equal(mediaFetches.length, 1);
  assert.equal(mediaFetches[0].init && mediaFetches[0].init.cache, 'no-cache');
});

test('service worker caches only a complete 200 and survives a failing cache.put', async () => {
  const partial = loadServiceWorker({ fetch: () => Promise.resolve(new Response('partial', { status: 206 })) });
  const notStored = await partial.dispatch(new Request('https://example.test/data/list.json'));
  assert.equal(notStored.status, 206);
  assert.equal(partial.puts.length, 0);

  const complete = loadServiceWorker({ fetch: () => Promise.resolve(new Response('{"a":1}', { status: 200 })) });
  const stored = await complete.dispatch(new Request('https://example.test/data/list.json'));
  assert.equal(stored.status, 200);
  assert.equal(complete.puts.length, 1);
  assert.equal(complete.puts[0].response.status, 200);

  const failing = loadServiceWorker({
    fetch: () => Promise.resolve(new Response('{"a":2}', { status: 200 })),
    putFails: true
  });
  const stillOk = await failing.dispatch(new Request('https://example.test/data/other.json'));
  assert.equal(stillOk.status, 200, 'a cache failure must not eat the network response');
});

test('service worker answers offline media with 504 and keeps the page cache fallback', async () => {
  const offline = loadServiceWorker({ fetch: () => Promise.reject(new Error('offline')) });
  const media = await offline.dispatch(new Request('https://example.test/audio/sst/sst-3.mp3'));
  assert.equal(media.status, 504);
  assert.equal(offline.matches.length, 0, 'offline audio must not fall back to a possibly partial cache entry');

  const cached = new Response('cached page', { status: 200 });
  const fallback = loadServiceWorker({ fetch: () => Promise.reject(new Error('offline')), cached });
  const page = await fallback.dispatch(new Request('https://example.test/index.html'));
  assert.equal(page.status, 200);
  assert.equal(fallback.matches.length, 1);

  const cold = await offline.dispatch(new Request('https://example.test/index.html'));
  assert.equal(cold.status, 504, 'no cache entry means an explicit 504, not a broken response');
});

// --- tools/bump.mjs and the CI workflow ------------------------------------

const { plan: planBump, bump: bumpVersion, run: runBump } = await import(
  pathToFileURL(path.join(root, 'tools', 'bump.mjs')).href
);

const quietBump = { out() {}, err() {} };

function tempSite(files = ['index.html', 'sw.js']) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ep-bump-'));
  for (const file of files) fs.copyFileSync(path.join(root, file), path.join(dir, file));
  return dir;
}

function dropTemp(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

// Everything except the version digits must survive a bump untouched.
function canonical(text) {
  return text
    .replace(/\?v=\d+/g, '?v=V')
    .replace(/(<small\s+id="ver"[^>]*>)v\d+/g, '$1vV')
    .replace(/(const\s+C\s*=\s*'ep-v)\d+/g, '$1V');
}

const repoIndex = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const repoSw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

test('bump tool parses every version tag without writing', () => {
  const dir = tempSite();
  try {
    const parsed = planBump(dir);
    assert.ok(Number.isInteger(parsed.current) && parsed.current > 0);
    assert.deepEqual(parsed.versions, [parsed.current]);
    assert.ok(parsed.index.queries.length >= 10);
    assert.equal(parsed.index.label.version, parsed.current);
    assert.equal(parsed.sw.cache.version, parsed.current);
    assert.ok(parsed.sw.precache.length >= 10);
    const before = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    const result = bumpVersion({ root: dir, to: parsed.current + 2, dryRun: true });
    assert.equal(result.changed, true);
    assert.equal(result.dryRun, true);
    assert.equal(result.from, parsed.current);
    assert.equal(result.to, parsed.current + 2);
    assert.equal(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), before);
  } finally {
    dropTemp(dir);
  }
});

test('bump tool rewrites every tag and leaves the rest of the file alone', () => {
  const dir = tempSite();
  try {
    const from = planBump(dir).current;
    const target = from + 2;
    const result = bumpVersion({ root: dir, to: target });
    assert.equal(result.changed, true);
    const index = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    const sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
    for (const match of index.matchAll(/\?v=(\d+)/g)) assert.equal(Number(match[1]), target);
    assert.match(index, new RegExp('<small id="ver"[^>]*>v' + target + '<'));
    assert.match(sw, new RegExp("const C='ep-v" + target + "'"));
    for (const match of sw.matchAll(/\?v=(\d+)/g)) assert.equal(Number(match[1]), target);
    assert.equal(index.includes('?v=' + from), false);
    assert.equal(sw.includes('ep-v' + from), false);
    assert.equal(canonical(index), canonical(repoIndex));
    assert.equal(canonical(sw), canonical(repoSw));
    // the working copy itself is never touched
    assert.equal(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), repoIndex);
    assert.equal(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), repoSw);
  } finally {
    dropTemp(dir);
  }
});

test('bump tool is idempotent and reports nothing to do at the target', () => {
  const dir = tempSite();
  try {
    const target = planBump(dir).current + 1;
    assert.equal(bumpVersion({ root: dir, to: target }).changed, true);
    const indexAfter = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    const swAfter = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
    const again = bumpVersion({ root: dir, to: target });
    assert.equal(again.changed, false);
    assert.equal(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), indexAfter);
    assert.equal(fs.readFileSync(path.join(dir, 'sw.js'), 'utf8'), swAfter);
  } finally {
    dropTemp(dir);
  }
});

test('bump tool fails loudly on bad input, missing tags and missing target', () => {
  const dir = tempSite();
  const broken = fs.mkdtempSync(path.join(os.tmpdir(), 'ep-bump-broken-'));
  try {
    const current = planBump(dir).current;
    assert.equal(runBump(['abc', '--root', dir], quietBump), 1);
    assert.equal(runBump(['0', '--root', dir], quietBump), 1);
    assert.equal(runBump([], quietBump), 1);
    assert.equal(runBump([String(current), '--root', dir], quietBump), 0);
    assert.equal(runBump([String(current + 1), '--root', dir, '--dry-run'], quietBump), 0);
    assert.equal(runBump([String(current - 1), '--root', dir], quietBump), 2);
    assert.throws(() => bumpVersion({ root: dir, to: '40a' }), /whole number/);
    // a tree without the expected tags must be reported, never treated as a success
    fs.writeFileSync(path.join(broken, 'index.html'), '<!doctype html><link rel="stylesheet" href="style.css?v=1">\n');
    fs.writeFileSync(path.join(broken, 'sw.js'), "const C='ep-v1',F=['app.js?v=1'];\n");
    assert.equal(runBump([String(current + 3), '--root', broken], quietBump), 1);
    assert.throws(() => planBump(broken), /version label/);
  } finally {
    dropTemp(dir);
    dropTemp(broken);
  }
});

test('CI runs the node test file on every push and pull request', () => {
  const yml = fs.readFileSync(path.join(root, '.github', 'workflows', 'ci.yml'), 'utf8');
  const lines = yml.split(/\r?\n/);
  assert.equal(lines.some(line => line.includes('\t')), false, 'YAML must not contain tabs');
  assert.match(yml, /^name:\s*CI$/m);
  assert.match(yml, /^on:\s*$/m);
  assert.match(yml, /^\s+push:\s*$/m);
  assert.match(yml, /^\s+pull_request:\s*$/m);
  assert.match(yml, /^jobs:\s*$/m);
  assert.match(yml, /^\s{2}test:\s*$/m);
  assert.match(yml, /^\s{4}steps:\s*$/m);
  assert.match(yml, /uses:\s*actions\/checkout@v4/);
  assert.match(yml, /uses:\s*actions\/setup-node@v4/);
  assert.match(yml, /node-version:\s*['"]?20['"]?\s*$/m);
  assert.match(yml, /run:\s*node test\/pte\.test\.mjs\s*$/m);
  assert.match(yml, /run:\s*node test\/my-words\.test\.mjs\s*$/m);
  assert.equal(lines.filter(line => /^\s+- name:/.test(line)).length, 4);
  const body = lines.filter(line => !/^\s*#/.test(line)).join('\n');
  assert.equal(/npm (install|ci)/.test(body), false);
  assert.equal(body.includes('package.json'), false);
});

// --- v49 writing self-check (pte-write-eval.js) -----------------------------
function writeEvalContext() {
  const context = { console };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'pte-write-eval.js'), 'utf8'), context);
  return context.PTEWriteEval;
}

test('writing self-check counts words, sentences and prompt keywords', () => {
  const W = writeEvalContext();
  assert.deepEqual(Array.from(W.sentences('One. Two! Three?')), ['One', 'Two', 'Three']);
  assert.deepEqual(Array.from(W.sentences('')), []);
  assert.deepEqual(Array.from(W.words("Don't stop, please.")), ["don't", 'stop', 'please']);
  const stats = W.stats('One two three. Four five six!');
  assert.equal(stats.words, 6);
  assert.equal(stats.sentences, 2);
  assert.equal(stats.avg, 3);
  assert.equal(stats.longest, 3);
  assert.equal(stats.commas, 0);
  const keys = W.keywords('Some people prefer to live in cities, while others prefer the countryside. What is your opinion?');
  for (const word of ['people', 'prefer', 'live', 'cities', 'countryside']) assert.ok(keys.includes(word), 'keyword ' + word);
  for (const word of ['what', 'your', 'opinion', 'while', 'others']) assert.equal(keys.includes(word), false, 'stop/frame word ' + word);
  // Plural tolerance only: "students" counts for "student"; no fuzzy stemming.
  const cov = W.coverage('Every student needs a library.', 'Students need libraries.');
  assert.equal(cov.total, 3);
  assert.ok(cov.hit.includes('students'), 'plural tolerance');
  assert.equal(cov.hit.includes('libraries'), false, 'no stemming');
  const conn = W.connectives('However, students study. Therefore they pass.');
  assert.equal(conn.count, 2);
  assert.deepEqual(Array.from(conn.list), ['however', 'therefore']);
});

test('writing self-check flags deductions and grades content, structure and language', () => {
  const W = writeEvalContext();
  const plain = 'Technology is important. It helps people work faster. People use it every day.';
  const ids = W.issues(plain, 'we').map(row => row.id);
  assert.ok(ids.includes('stance'), 'no stance sentence in the opening paragraph');
  assert.ok(ids.includes('sentences'), 'fewer than four sentences');
  assert.ok(ids.includes('connective'), 'no connective');
  assert.ok(ids.includes('short'), 'average sentence too short');
  const twoSentences = W.issues('The lecture discusses cities. It says buses are cleaner.', 'swt').map(row => row.id);
  assert.ok(twoSentences.includes('single'), 'SWT must be one sentence');
  const eighty = new Array(81).join('word ');
  assert.ok(W.issues(eighty, 'swt').map(row => row.id).includes('words'), 'over 75 words');
  const longReport = W.report(eighty, 'cities transport', 'swt');
  assert.equal(longReport.tiers.content, 2, 'word-count failure caps content at 2');
  assert.equal(longReport.trigger, true);
  assert.ok(longReport.why.includes('内容 2/5'));
  assert.equal(typeof longReport.fix, 'string');
  assert.ok(longReport.fix.length > 0);
  // A strong SWT answer: one sentence, comma, connectives, every keyword covered.
  const strong = W.report(
    'Although the lecture mainly discusses urban transport, it points out that cities need cleaner buses because pollution harms residents, and therefore governments should invest in public transport.',
    'urban transport cities cleaner buses pollution residents governments public transport',
    'swt'
  );
  assert.equal(strong.stats.sentences, 1);
  assert.equal(strong.coverage.percent, 100);
  assert.deepEqual(JSON.parse(JSON.stringify(strong.tiers)), { content: 5, structure: 5, language: 5, overall: 5 });
  assert.equal(strong.trigger, false);
  // Grade maths is explicit, clamped at 1, and the overall mark is the weakest axis.
  const grade = (words, percent, issueIds) => W.grade({
    stats: { words: words }, coverage: { percent: percent }, issues: issueIds.map(id => ({ id: id }))
  }, 'we');
  assert.equal(grade(250, 90, []).content, 5);
  assert.equal(grade(250, 80, []).content, 5);
  assert.equal(grade(250, 79, []).content, 4);
  assert.equal(grade(250, 50, []).content, 4);
  assert.equal(grade(250, 49, []).content, 3);
  assert.equal(grade(250, 30, []).content, 3);
  assert.equal(grade(250, 29, []).content, 2);
  assert.equal(grade(250, 15, []).content, 2);
  assert.equal(grade(250, 14, []).content, 1);
  assert.equal(grade(150, 90, []).content, 2);
  assert.equal(grade(250, 90, ['comma', 'repeat', 'contraction']).language, 2);
  assert.equal(grade(250, 90, ['stance', 'connective']).structure, 3);
  assert.equal(grade(250, 90, ['stance', 'connective', 'sentences', 'short', 'single']).structure, 1);
  assert.equal(grade(250, 90, ['comma', 'repeat', 'contraction', 'long']).language, 1);
});

// --- v49 speaking comparison (pte-speak-eval.js) ---------------------------
function speakEvalContext() {
  const context = { console };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'pte-speak-eval.js'), 'utf8'), context);
  return context.PTESpeakEval;
}

test('speaking comparison aligns words and lists missing and extra words', () => {
  const E = speakEvalContext();
  assert.deepEqual(Array.from(E.tokens("Don't stop, please!")), ["don't", 'stop', 'please']);
  const same = E.compare('The library opens at eight.', 'The library opens at eight.');
  assert.equal(same.coverage, 100);
  assert.deepEqual(Array.from(same.missing), []);
  assert.deepEqual(Array.from(same.extra), []);
  const spelled = E.compare('The library opens at eight.', 'The library opens at 8.');
  assert.equal(spelled.coverage, 80);
  assert.deepEqual(Array.from(spelled.missing), ['eight']);
  assert.deepEqual(Array.from(spelled.extra), ['8']);
  assert.equal(spelled.tokens.filter(token => token.t === 'ok').length, 4);
  const best = E.bestAlternative('one two three four', [{ t: 'one two' }, { t: 'one two three four' }, { t: 'one' }]);
  assert.equal(best.t, 'one two three four');
  assert.equal(E.bestAlternative('one two', []), null);
  assert.deepEqual(Array.from(E.order('A B C', 'B A C').sequence), [1, 0, 2]);
  assert.equal(E.order('A B C', 'B A C').inversions, 1);
  assert.equal(E.order('A B C', 'A B C').inversions, 0);
});

test('speaking tiers and RS order/segmentation hints follow the thresholds', () => {
  const E = speakEvalContext();
  const tier = (coverage, extra, heard, target) => E.grade({
    coverage: coverage, extra: new Array(extra).fill('x'), heardWords: heard, targetWords: target
  });
  assert.equal(tier(90, 0, 100, 100).content, 5);
  assert.equal(tier(89, 0, 100, 100).content, 4);
  assert.equal(tier(75, 0, 100, 100).content, 4);
  assert.equal(tier(74, 0, 100, 100).content, 3);
  assert.equal(tier(60, 0, 100, 100).content, 3);
  assert.equal(tier(59, 0, 100, 100).content, 2);
  assert.equal(tier(40, 0, 100, 100).content, 2);
  assert.equal(tier(39, 0, 100, 100).content, 1);
  assert.equal(tier(100, 0, 100, 100).accuracy, 5);
  assert.equal(tier(100, 2, 100, 100).accuracy, 4);
  assert.equal(tier(100, 5, 100, 100).accuracy, 2);
  assert.equal(tier(100, 8, 100, 100).accuracy, 1);
  assert.equal(tier(100, 0, 95, 100).completeness, 5);
  assert.equal(tier(100, 0, 79, 100).completeness, 3);
  assert.equal(tier(100, 0, 44, 100).completeness, 1);
  const reordered = E.hints('The library opens at eight in the morning', 'in the morning the library opens at eight', 'rs');
  assert.ok(reordered.some(hint => hint.indexOf('语序') === 0), 'RS order hint');
  assert.ok(reordered.some(hint => hint.indexOf('断句') === 0), 'RS segmentation hint');
  const low = E.hints('One two three four five six seven eight', 'one two', 'rs');
  assert.ok(low.some(hint => hint.indexOf('断句') === 0), 'low coverage segmentation hint');
  const ra = E.hints('The library opens at eight.', 'The library opens at 8.', 'ra');
  assert.ok(ra.some(hint => hint.indexOf('多读') === 0));
  assert.ok(ra.some(hint => hint.indexOf('漏读') === 0));
  const weak = E.report('one two three four five', 'one two three', 'ra');
  assert.equal(weak.coverage, 60);
  assert.equal(weak.tiers.content, 3);
  assert.equal(weak.trigger, true);
  assert.ok(weak.why.includes('覆盖 60%'));
  assert.equal(typeof weak.fix, 'string');
  assert.ok(weak.fix.length > 0);
  const strong = E.report('one two three four five', 'one two three four five', 'ra');
  assert.equal(strong.coverage, 100);
  assert.equal(strong.trigger, false);
  for (const bad of ['', null, undefined, 42]) {
    assert.doesNotThrow(() => E.report(bad, bad, 'unknown'));
  }
});

// --- v49 mistake-book notes and the two new auto-eval sources --------------
test('writing and speaking auto-grades store why/fix with the mistake row', () => {
  const Plan = planContext();
  const S = { days: {}, learned: [] };
  const day = '2024-06-10';
  assert.ok(Array.from(Plan.MISS_SOURCES).includes('write'));
  assert.ok(Array.from(Plan.MISS_SOURCES).includes('speak'));
  assert.equal(Plan.MISS_LABEL.write, '写作');
  assert.equal(Plan.MISS_LABEL.speak, '口语');
  const first = Plan.missRecord(S, Plan.missKey('write', 'swt-100200'), day, {
    why: '内容 3/5 · 结构 4/5 · 语言 5/5；关键词覆盖 40%',
    fix: '把题干关键词写进第一句。'
  });
  assert.equal(first.why, '内容 3/5 · 结构 4/5 · 语言 5/5；关键词覆盖 40%');
  assert.equal(S.miss['write:swt-100200'].why, first.why);
  assert.equal(S.miss['write:swt-100200'].fix, '把题干关键词写进第一句。');
  Plan.missRecord(S, Plan.missKey('speak', 'ra-100188'), day, {
    why: ['内容 3/5', '漏读 5 个词'],
    fix: '先按意群记前半句。'
  });
  assert.equal(S.miss['speak:ra-100188'].why, '内容 3/5；漏读 5 个词');
  const overview = Plan.missOverview(S, day);
  assert.equal(overview.groups.write, 1);
  assert.equal(overview.groups.speak, 1);
  const writeRow = Plan.missRows(S).find(row => row.key === 'write:swt-100200');
  assert.equal(writeRow.source, 'write');
  assert.equal(writeRow.id, 'swt-100200');
  assert.equal(writeRow.why, first.why);
  assert.equal(writeRow.fix, '把题干关键词写进第一句。');
  // A later plain record keeps the old note; a new note replaces it.
  Plan.missRecord(S, 'write:swt-100200', '2024-06-11');
  assert.equal(S.miss['write:swt-100200'].why, first.why);
  assert.equal(S.miss['write:swt-100200'].n, 2);
  Plan.missRecord(S, 'write:swt-100200', '2024-06-12', { why: '新的失分原因', fix: '新的改进句' });
  assert.equal(S.miss['write:swt-100200'].why, '新的失分原因');
  assert.equal(S.miss['write:swt-100200'].fix, '新的改进句');
  // Wrong types are dropped and overlong notes are capped with an ellipsis.
  S.miss['write:broken'] = { n: 1, last: day, due: day, ok: 0, why: 42, fix: ['x'] };
  S.miss['speak:long'] = { n: 1, last: day, due: day, ok: 0, why: 'x'.repeat(400), fix: 'ok' };
  const clean = Plan.missEnsure(S);
  assert.equal(clean['write:broken'].why, undefined);
  assert.equal(clean['write:broken'].fix, undefined);
  assert.equal(clean['speak:long'].why.length, Plan.MISS_NOTE_MAX);
  assert.ok(clean['speak:long'].why.endsWith('…'));
  // Two good runs retire the row as before.
  assert.equal(Plan.missOk(S, 'write:swt-100200'), 'kept');
  assert.equal(Plan.missOk(S, 'write:swt-100200'), 'resolved');
  assert.equal(S.miss['write:swt-100200'], undefined);
});

test('v49 auto eval is wired locally and falls back instead of erroring', () => {
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const speakUi = fs.readFileSync(path.join(root, 'pte-speak-ui.js'), 'utf8');
  const weUi = fs.readFileSync(path.join(root, 'pte-we-ui.js'), 'utf8');
  const pteApp = fs.readFileSync(path.join(root, 'pte-app.js'), 'utf8');
  const shell = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const plan = fs.readFileSync(path.join(root, 'study-plan.js'), 'utf8');
  const writeEval = fs.readFileSync(path.join(root, 'pte-write-eval.js'), 'utf8');
  const speakEval = fs.readFileSync(path.join(root, 'pte-speak-eval.js'), 'utf8');
  const version = (index.match(/<small\s+id="ver"[^>]*>v(\d+)</) || [])[1];
  for (const file of ['pte-write-eval.js', 'pte-speak-eval.js']) {
    assert.match(index, new RegExp(file.replace('.', '\\.') + '\\?v=' + version));
    assert.match(sw, new RegExp(file.replace('.', '\\.') + '\\?v=' + version));
  }
  // Writing self-check on SWT and WE.
  assert.match(speakUi, /data-sp-act="swt-eval"/);
  assert.match(speakUi, /PTEWriteEval/);
  assert.match(weUi, /data-we-act="we-eval"/);
  assert.match(weUi, /pteWriteEval/);
  // Speaking comparison plus the explicit fallback copy.
  assert.match(speakUi, /webkitSpeechRecognition/);
  assert.match(speakUi, /此浏览器不支持自动评级/);
  assert.match(speakUi, /data-sp-act="ra-eval"/);
  assert.match(speakUi, /window\.pteRsEval/);
  assert.match(pteApp, /data-pte-act="rs-eval"/);
  assert.match(pteApp, /pteRsEval/);
  assert.match(pteApp, /source === 'write'/);
  assert.match(pteApp, /source === 'speak'/);
  // The mistake book shows the two new sources and the note; 去练 routes back.
  assert.match(plan, /write: '写作'/);
  assert.match(plan, /speak: '口语'/);
  assert.match(shell, /row\.why/);
  assert.match(shell, /失分/);
  assert.match(shell, /source==='write'/);
  assert.match(shell, /source==='speak'/);
  // Red lines: local heuristics + browser recognition only; audio is never saved.
  for (const text of [speakUi, weUi, pteApp, shell, plan, writeEval, speakEval]) {
    assert.equal(/fetch\s*\(/.test(text), false, 'no network call');
    assert.equal(/XMLHttpRequest/.test(text), false, 'no XHR');
  }
  for (const text of [speakUi, weUi, writeEval, speakEval]) {
    assert.equal(/MediaRecorder/.test(text), false, 'auto eval never records audio');
  }
});
