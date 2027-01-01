import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '..');

function loadMyWords() {
  const context = { console };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, 'my-words.js'), 'utf8') + '\nglobalThis.MyWords = MyWords;\n', context);
  return context.MyWords;
}

const MyWords = loadMyWords();
const bank = JSON.parse(fs.readFileSync(path.join(root, 'data/my-words.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'data/my-words-audio.json'), 'utf8'));

test('my-words.json is a simple append-only list of the handwritten batches', () => {
  assert.equal(Array.isArray(bank), true);
  assert.equal(bank.length, 655);
  const words = bank.map(row => row.word);
  for (const need of ['skeptic', 'skeptical', 'forecasters', 'strict', 'decimals', 'just on board', 'subliminal', "I don't wish to", 'What was she to you?', 'periodic', 'tolerance', 'verbatim quote', "There's still time.", 'millennials / Gen Y', 'Always just out of reach.', 'introspective', "have butterflies in one's stomach", 'a swallow does not make a summer', 'lay one\'s cards on the table', 'on a whim', 'lost and found', 'ridicule', 'delay', 'M&A', 'instant gratification']) {
    assert.ok(words.includes(need), need);
  }
  const ids = new Set();
  for (const row of bank) {
    assert.equal(typeof row.word, 'string');
    assert.ok(row.word.trim());
    assert.equal(typeof row.pos, 'string');
    assert.equal(typeof row.zh, 'string');
    assert.ok(row.zh.trim(), row.word + ' needs a Chinese meaning');
    assert.match(row.added, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(row.added === '2026-12-30' || row.added === '2026-12-31' || row.added === '2027-01-02', row.word);
    if (row.example) assert.equal(typeof row.example, 'string');
    assert.equal(typeof row.example_zh, 'string');
    assert.ok(row.example_zh.trim(), row.word + ' needs an example translation');
    assert.ok(Array.isArray(row.collocations), row.word + ' needs collocations');
    const phraseEntry = /\s/.test(row.word) || row.pos === 'phrase' || /[.?!]$/.test(row.word);
    assert.ok(row.collocations.length >= (phraseEntry ? 1 : 2) && row.collocations.length <= 3, row.word + ' collocation count');
    row.collocations.forEach(item => {
      assert.equal(typeof item.en, 'string', row.word + ' collocation en');
      assert.equal(typeof item.zh, 'string', row.word + ' collocation zh');
      assert.ok(item.en.trim() && item.zh.trim(), row.word + ' collocation');
    });
    const id = MyWords.slug(row.word);
    assert.equal(ids.has(id), false, 'duplicate slug ' + id);
    ids.add(id);
  }
  assert.equal(bank.filter(row => row.added === '2026-12-30').length, 27);
  assert.equal(bank.filter(row => row.added === '2026-12-31').length, 589);
  assert.equal(bank.filter(row => row.added === '2027-01-02').length, 39);
  const delay = bank.find(row => row.word === 'delay');
  assert.equal(delay.zh, '推迟，延迟');
  assert.match(delay.example, /[.!?]$/);
  assert.ok(delay.example_zh);
  assert.ok(Array.isArray(delay.collocations) && delay.collocations.length >= 2);
  assert.equal(delay.added, '2027-01-02');
  assert.equal(bank.some(row => row.word === 'barley'), false);
  assert.equal(bank.find(row => row.word === 'chamber').zh, '房间，议事厅；洞穴，枪膛');
  const strict = bank.find(row => row.word === 'strict');
  assert.equal(strict.zh, '严格的');
  const phrase = bank.find(row => row.word === 'What was she to you?');
  assert.match(phrase.zh, /她/);
  const later = bank.find(row => row.word === 'tolerance');
  assert.equal(later.zh, '宽容/容忍');
  assert.equal(later.added, '2026-12-31');
});

test('paste parser reads phone lines and slugifies phrases', () => {
  const rows = MyWords.parsePaste("strict adj. 严格的\nI don't wish to 我不想\n# comment\njust on board phrase 刚入职", '2026-12-30');
  assert.equal(rows.length, 3);
  assert.equal(rows[0].word, 'strict');
  assert.equal(rows[0].pos, 'adj.');
  assert.equal(rows[0].zh, '严格的');
  assert.equal(rows[1].id, 'i-dont-wish-to');
  assert.equal(rows[2].pos, 'phrase');
  assert.equal(MyWords.slug('What was she to you?'), 'what-was-she-to-you');
});

test('local extra words merge without duplicating the JSON bank', () => {
  const extra = [
    MyWords.cleanEntry({ word: 'strict', pos: 'adj.', zh: '严格的', added: '2026-12-31' }),
    MyWords.cleanEntry({ word: 'hesitant', pos: 'adj.', zh: '犹豫的', added: '2026-12-31' })
  ];
  const merged = MyWords.merge(bank, extra);
  assert.equal(merged.length, bank.length + 1);
  assert.equal(merged.filter(row => row.id === 'strict').length, 1);
  assert.ok(merged.some(row => row.word === 'hesitant'));
});

test('daily queue is new words plus due words, and Know schedules tomorrow', () => {
  const words = bank.map(row => MyWords.cleanEntry(row));
  const state = MyWords.emptyState();
  const day = '2026-12-30';
  assert.equal(MyWords.todayQueue(words, state, day).length, bank.length);
  MyWords.rate(state, 'skeptic', true, day);
  assert.equal(state.srs.skeptic.due, '2026-12-31');
  assert.equal(state.srs.skeptic.interval, 1);
  const left = MyWords.todayQueue(words, state, day);
  assert.equal(left.length, bank.length - 1);
  assert.equal(left.some(row => row.id === 'skeptic'), false);
  MyWords.rate(state, 'skeptical', false, day);
  assert.equal(state.srs.skeptical.due, day);
  assert.ok(MyWords.todayQueue(words, state, day).some(row => row.id === 'skeptical'));
  assert.equal(MyWords.todayQueue(words, state, '2026-12-31').some(row => row.id === 'skeptic'), true);
});

test('every JSON word has English, Chinese and example MP3s', () => {
  assert.equal(manifest.voice_en, 'en-AU-NatashaNeural');
  assert.equal(manifest.voice_zh, 'zh-CN-XiaoxiaoNeural');
  for (const row of bank) {
    const id = MyWords.slug(row.word);
    const clip = manifest.clips[id];
    assert.ok(clip, id);
    for (const kind of ['en', 'zh', 'ex']) {
      const file = path.join(root, clip[kind]);
      assert.ok(fs.existsSync(file), clip[kind]);
      assert.ok(fs.statSync(file).size > 800, clip[kind] + ' too small');
    }
  }
  for (const ch of 'abcdefghijklmnopqrstuvwxyz') {
    const file = path.join(root, manifest.letters[ch].src);
    assert.ok(fs.existsSync(file), ch);
  }
  for (const sec of ['1', '2', '3', '5', '8']) {
    assert.ok(fs.existsSync(path.join(root, manifest.silence[sec].src)), sec);
  }
});

test('driving playlist walks word, pause, Chinese, example, word again', () => {
  const words = bank.slice(0, 2).map(row => MyWords.cleanEntry(row));
  const playlist = MyWords.buildPlaylist(words, { gap: 3, rep: 1, spell: false }, manifest);
  const roles = playlist.filter(item => item.id === 'skeptic').map(item => item.role);
  assert.deepEqual(Array.from(roles.filter(role => role !== 'pause')), ['en', 'zh', 'ex', 'en2']);
  const starts = MyWords.wordStarts(playlist);
  assert.equal(starts.length, 2);
  assert.equal(starts[0].id, 'skeptic');
  assert.ok(starts[1].t > starts[0].t);
  const spelled = MyWords.buildPlaylist(words, { gap: 3, rep: 1, spell: true }, manifest);
  assert.ok(spelled.some(item => item.role === 'spell'));
});

test('driving playlist keeps words that have no MP3 yet so speech can fall back', () => {
  const words = [MyWords.cleanEntry({ word: 'periodic', pos: 'adj.', zh: '定期的', added: '2026-12-31', example: 'We have a periodic review every month.' })];
  const playlist = MyWords.buildPlaylist(words, { gap: 3, rep: 1, spell: false }, { clips: {}, letters: {}, silence: {} });
  assert.ok(playlist.length > 0);
  assert.equal(playlist[0].role, 'en');
  assert.equal(playlist[0].src, '');
  assert.equal(playlist[0].speak, 'periodic');
  assert.ok(playlist.some(item => item.role === 'zh' && item.speak === '定期的'));
});

test('My Words tab, scripts and audio workflow are wired into the static site', () => {
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const ui = fs.readFileSync(path.join(root, 'my-words-ui.js'), 'utf8');
  const version = (index.match(/<small\s+id="ver"[^>]*>v(\d+)</) || [])[1];
  assert.match(index, /data-t="mywords"/);
  assert.match(index, /id="tab-mywords"/);
  assert.match(index, /id="mwDriveOverlay"/);
  assert.match(index, /id="mwDrivePlayer"/);
  assert.match(index, new RegExp('my-words\\.js\\?v=' + version));
  assert.match(index, new RegExp('my-words-ui\\.js\\?v=' + version));
  assert.match(sw, new RegExp('my-words\\.js\\?v=' + version));
  assert.match(sw, /data\/my-words\.json/);
  assert.match(app, /t==='mywords'/);
  assert.match(ui, /mediaSession/);
  assert.match(ui, /speechSynthesis/);
  assert.match(ui, /unlockPlayback/);
  assert.match(ui, /LOAD_MS/);
  assert.match(ui, /playTok/);
  assert.match(ui, /hearTok/);
  assert.match(ui, /stopSilentIfIdle/);
  assert.match(ui, /fillCollocations/);
  assert.match(ui, /textContent/);
  assert.match(ui, /example_zh/);
  assert.equal(ui.includes('concatPlaylist'), false);
  assert.equal(ui.includes('dvSay'), false);
  const workflow = fs.readFileSync(path.join(root, '.github/workflows/my-words-audio.yml'), 'utf8');
  assert.match(workflow, /data\/my-words\.json/);
  assert.match(workflow, /generate-my-words-audio\.py/);
});
