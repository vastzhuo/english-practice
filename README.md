# Daily English Practice

A zero-dependency, installable PWA for daily English vocabulary and PTE Academic
practice. It is a plain static site: no build step, no framework, no
`package.json` — every screen is rendered by vanilla JavaScript straight from
data files in this repository, and all progress stays in the browser.

Live: **https://vastzhuo.github.io/english-practice/** (GitHub Pages, deployed
from `main`).

## The eight tabs

| Tab | Label | What it does |
| --- | --- | --- |
| Learn | 📖 Learn | The home screen: category picker, daily goal (20/50/75/100), quiz length, and **今日学习** — a day's queue built from your own progress by `study-plan.js` (new words, SST reviews, WFD/RS/writing practice). |
| Quiz | ✏️ Quiz | 10/20/50 multiple-choice questions drawn from `words.js`, mixing four question types: meaning → word, fill in the blank, listen-and-choose (speech synthesis), and word → meaning. |
| Shadow | 🗣️ 跟读 | Listen to the word or example sentence with text-to-speech, then read it back; the browser's speech recognition scores the attempt. Optional recording is kept only in the page. Needs network access for recognition. |
| Drive | 🚗 开车 | Hands-free listening loop for the car over the main word bank (speech synthesis). Gap, rate, repeat count and order are configurable; screen wake lock and media-session controls are used, and the page warns you not to look at the screen. **我的生词开车复习** opens the MP3 driving loop for the handwritten list. |
| My Words | 📝 生词 | Daily review of the handwritten word list in `data/my-words.json`: new words plus due words, flashcards with MP3 pronunciation, Know / Don't know, phone-side add/export, and a lock-screen Driving Mode. |
| PTE | 📝 PTE | PTE Academic practice, one sub-module at a time — see the next section. |
| Grammar | 语法 | 360 grammar cards from the DK grammar guide, in the book's own order, grouped into 12 chapters; previous/next navigation with progress saved. |
| Progress | 📊 Progress | Current streak, best streak, the stats behind today's plan, the mistake book (wrong items with 失分原因 / 改进一句 for writing and speaking auto-grades), and two collapsible reference cards: the 8-炸 daily plan (题型 / 建议时长 / 每日练习量 per skill) and the mixed listening plan (daily amount, material types, rounds, common pitfalls). |

## PTE sub-modules

| Module | Content |
| --- | --- |
| WFD (Write From Dictation) | 152 high-frequency sentences in five categories (`学术场景`, `科学技术`, `社会经济`, `职业与发展`, `环境与规划`). Each sentence is read five times with a 3-second pause, shuffled so a new loop does not start with the last sentence. Your typed answer is diffed word by word against the source (missing / extra words marked). |
| RS (Repeat Sentence) | 50 sentences from the speaking list, played sentence by sentence for shadowing. In Chrome/Edge, **自动评级** reads the browser's speech recognition back against the sentence, shows content coverage with the missing / extra word lists, and adds 语序 / 断句 hints; browsers without recognition keep the listen-and-mark-yourself flow. |
| 阅读 (Reading) | 70 articles grouped by how many turns the argument takes (双转折 / 单转折 / 并列 / 无转折). Trains the connectives and patterns that give paragraph order away. When the source has no article body, vocabulary is marked as **topic-predicted** instead of inventing a passage. |
| WE (Write Essay) | 56 prompts: 35 high-frequency prompts plus a 21-day plan (one prompt per day, 200–300 words / 20 minutes). Days unlock in order; the plan shows done/not-done, streak and completion, and keeps sentence cards and a copy-prompt helper. After writing, **自检** reports word-count fit, sentences, average length, prompt-keyword coverage, connectives, common deductions, three 1–5 tiers and one 改进一句 per deduction. |
| SST (Summarize Spoken Text) | 50 lecture items with real, downloadable audio under `audio/sst/` and transcripts taken from the source list; reference/model answers and known content mismatches are flagged. |
| RA (Read Aloud) | 12 passages taken from existing source text (reading articles, or SST transcripts when an article has no body), with the exam's 30–40s prep and 40s reading limits. Chrome/Edge can **自动评级** (recognition → word alignment → coverage + missing/extra words); other browsers fall back to the three-row self-assessment. |
| DI (Describe Image) | 5 chart types (bar, line, pie, table, flow) drawn offline as inline SVG from clearly marked self-made data; 25s prep, 40s speaking. Self-assessed. |
| SWT (Write From Summary) | 10 items reusing SST transcripts; the reference summaries are self-made (`自制，不是官方答案`), 10 minutes, 5–75 words. **自检** checks word count, the one-sentence rule, keyword coverage and connectives, then grades content / structure / language 1–5. |
| 开车 (Drive) | The same hands-free loop as the Drive tab, over the PTE WFD and RS sentence sets. |

