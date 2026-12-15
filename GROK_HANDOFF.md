# GROK_HANDOFF — Daily English v62 补丁交接包

这份文件是给 Grok（或任何接手改代码的 AI/人）用的。把下面「可直接粘贴的提示词」整段发给 Grok，再把 zip 包（`english-practice-updated.zip`，完整站点）或本仓库分支 `feature/mock-speaking-bank` 交给它即可。

---

## 1. 可直接粘贴的提示词（发给 Grok）

```
你接手的是一个已经上线的 PTE 备考网页应用，请在不破坏现有功能的前提下，把 v62 补丁整合部署。


- 名字：Daily English（当前 v62），作者 Joel 自制的 PTE 备考 app，目标是 PTE 四个7（Proficient：听58/读59/写69/说76）。
- 部署：GitHub Pages 静态站点 https://vastzhuo.github.io/english-practice/
- 技术：纯 HTML/CSS/原生 JS，无构建步骤、无框架、无后端。直接改文件、push 到 main 分支即部署。
- 结构：index.html 按顺序加载一堆 <script>；app.js 是主程序（词汇/测验/跟读/进度），PTE 部分在 pte-app.js（子标签切换 pteModes）+ 各题型数据文件（pte.js=WFD、pte-rs.js=RS、pte-read.js=阅读、pte-we.js=作文、pte-sst.js=听力总结、pte-ra.js=朗读、pte-di.js=描述图片、pte-swt.js=书面总结）和 UI 文件（pte-speak-ui.js、pte-we-ui.js、pte-sst-ui.js），评分逻辑在 pte-logic.js / pte-speak-eval.js / pte-write-eval.js。
- 进度数据存在浏览器 localStorage 的 `ep` 键里，绝对不能改这个键的结构或清掉它。


补丁在分支 feature/mock-speaking-bank（或 zip 包 english-practice-updated.zip 里，是完整站点）。内容：
1. 新增 pte-speak-bank.js：口语题库扩容。加载时往现有题库里追加——RA 朗读 +48 段自写段落（12→60 段，每段72–82词）、DI 描述图片 +25 张图（5→30，柱/线/饼/表/流程，用现有 PTELogic.svgChart() 运行时画 SVG，无图片文件）、RS 复述 +50 句（50→100）。
2. 新增 pte-mock.js：模考模块。PTE 标签里多一个「模考」子标签。按真考顺序组卷28题约55分钟：口语 RA×3+DI×2+RS×5（隐藏原文）→ 写作 SWT(10分钟)+WE(20分钟带字数统计) → 阅读词汇10题 → 听力 SST(10分钟)+WFD×5。每题计时、不能暂停、到时自动下一题、有进度条。评分复用现有 pte-speak-eval.js（识别覆盖率）、pte-write-eval.js（写作档位）、pte-logic.js 的 diffWords（听写逐词比对）；没有语音识别时用三档自评。成绩换算成 PTE 10–90 估算分，和 Competent（听47/读48/写51/说54）、Proficient（听58/读59/写69/说76）两条线对比，逐题明细，历史成绩存 localStorage 的新键 epMockHistory（不动 ep 键）。
3. RS 增加「考试模式（隐藏原文）」：只听不看，复述完点「揭晓原文」对照，和真考一致。
4. 版本号 v61→v62（index.html 的?v=62、页眉 v62、sw.js 缓存名 ep-v62 和预缓存列表），用仓库自带工具 node tools/bump.mjs 62 完成的。


- 如果拿到的是分支：把 feature/mock-speaking-bank 合并到 main 并 push，GitHub Pages 会自动重新部署。不要改其他分支的内容。
- 如果拿到的是 zip：把 zip 里的文件覆盖到仓库根目录（同名覆盖、新增文件直接放进去），确认没有删掉任何原有文件（尤其 audio/ 目录、words.js、synonyms.js、icon*.png、manifest.json），然后 commit + push。
- 不要引入构建工具、框架或 npm 依赖；保持纯静态。不要改 localStorage 的 ep 键结构；模考历史只用 epMockHistory 键。
- 移动端优先：所有新 UI 沿用现有.card/.btn/.pte-sub 等样式类，不要加桌面专属布局。


1. 打开 https://vastzhuo.github.io/english-practice/ ，页眉显示 v62（若还是 v61，是 service worker 缓存，强制刷新或等几分钟）。
2. 点底部 PTE 标签：子标签里有「模考」按钮；RA 显示60段、DI 显示30张图、RS 显示100句。
3. RS 点「考试模式（隐藏原文）」：原文不显示，点播放能听，点「揭晓原文」才出现句子。
4. 点「模考」→「开始模考」：出现第1题和倒计时、进度条；点「下一题」能走完28题；交卷后出现四科估算分、和两条线的差距、逐题明细；回模考首页能看到刚保存的历史记录。
5. 原有功能抽查：Learn/Quiz/跟读/开车/WFD/WE/SST/语法/Progress 都能打开，之前的学习进度还在（没被清掉）。
6. 手机上打开一次，确认按钮可点、图表不溢出屏幕。


- 模考成绩是本地估算（识别覆盖率+规则评分），不是 Pearson 官方分，界面里已经标注「估算」，不要把标注删掉或改成官方口径。
- 阅读模考用的是词汇题（题库暂无限时填空题），估算偏乐观，界面已注明，保留注明。
- 口语语音识别需要 Chrome/Edge + 麦克风权限；不支持时自动降级为自评，不要报错。
- 新增题库内容是自写练习材料，标注为「自制」，不要改成「真题」字样。
- 改任何 JS 后先跑 node --check <文件> 和 node --test test/pte.test.mjs（应66个全过）再 push。
- 以后改版本记得用 node tools/bump.mjs <新版本号> 一次改齐四处版本号，不要手改。
```

