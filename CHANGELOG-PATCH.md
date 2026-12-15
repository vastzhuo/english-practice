# v62 patch — 模考 + 口语题库扩容

Branch: `feature/mock-speaking-bank` (based on v61). No build step, plain JS/CSS/HTML as before.

## What changed

### New files
- `pte-speak-bank.js` — expanded speaking bank, appends to existing banks at load:
  - Read Aloud: +48 original passages (12 → **60**), each 72–82 words, labelled 「自制练习段落」
  - Describe Image: +25 charts (5 → **30**; bar/line/pie/table/flow), drawn by existing `PTELogic.svgChart()`, structure/model hints generated from the data
  - Repeat Sentence: +50 original sentences (50 → **100**)
- `pte-mock.js` — sectional mock test module （模考 tab inside PTE):
  - Exam order, 28 items, ~55 min: Speaking RA×3 + DI×2 + RS×5 (hidden text) → Writing SWT (10 min) + WE (20 min, word count) → Reading vocab quiz ×10 → Listening SST (10 min) + WFD×5
  - Per-item timers, no pause, auto-advance, progress bar
  - Scoring reuses `PTESpeakEval` coverage, `PTEWriteEval` tiers, `PTELogic.diffWords`; self-rating fallback when no speech recognition
  - Results mapped to PTE 10–90 **estimates**, compared with Competent (L47 R48 W51 S54) and Proficient (L58 R59 W69 S76) lines, per-item breakdown
  - History in localStorage key `epMockHistory` (main `ep` progress untouched)

### Edited files
- `pte-app.js` — 模考 button in `pteModes`, `mock` routing in `pteView`, mode whitelist, RS 「考试模式（隐藏原文）」 view + reveal action, RS header counts now dynamic
- `pte-logic.js` — `ensureState` accepts `mode:'mock'` and `rsView:'exam'`
- `pte-speak-ui.js` — RA header/source text updated for the mixed bank
- `index.html`, `sw.js` — load/precache the two new files; version bumped v61 → v62 with `node tools/bump.mjs 62`
- `style.css` — `.mock-table` styles appended

## Scoring limits (also shown in-app)
Estimates only, not Pearson scores. Speaking = browser recognition coverage or self-rating; Writing = local heuristics; Reading = vocabulary quiz (bank has no timed FIB yet) so Reading estimate runs optimistic. Use for trend/shortfall tracking.

## How to deploy
Option A (recommended): merge/push this branch to `main`; GitHub Pages redeploys automatically. The v62 cache-busting tags + service-worker cache name force clients to refresh.
Option B: copy the changed/added files listed above over the existing repo files, commit and push. Keep the `?v=62` tags in `index.html`/`sw.js` consistent — or run `node tools/bump.mjs <next>` after copying.

## Verified
- `node --check` on all changed JS: OK
- Existing test suite `node --test test/pte.test.mjs`: 66/66 pass
- Headless bank load: RA 60 / DI 30 / RS 100, unique IDs, all DI charts render SVG with structure+model
- Headless mock run: home → 28 items → results + history saved
- Local `python3 -m http.server` + curl: index and new assets return 200