## Architecture

- **Static, no build.** `index.html` loads plain `<script>` tags with `?v=`
  cache-busting queries. There is no bundler, transpiler, or install step.
- **Data lives in the data files:**
  - `words.js` — the vocabulary bank (also the source of the DK grammar cards)
  - `synonyms.js` — synonym comparison groups (`SYNONYMS.lookup()`, `即将推出` fallback)
  - `pte.js` — 152 WFD sentences; `pte-rs.js` — 50 RS sentences
  - `pte-read.js` — 70 reading articles; `pte-we.js` — 56 essay prompts (35 bank + the 21-day plan); `pte-logic.js` — the 21-day unlock/streak state (`pte.we.plan`)
  - `pte-sst.js` — 50 SST items (audio paths, transcripts, notes)
  - `pte-write-eval.js` — the pure SWT/WE self-check heuristics (word count,
    sentence stats, prompt keywords, connectives, deductions, 1–5 tiers);
    `pte-speak-eval.js` — the pure RA/RS word-alignment comparison (coverage,
    missing/extra words, order inversions, tiers). Neither file touches the DOM
    or the network, so both are unit-tested directly.
  - `grammar.js` — derives the 360 grammar points from `words.js`; `study-plan.js` — the daily queue, the mistake book (sources `quiz` / `wfd` / `rs` / `ra` / `swt` / `spell` / `sgd` / `write` / `speak`), and the two reference plan datasets (`PLAN_JOEL`, `PLAN_LISTENING`)
  - `data/my-words.json` — the handwritten daily word list; `data/my-words-audio.json` — generated clip paths and durations; MP3s live under `audio/my-words/`
- **UI** is split by tab/module: `app.js`, `drive.js`, `my-words.js`, `my-words-ui.js`, `study-ui.js`,
  `grammar-ui.js`, `pte-app.js`, `pte-we-ui.js`, `pte-sst-ui.js`,
  `pte-speak-ui.js` (RA / DI / SWT panels plus the writing 自检 and the one
  speech-recognition runner), `study-plan-ui.js` (the Progress reference cards),
  plus `style.css`. `pte-logic.js` holds the shared PTE logic used by both the UI
  and the tests. `voice-check.js` holds the one speech-synthesis detection (and
  the 「🔊 声音自检」 button / failure notices) shared by the PTE tab, Shadow and
  Drive: when no English voice is installed, playback buttons are disabled with
  a reason instead of silently doing nothing.
- **State** is a single `localStorage` key, `ep`, holding JSON: word progress
  (`days`, `learned`, `best`), the `pte` sub-object (`wfdMem`, `rsMem`,
  `readFlow`, `readPass`, `readErr`, `we`, `sst`, `ra`, `di`, `swt`, `mode`),
  the mistake book `miss` (a `source:id` → `{n,last,due,ok,why,fix}` row; `why` /
  `fix` are the writing/speaking 失分原因 / 改进一句), the `study` queue and `dv`
  drive settings. My Words progress, phone-added words and driving settings
  live in a separate key, `epMyWords`. Nothing is sent to a server.
- **Offline** comes from `sw.js`: a cache named `ep-vNN` plus a precache list of
  every script, stylesheet and icon. `manifest.json` makes it installable.
  Audio and byte-range requests are **network-only**: an `<audio>` element asks
  for ranges, the server answers `206 Partial Content`, and the Cache API cannot
  store a partial response. The service worker therefore never caches or matches
  media (offline media gets an explicit `504`) and only stores complete `200`
  responses; a cache failure never eats the network response.
- **SST audio** ships as mp3 files under `audio/sst/`; they are referenced by
  `pte-sst.js` but do not change between releases. If a recording does not play,
  the page prints 「音频加载失败」 instead of showing a dead player.

## Development

### Run the tests

```
node test/pte.test.mjs
node test/synonyms.test.mjs
node test/my-words.test.mjs
```

Run the files directly; `node --test` is not needed and is not used. Everything is
built into Node (the `node:test` runner, `vm` for loading the browser scripts),
so no install step is involved. CI (`.github/workflows/ci.yml`) runs
`node test/pte.test.mjs` and `node test/my-words.test.mjs` on every push and
every pull request, on Node 20.

### Version numbers

Every shipped change bumps the app version, and **all tags move together**:

- `index.html` — every `?v=NN` query string and the `<small id="ver">vNN</small>`
  label in the header
- `sw.js` — the cache name `const C='ep-vNN'` and every `?v=NN` entry in the
  precache list `F`