---

## 2. 文件清单（新增 / 修改）

| 文件 | 状态 | 用途 |
|---|---|---|
| `pte-speak-bank.js` | 新增 | 口语扩容题库：RA+48、DI+25、RS+50，加载时追加进现有题库 |
| `pte-mock.js` | 新增 | 模考模块：组卷、计时、评分、成绩单、历史（localStorage `epMockHistory`） |
| `pte-app.js` | 修改 | 模考子标签按钮+路由；RS 考试模式（隐藏原文）视图与揭晓动作；RS 标题计数动态化 |
| `pte-logic.js` | 修改 | `ensureState` 接受 `mode:'mock'`、`rsView:'exam'`（否则会被重置回 WFD/跟读） |
| `pte-speak-ui.js` | 修改 | RA 页眉文案更新为混合题库（SST转写+自制段落） |
| `index.html` | 修改 | 加载两个新脚本；版本号 v62 |
| `sw.js` | 修改 | 预缓存加入两个新文件；缓存名 ep-v62 |
| `style.css` | 修改 | 末尾追加 `.mock-table` 表格样式 |
| `CHANGELOG-PATCH.md` | 新增 | 补丁说明与部署方法 |
| `GROK_HANDOFF.md` | 新增 | 本文件 |

未动：`app.js`、`words.js`、`synonyms.js`、各题型原数据文件、`audio/`、图标、`manifest.json`、测试与工具。

## 3. 风险点（Grok 整合时重点检查）

1. **脚本加载顺序**：`pte-speak-bank.js` 必须在 `pte-ra.js`/`pte-di.js`/`pte-rs.js` 之后加载（它往这三个题库里追加）；`pte-mock.js` 必须在 `pte-app.js` 之后（用到 `pteModes`/`pteRefresh`）。index.html 里已经排好，覆盖文件时不要调换顺序。
2. **版本号四处一致**：index.html 的 `?v=`、页眉 `v62`、sw.js 缓存名、sw.js 预缓存列表。不一致会导致用户拿到旧缓存、看不到新功能。用 `node tools/bump.mjs <版本号>` 改，不要手改。
3. **localStorage 兼容**：主进度键 `ep` 结构未动；模考历史是新键 `epMockHistory`。整合时不要清缓存式地改键名，否则 Joel 的学习进度会丢。
4. **mode 白名单两处**：`pte-app.js` 点击处理和 `pte-logic.js` 的 `ensureState` 都加了 `'mock'`；只改一处的话，点模考会被重置回 WFD。RS 的 `rsView:'exam'` 同理在两处处理。
5. **语音识别降级**：`pte-mock.js` 里识别不可用时走自评；Safari/无麦克风权限不能报错卡死。验证时在不支持识别的浏览器打开模考口语题确认能自评过关。
6. **SST 音频路径**：模考听力用 `pte-sst.js` 里的 `mp3` 相对路径（`audio/sst/...`），zip 覆盖时确认 `audio/` 目录完整保留。
7. **估算标注**：成绩单和模考首页的「估算、非官方分」警告是刻意保留的，不要删除。