Forgetting the cache name is the classic bug: an old service worker keeps
serving stale JavaScript. Use the tool instead of editing by hand:

```
node tools/bump.mjs 40
node tools/bump.mjs --to 40 --dry-run      # show what would change
node tools/bump.mjs --to 40 --root <dir>   # bump a copy of the site
```

It rewrites every tag, prints the files and lines it touched, refuses
non-numeric or backwards targets, errors when an expected tag is missing, and is
safe to run twice. The test suite reads the current version from `index.html`
dynamically, so bumping the version does not require editing tests.

### My Words (`data/my-words.json`)

Keep this file a plain JSON array. Append new objects; do not rename fields:

```json
{"word": "strict", "pos": "adj.", "zh": "严格的", "added": "2026-12-30", "example": "Our teacher is strict but fair.", "example_zh": "我们的老师严格但公正。", "collocations": [{"en": "strict rules", "zh": "严格的规定"}, {"en": "strict with", "zh": "对…严格"}]}
```

- `word` — the English headword or phrase (required)
- `pos` — `n.` / `v.` / `adj.` / `phrase`, or empty
- `zh` — Chinese meaning, or empty
- `added` — `YYYY-MM-DD`
- `example` — optional short English sentence
- `example_zh` — Chinese translation of `example`
- `collocations` — 2–3 common pairs for a word, or fewer for a phrase; each item is `{"en":"...","zh":"..."}`

The usual way to add a day's list is to commit new rows to this file. On the
phone, **📝 生词 → 在手机上添加生词** accepts one line per word, for example
`strict adj. 严格的`. Those extra rows stay in `localStorage` (`epMyWords`) and
are merged with the JSON list. Export them before clearing site data, then paste
the new rows into `data/my-words.json` if they should stay in the repo.

Driving Mode plays pre-generated MP3s clip by clip through one `<audio>`
element and sets Media Session metadata so Bluetooth / lock-screen play, pause,
next and previous work. The **开始** tap unlocks audio and `speechSynthesis`.
If a clip is missing, fails to load, or has not started within a few seconds,
the phone speaks that item (`en-AU` / English voice, or `zh-CN` for Chinese)
so the loop keeps auto-advancing.

After `data/my-words.json` changes, generate any missing clips:

```
pip install edge-tts
python3 tools/generate-my-words-audio.py
```

English uses `en-AU-NatashaNeural`; Chinese uses `zh-CN-XiaoxiaoNeural`. The
GitHub Actions workflow `.github/workflows/my-words-audio.yml` runs the same
script on `main` when the JSON file changes and commits any new MP3s. Phone-only
words have no MP3 until they are added to the JSON file and the generator runs;
normal review can still fall back to the browser speaker for those rows.

### Content sourcing

New content must be real (with a stated source) or explicitly marked as
self-made notes — never silently presented as verified exam material:

- Quotes/transcripts use a `note` such as `取自 SST 讲座原文 100188`.
- Self-made reference answers set `ref_kind: 'self-made'` and say
  `自制，不是官方答案` in their note.
- Known data problems are flagged in data, not hidden: `content_note` /
  `title_content_mismatch` for a title that does not match the audio,
  `is_recalled_version` for recalled items, and `source: 'predicted'` for
  vocabulary guessed from a topic when no article body exists.
- The two Progress plan cards carry their own `note`: the numbers come from the
  source sheet/page (an 8-炸 daily plan and a two-page listening plan), while the
  grouping, wording and the common-pitfall lines are self-organised notes. No
  institution name, course paragraph or marketing line is reproduced, and every
  tip is at most two short sentences (the tests enforce both).

### Local auto evaluation (v49)

The writing (SWT / WE) 自检 and the speaking (RA / RS) 自动评级 run entirely in
the page:

- `pte-write-eval.js` and `pte-speak-eval.js` are pure functions (no DOM, no
  network), so the same rules are unit-tested in `test/pte.test.mjs`.
- The speaking comparison uses **only** the browser's own `SpeechRecognition`.
  There is no third-party scoring API and no audio or essay upload; the
  recognized text stays on the page's in-memory scratch state and is dropped on
  reload.
- A writing or speaking attempt whose weakest tier is below 4 is written into the
  mistake book as `write:` / `speak:` with one 失分原因 + one 改进一句; a passing
  attempt follows the existing "two correct in a row retires the row" rule.
- Browsers without speech recognition show 「此浏览器不支持自动评级」 and keep the
  manual self-check, instead of an error.

### Mistake book scheduling (FSRS)

The mistake book used to reschedule on a fixed ladder (1, 3, then 7 days). Since
v51 each row carries its own stability, difficulty and review state and is
scheduled with **FSRS-4.5**, the algorithm published by the
[open-spaced-repetition](https://github.com/open-spaced-repetition) project. The
equations and the default weights are ported from its reference implementation
`fsrs.js` (MIT); they live in `study-plan.js` and add no dependency.

Two deliberate reductions, so the schedule stays a plain calendar:

- **Whole days only.** A wrong answer is FSRS "again" and comes back the next
  day; a right answer is "good" and its next date follows from the recomputed
  stability. There are no sub-day learning steps, because the app only ever plans
  by date.
- **Two ratings only.** The UI asks right or wrong, never "how easy was that", so
  hard/easy are never recorded.

Rows saved by v50 or earlier are migrated in place: the old 1/3/7 gap becomes the
row's first stability, its difficulty starts neutral, and the saved due date is
kept, so upgrading never loses or jumps a review. `missGap()` and `missDue()` stay
exported for that migration path.

**Cooldown (v52).** A card missed four times in a row keeps such a small stability
that FSRS alone would return it every day. That is a grind rather than practice,
so the fourth consecutive miss parks the row for **two days** and the mistake book
says 「这题先放一放，隔两天再来」. The FSRS formula is untouched: only the
"again" due date is overridden, and one correct answer clears the streak.

**Reading picks (v56).** Pressing a button collapses the text selection (desktop folds
it on mousedown, mobile drops the handles), so the word is captured while the reader
is still selecting: a `selectionchange` / `mouseup` / `touchend` listener stores the
normalised word in `PTE_PLAY.readPicked` and the button only submits it. `readPick()`
accepts one to three English words; Chinese text, whole sentences and single letters
are refused. The same word already in the book from another source (say a quiz miss)
is not added a second time — `missCollect()` returns `existed`/`cross` and the panel
says so. Selecting a word in an article and pressing 「收进错题本」
files it under the `read:` source through `missCollect()`, not `missRecord()`. A
collected word is a **new card**: `n` stays 0 (it was never answered wrong), there
are no lapses, and it starts on the GOOD initial stability with a due date
tomorrow. The mistake book shows it as 「生词 · 待复习」 instead of 「错 N 次」, and
its chip is separate from the exercise sources, so a later statistics pass over
mistakes never counts self-picked words. The first real wrong answer turns it into
a normal mistake row.

**WFD makeup drill (v58).** After a wrong dictation, a button offers to re-type
**only the words that were missed** — not the whole sentence, not every word. Extra
words the learner added are ignored, because re-typing them would teach the wrong
thing. The drill is optional and adding it does not change the default flow: skip
the button and the dictation is scored exactly as before. Finishing the drill
appends one line 「补敲完成」 to the row's `why` through `missAnnotate()` (it does not
touch `n`, the due date or the stability), and the sentence is then re-sat once. A
clean re-sit is an ordinary `missOk()`: the row **stays** in the book with a longer
FSRS interval, and only the second consecutive correct answer retires it.

### Pull requests

One logical change per PR, with a test in `test/pte.test.mjs` for every
functional change. The CI job above is the gate.

## Known limits

- **Speaking/reading-aloud practice is partly self-assessed.** RA and SWT grade
  themselves locally (writing heuristics for SWT; word-level recognition
  comparison for RA in browsers that support it), and RS can use the same
  recognition comparison, but there is **no pronunciation or fluency scoring, no
  audio upload and no saved recording** — the recognized text lives only in the
  page's memory and is dropped on reload. DI, and RA/SWT on browsers without
  speech recognition, keep the manual three-row self-assessment. The writing
  tiers are rough local rules (word count, sentence stats, prompt words,
  connectives, common deductions), not an exam score.
- Speech recognition itself is provided by the browser (Chrome/Edge); a browser
  without it shows 「此浏览器不支持自动评级」 and keeps the manual self-check.
  Speech synthesis voices, recognition support and the wake lock all depend on
  the browser/OS; Chrome or Edge on Android/desktop gives the best results.
  Without an installed **English** voice, WFD / RS / RA and the Shadow and Drive
  tabs cannot speak: the PTE row then shows 「🔊 声音自检」 with the three states
  (voice OK / synthesiser but no English voice / no synthesiser) and the fix for
  each, and the TTS buttons are disabled with a tooltip. **The SST mp3 recordings
  do not use speech synthesis and keep playing** (they are network-only).
  An installed PWA only picks up a new service worker after the page is reloaded
  (the worker calls `skipWaiting()` + `clients.claim()`); if audio still misbehaves
  after an update, reload once.
- Installability and offline caching require HTTPS (or localhost) and a
  service-worker-capable browser.
- No accounts and no sync: clearing site data clears all progress.
