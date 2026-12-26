# Test report

**Run date:** 2026-12-20 · **Build:** this pull request · **Plan:** [TEST_PLAN.md](TEST_PLAN.md) · Japanese: [TEST_REPORT.ja.md](TEST_REPORT.ja.md)
CI repeats every run below on each push (see the CI badge in the README).

## 1. Summary

| Level | Tests | Passed | Failed | Notes |
|---|---:|---:|---:|---|
| Static (ESLint, `tsc --noEmit`) | 2 checks | 2 | 0 | No warnings |
| Unit | 328 | 328 | 0 | 25 files |
| Integration (API routes, job sources + cache with faked network) | 13 | 13 | 0 | 3 files |
| System / E2E (production build, Chromium) | 58 | 58 | 0 | axe: 0 violations of any impact |
| **Total** | **376** | **376** | **0** | |

Exit criteria from the plan: **met**.

Run on Linux with Playwright Chromium (Node 22) for the first-view motion change (S-47, S-48); CI repeats the run on each push.

## 2. Coverage (unit + integration, `lib/` and `app/api/`)

| Metric | Result | Threshold |
|---|---:|---:|
| Lines | **99.72%** | 90% |
| Branches | **94.89%** | 80% |
| Functions | 99.71% | - |
| Statements | 99.12% | - |

Uncovered lines are defensive fallbacks (for example, re-throwing an unexpected error in `app/api/analyze/route.ts:17`, a missing-value guard in `lib/salary.ts`). UI components are covered by the E2E level instead of line coverage.

## 3. Results by case

| Plan ID | Result | Evidence |
|---|---|---|
| U-01 – U-03 Skills | Pass (9 tests) | `tests/unit/skills.test.ts` |
| U-04 – U-08, U-22, U-24 Match, level, pay and blockers, role gate | Pass (61 tests) | `tests/unit/match.test.ts` |
| U-09 – U-11 Salary | Pass (17 tests) | `tests/unit/salary.test.ts` |
| U-12 Adzuna | Pass (6 tests) | `tests/unit/adzuna.test.ts` |
| U-13 Jobs (including the sidebar source label) | Pass (10 tests) | `tests/unit/jobs.test.ts` |
| U-19 Company boards | Pass (14 tests) | `tests/unit/boards.test.ts` |
| U-20 Cache | Pass (6 tests) | `tests/unit/cache.test.ts` |
| U-21 Paste | Pass (3 tests) | `tests/unit/paste.test.ts` |
| U-23 Ranking check | Pass (7 tests) | `tests/unit/preferences.test.ts` |
| U-25 Ranking evaluation | Pass (5 tests): precision@5 1.00, NDCG@10 1.00, accuracy 1.00 (22/22) | `tests/unit/ranking-eval.test.ts` |
| U-26 README sync | Pass (8 tests) | `tests/unit/readme-sync.test.ts` |
| U-27 Label agreement | Pass (9 tests, fictional example only) | `tests/unit/label-agreement.test.ts` |
| U-28 Motion timings | Pass (6 tests) | `tests/unit/motion.test.ts` |
| U-29 – U-32 List state, saved and hidden, first-visit guide, why this score, list rendered on the server, phone Filters count, tie-break for equal scores, card reasons (U-36) | Pass (30 tests) | `tests/unit/usability.test.ts` |
| U-33 Analysis mode in the browser | Pass (3 tests) | `tests/unit/modes.test.ts` |
| U-14 – U-15 Analysis | Pass (10 tests) | `tests/unit/analyze.test.ts` |
| U-16 Profile/Tracker | Pass (8 tests) | `tests/unit/profile-tracker.test.ts` |
| U-17 – U-18 i18n/Validation | Pass (7 tests) | `tests/unit/i18n-validate.test.ts` |
| I-01 – I-05 | Pass (5 tests) | `tests/unit/api.test.ts` |
| I-06 – I-07 | Pass (4 tests) | `tests/unit/api-analyze-live.test.ts` |
| I-08 – I-11 | Pass (4 tests) | `tests/unit/jobs.test.ts` (live, fake network, temporary cache folder) |
| U-34 – U-35 Resume reading, scored for you or the sample | Pass (7 tests) | `tests/unit/resume.test.ts` |
| U-37 Blind labels | Pass (7 tests) | `tests/unit/blind-label.test.ts` |
| U-38 3D job city layout | Pass (33 tests) | `tests/unit/city.test.ts` |
| U-39 World job city (pay, map, sample jobs) | Pass (13 tests) | `tests/unit/world.test.ts` |
| S-01 – S-58 | Pass (58 tests) | `tests/e2e/app.test.mjs` |

Screens checked by eye after the E2E run (demo mode):

| Desktop, English | Desktop, Japanese | Phone (390 px) | Check a posting |
|---|---|---|---|
| ![Jobs EN](screenshot-jobs-en.png) | ![Jobs JA](screenshot-jobs-ja.png) | ![Phone](evidence/mobile-jobs.png) | ![Check](screenshot-check.png) |

### 3D job city

A new page, `/city` (linked from the Jobs heading), shows the jobs of the last search as a 3D city (Three.js 0.187): one tower per job, scored for the active profile and filtered like the list (minimum match, remote only, hidden jobs). Office jobs stand in their area (Vancouver, North Shore, Burnaby, Richmond, Surrey, elsewhere), grouped by company; remote jobs float on a ring. Height and colour follow the match score. Nothing picked, a tour visits the six best matches; picking a tower or a job in the list beside the scene shows it, with a link that opens it in the list. Phones (≤ 640 px) get a lower pixel ratio and no bloom; a remembered Motion switch and reduced motion stand the city still; without WebGL a fallback points to the list beside it. The placement rules are pure functions in `lib/city.ts`; the scene itself is checked in the browser. New tests: eleven unit cases (U-38) and S-49 – S-53 (desktop 1440 px and phone 390 px with no horizontal scroll and axe 0, pick and open in the list, list filters, Motion off and reduced motion, links both ways in EN and JA). S-39 (the first card in a phone's first screen) and S-19 (CLS and axe on every page) still pass with the new link next to the Jobs heading.

### 3D job city review fixes

A harsh review of the live `/city` page found a dark scene, towers crowding each other, heights that looked equal, area labels hidden under towers, an auto tour that hid whether a click worked, towers too thin to tap on a phone and a live region that announced every tour step. Fixes: brighter lighting with a lit shoreline and street grid; wider lot and tower spacing; heights spread over the range of the scores on screen (`towerHeightIn`); area labels drawn under tower tags as high-contrast pills; a glowing base ring in place of the thin beam; a touch picks the nearest tower top within 28 px and a drag does not pick; picking stops the tour, says so, and offers "Back to the tour"; the panel is announced only after a pick. New tests: three unit cases in U-38 (height range, spacing, nearest tower) and S-50 now checks the announcement switch, the tour line and the back-to-tour button.

### Counts that roll, a pill that slides

Two small touches from a list of free UI libraries. The job count above the list and the counts in the All / Saved / Hidden buttons now roll only the digits that changed (NumberFlow, MIT), so saving or filtering shows what moved; the plain sentence stays in a visually hidden span, so each button is still named once ("Saved (1)") and screen readers never hear the rolling copy. The filled background of the chosen view and of "Scored for you / sample" is one shared-layout element (Motion `layoutId`, 250 ms) that slides to the new choice instead of jumping. Until the motion code has loaded, or with reduced motion, both show the plain text and a plain filled button. New tests: `tests/unit/count-text.test.ts` (2: the words around the number in both languages) and S-58 (rolling digits hidden from screen readers with one accessible name, the pill moves to the chosen view, nothing rolls or slides with reduced motion). Run locally on Linux (Node 22, Playwright Chromium): 325 / 325 Vitest (lines 99.68%, branches 94.61%); browser tests run in CI.

### 3D job city on a real map, with camera controls

The city now stands on a real map of Metro Vancouver: land, lakes and rivers, parks, highways and primary roads from OpenStreetMap, baked by `scripts/build-city-map.py` into `lib/city-map.json` (about 15 KB gzipped; the page still makes no outside requests). Each area sits at its real place (`project` in `lib/city.ts`, the same projection as the script); jobs from other cities stand on an island in the Strait of Georgia. The map credit links to the OpenStreetMap copyright page. Visitors can turn the camera (drag; on touch a sideways drag, so an up-down swipe still scrolls the page), zoom (wheel, pinch or the + and − buttons) and reset it (the button or a double-click); a drag never picks a tower, and moving the camera stops the automatic orbit until reset. New tests: five unit cases in U-38 (same projection as the baked map, areas on land at their real place, water and land checks, point in polygon, data size) and S-54 (drag without a pick, zoom, reset, double-click, wheel without page scroll, touch-action, credit and button names).

### 3D job city: labels and legend (re-review)

A second review of the live page (79/100) found area names and job tags overlapping round Vancouver, a ring of remote jobs that first-time visitors could not read, and a small legend. Labels now make room for each other every frame (`separateLabels` in `lib/city.ts`: job tags stay put, area names take the smallest shift that clears them), the ring carries its own label ("Remote jobs (ring)"), and the legend is larger with an entry for the ring. Three unit tests cover the label rule.

A third pass made the best matches easy to find: the three best jobs stand wider with a #1–#3 badge (`topMarks`), a picked or hovered tower shows the job title under the company and score, and the shaders compile in parallel before the first frame (`compileAsync`) so the first paint has no long shader-compile task. One unit test covers the ranks and titles.

### World job city

The new page `/city/world` shows software developer pay in 13 tech hubs as pillars on a Three.js world map. Each city has one official source (BLS OEWS for the US, Job Bank for Canada, ONS ASHE for London, Entgeltatlas for Germany, MOM for Singapore, Jobs and Skills Australia, job tag for Japan), kept in `data/world-pay.json` with its own statistic (median or mean, percentiles), period, reference date and licence; figures are converted to CAD at Bank of Canada rates of 18 Dec 2026 only to compare cities. The map is Natural Earth 1:110m land (public domain), baked by `scripts/build-world-map.py` into `lib/world-map.json` (about 15 KB gzipped), so the page still makes no outside requests. Picking a city shows its pay panel and fictional sample jobs (`data/world-jobs.json`) scored for the active profile. New tests: eight unit cases in U-39 (source, licence and exchange rate for every city, annual conversion, CAD conversion and unknown currency, pay order, projection, pillar heights, map data, fictional jobs per hub) and S-55 – S-57 (13 pillars and a pay-ordered list on desktop and phone with no horizontal scroll, axe 0 and no errors; official pay, source and scored jobs for a picked city; links to and from the 3D city, camera buttons, Japanese).


A second pass on the world page after a harsh review: the source, occupation, reference date, licence and note of every city now have Japanese versions in `data/world-pay.json` (`*Ja` fields, picked by `cityNote`), so the Japanese page no longer shows English source notes; on phones the city tags stay inside the stage (`placeLabels` slides a tag back inside and only moves it to a free spot that is still inside; a tag with no free spot is hidden, never the picked one). New tests: four unit cases in U-38 (`placeLabels`), two in U-39 (a Japanese note for every city, language fallback); S-55 and S-57 now check that every drawn tag is inside the stage and clear of the others, and that the Japanese pay panel shows Japanese source notes. A third pass gave every sample job a Japanese title (`titleJa`, scoring still reads `title`) and turned the tag of a hub that is off the stage into a dashed edge marker with an arrow towards it (`labelEdge`, `data-edge`). New tests: two unit cases in U-38 (`labelEdge`, an off-stage label marked at the edge), one in U-39 (a Japanese title for all 30 sample jobs); S-57 checks the Japanese job titles and an edge marker after zooming in. A fourth pass shows the fictional marker of a sample job's company in the page language (`companyLabel`: "（架空）" on the Japanese page, the stored English data unchanged). New tests: one unit case in U-39; S-57 checks that the Japanese job list shows "（架空）" and no "(fictional)". A fifth pass keeps the bracketed tech stack of a sample job title together, so on a phone a long title wraps before "(Python / AWS)" instead of inside it (`titleParts`). New tests: one unit case in U-39; S-57 checks on a phone that every stack sits on one line. A sixth pass makes the control hint over the 3D city and the world map name the gestures of the device: "scroll to zoom" with a mouse, "pinch to zoom" on a touch screen (CSS `pointer: coarse`), in the same words on both pages; S-57 checks both hints on desktop and on a touch phone. A seventh pass ties a moved tag to its pillar: when a tag is moved to clear the others, a thin leader runs from its edge to the pillar's top (`leaderLine`, a CSS pseudo-element). New tests: three unit cases in U-38; S-57 checks that a moved tag has a leader. An eighth pass shapes the desktop stage to the map (5:4, 440–560px tall, instead of a fixed 560px with an empty band under the map) and treats the controls hint as a fixed box, so no tag sits on it; S-57 checks both.
### Blind labelling round

A new page, `/label` (linked from Profile), shows postings with their title, company and description only, in a fixed order by a hash of the id. The visitor marks Apply or Skip; labels are kept in localStorage (`odj.blindLabels`, also removed by *Delete my data*) and exported as JSON in the label-agreement format or as CSV. Nothing is scored until *Reveal agreement with the score*, which then shows agreement at 65, the all-skip baseline, AUC (when both labels exist) and the biggest disagreements. New tests: seven unit cases (U-37) and S-45 (EN and JA, axe 0, 375 px, export contents, reload, delete). The Jobs list is unchanged, so no Lighthouse rerun.

### Card reasons round

Each job card now shows its top one or two reasons next to the score, on one line under the company: without a blocker the matched skills (two at most) and then *Vancouver area* or *Remote OK*; with a blocker, the blocker first in the warning colour, then the matched skills (for example "Co-op or internship · SQL, React match"). They come from the scorer's own result (`cardReasons` in `lib/list-state.ts`), so they never disagree with the score, and the server-rendered list carries them, so nothing appears or moves after load. The line has a fixed height and the loading skeleton has the same line, so cards keep one height. New tests: five unit cases (U-36) and S-44 (desktop 1400 px and phone 375 px, EN and JA, the co-op blocker first, re-ranked for another profile). S-19 (CLS and axe on all pages), S-26 (skeletons, no shift) and S-39 (the whole first card in a phone's first screen at 390 and 375 px, EN and JA, guide open or closed) still pass. README screenshots and clips were regenerated.

Lighthouse, same method (`scripts/lighthouse-mobile.mjs`, phone defaults, pinned to the performance cores, `main` at 5cf537b in a separate worktree with its own `npm ci` and build, measured side by side, 7 rounds). Medians:

| Page | `main` | This branch |
|---|---|---|
| Floor (static page) | 100 | 100 |
| Jobs (the only page changed) | 100, TBT 85 ms | 100, TBT 88 ms |
| Check a posting | 99 | 99 |
| Tracker | 100 | 100 |
| Profile | 96 | 100 |

One round (r1) ran on a slow core (benchmark index about 500–630) and both builds scored 73 on Jobs; in r4 Jobs scored 88 against 93. CLS 0 and Accessibility 100 on every run. The server-rendered list grows by the reason fields (the unit test keeps the card data under 45% of the full postings, was a third).

### Role gate round

Readers of the evaluation write-up pointed out that a non-development posting could still rank above one the owner would apply to: on the 20 real postings the Data Analyst scored 44 (fit 84 − 40 for the "not a development role" blocker), above a Senior Full Stack Engineer labelled apply at 43. The blocker now also **caps the score at 20** (`ROLE_GATE_CAP` in `lib/match.ts`; the cut is in `breakdown.roleCap`), and the detail and *Why this score* show "Score capped at 20, so it stays below developer roles" under the blocker. New tests: four unit cases in U-24 (cap and recorded cut, lower scores and developer roles untouched, the Data Analyst case, role family), two README-sync cases (the cap is stated in both READMEs), a wrong-pairs case in U-27 (the fictional analyst no longer outranks the relocation apply, so wrong pairs are checked with stored scores), and S-43 (EN and JA, on Check a posting).

Every committed evaluation was re-run (the change was made after seeing all of them, so none is untuned for this rule any more):

| Set | Before | After |
|---|---|---|
| Fictional 22, setting off (CI floors) | P@5 1.00, NDCG@10 1.00, accuracy 1.00 | unchanged |
| Fictional 22, shipped default | 1.00 / 0.97 / 0.91 | unchanged |
| Owner labels, 20 real | AUC 0.93 (78/84), P@5 0.80, P@6 0.67, accuracy 0.80 | AUC 0.94 (79/84), others unchanged |
| Holdout 1 (all skip) | accuracy 0.90 off / 0.80 default | unchanged |
| Holdout 2, setting off | AUC 0.90 (85/96, 2 ties), accuracy 0.75, P@5 1.00 | AUC 0.89 (84/96, 2 ties), others unchanged |
| Holdout 2, shipped default | AUC 0.83 (79/96, 2 ties), accuracy 0.70 | AUC 0.83 (78/96, 3 ties), others unchanged |

On holdout 2 the rules label the Technical Product Manager apply (they have no role test); the cap moves it from 32 to 20, which costs one pair.

### Tie-break round

Equal scores in the list now have a fixed, stated order: **more matched skills first, then the newer posting, then the job id** (before: alphabetical by title). Scores are not changed, only the order of equal ones; pay and date sorts fall back to the same order. When the match-sorted list has any equal scores, a line under the cards says so: "Same score: ordered by matched skills, then newest." / 「同じスコアは、一致したスキルが多い順、次に新しい順に並べています。」. In the demo list the ties are 92/92 (demo-01 matches 10 skills, demo-02 9), 78/78 (3 skills each; demo-11 is newer) and 0/0 (demo-04 matches 6, demo-05 0), so the visible order did not change. The server-rendered list carries only the matched-skill count (`{ length: n }`), not the names, to keep the page small. New tests: three unit cases in U-29 and S-42 (EN and JA, after a fetch, the note gone when no ties are left or when sorted by pay). The note sits under the list, so the first card on a phone does not move (S-39 still passes).

Lighthouse, same method (`scripts/lighthouse-mobile.mjs`, 13.8.0 phone defaults, pinned to the performance cores, `main` at 7e3db6b in a fresh worktree with its own `npm ci` and build, and this branch side by side, 7 rounds each). Two runs; in both, another program on the machine (a local model server not started by this work) loaded the CPU to 60–83% for three of the seven rounds, and the floor page still scored 96–100. Medians over all 14 rounds, and over the 8 rounds that started at 30% CPU or less:

| Page | `main`, all 14 | Branch, all 14 | `main`, 8 quiet | Branch, 8 quiet |
|---|---|---|---|---|
| Jobs (the only page changed) | 91.5, TBT 371 ms | 91.5, TBT 360 ms | 97.5, TBT 184 ms | 98.5, TBT 150 ms |
| Check a posting | 99.5 | 87.5 | 100 | 100 |
| Tracker | 99.5 | 97.5 | 100 | 100 |
| Profile | 94.5 | 98 | 100 | 100 |

Per run, Jobs was 93 vs 96 (`main`) in the first and 90 vs 87 in the second. Check a posting, Tracker and Profile have no code change; their all-round gaps (both directions) come from which build was being measured during the loaded rounds, and disappear in the quiet rounds. CLS 0 and Accessibility 100 on every run.

### Data-source label (demo source round)

Before, the sidebar said "Jobs by **Adzuna**" on every page, including the demo, where every posting is fictional. Now it depends on what can actually be on screen:

| Mode | Sidebar (EN / JA) | Posting detail |
|---|---|---|
| Demo | "Sample jobs (fictional)" / 「サンプル求人（架空）」; no Adzuna link | "Sample job (fictional)" / 「サンプル求人（架空）」 |
| Live, no Adzuna keys | "Jobs from company job boards (Greenhouse, Ashby)" / 「求人：企業の採用ページ（Greenhouse, Ashby）」 | "From the company job board (Greenhouse)" etc., as before |
| Live, Adzuna keys set | The same line, plus "Jobs by **Adzuna**" linking to adzuna.ca | Adzuna postings keep their "Jobs by **Adzuna**" link |

The service names come from `data/companies.json` (Greenhouse and Ashby today; Lever is supported but unused), not from a fixed string (U-13). S-12 now checks the demo label on all four pages in English and Japanese, with no Adzuna link or text anywhere; new case S-41 checks a mocked live Adzuna posting keeps its attribution link and an Ashby posting has none. axe: 0 violations. The sidebar footer is hidden below 768 px, so the phone screenshots did not change; the desktop screenshots and the README clips were re-recorded.

Lighthouse, same method (`scripts/lighthouse-mobile.mjs`, 13.8.0 phone defaults, pinned to the performance cores, `main` at d3fbe28 in a fresh worktree and this branch side by side, 7 rounds, median (range), TBT median):

| Page | `main` | Branch |
|---|---|---|
| Jobs | 99 (98–100), 119 ms | 99 (78–100), 149 ms |
| Check a posting | 100 (95–100), 61 ms | 100 (95–100), 77 ms |
| Tracker | 99 (97–100), 98 ms | 100 (94–100), 86 ms |
| Profile | 99 (96–100), 109 ms | 100 (95–100), 67 ms |

CPU load before each round 9.6–21%; floor page 100 in every round; CLS 0 and Accessibility 100 everywhere. The branch's three lower Jobs rounds (96, 78, 91) ran with a low benchmark index (1,145, 713 and 1,752: Chrome on a slow core); in the other four (index 2,676–3,006) it scored 99–100, like `main` (98–100). The change is server-rendered text in the sidebar and one line in the detail; no script was added.

### Performance and bundle (motion change)

Lighthouse 13.8.0, `--preset=desktop`, Jobs page of a local production build in demo mode. The build before this change (1ab4cd0) and this build were served side by side and measured in turn, 6 runs each, on the same Windows machine (other programs were running, so single runs vary).

| Build | Performance (median, range) | LCP median | TBT median | CLS | Accessibility |
|---|---:|---:|---:|---:|---:|
| Before (1ab4cd0) | 99 (89–100) | 0.71 s | 69 ms | 0 | 100 |
| After | 97.5 (94–99) | 0.87 s | 115 ms | 0 | 100 |

JS loaded by the Jobs page (from the files in the prerendered HTML): 193.6 → 210.9 KB gzip (+17.3 KB; 615.6 → 659.3 KB raw). The animation and layout features are a separate 32.9 KB (gzip) chunk loaded on the first pointer, touch or key input, or after a few idle seconds.

### Phone filters round

On a phone (below 768 px) *Remote only*, *Min. match* and *Sort* fold behind one **Filters** button next to Search (`aria-expanded`, `aria-controls`, "Filters · n" for settings changed from the default). Search, *Use your resume* / the switch and the list settings row with *Min. pay* stay visible. At 390 × 844 the first card's top moved from 695 to 563 px and its bottom from 849 to about 709 px, so the whole first card is in the first screen (the same at 375 × 812, EN and JA, guide open or closed; S-39). From 768 px up nothing changed: full-page screenshots at 768, 1024 and 1440 px are pixel-identical to `main`. The only exception is 768 px in Japanese, and two runs of `main` differ from each other there too. Before/after (390 px, EN/JA, closed, guide open, filters open): [docs/ux-review/phone-filters-2026-12-15/](ux-review/phone-filters-2026-12-15/) (`scripts/phone-filters-shots.mjs`).

S-34 step counts are unchanged (desktop / phone: 1 / 2, 2 / 3, 2 / 2, 3 / 3, 3 / 3; dead ends 1 / 1): *Min. pay* stays a visible field, not behind the button. New cases S-39 and S-40; axe 0 with the panel closed and open; CLS 0 when it opens.

Lighthouse, same method (`scripts/lighthouse-mobile.mjs`, 13.8.0 phone defaults, pinned to the performance cores, `main` at bdd9721 in a fresh worktree and this branch side by side, 7 rounds, median (range)). Three runs, because the first two disagreed on Jobs:

| Page | Run 1 `main` → branch | Run 2 `main` → branch | Run 3 `main` → branch | All 21 rounds `main` → branch (TBT) |
|---|---|---|---|---|
| Jobs | 96 (90–100) → 98 (81–100) | 100 (96–100) → 99 (98–100) | 99 (91–100) → 98 (95–100) | 99 → 99 (119 → 123 ms) |
| Check a posting | 100 → 100 | 100 → 100 | 100 → 99 (89–100) | 100 → 100 (60 → 66 ms) |
| Tracker | 100 → 100 | 100 → 100 | 100 → 100 | 100 → 100 (63 → 65 ms) |
| Profile | 100 → 100 | 100 → 100 | 96 → 100 | 100 → 100 (68 → 63 ms) |

CPU load before each round 3.6–27%; floor page 100 in every run; CLS 0 and Accessibility 100 everywhere. **Jobs is not 100 on this machine today for either build**: pooled over 21 rounds it is 99 for both `main` and the branch, with the same TBT. The change adds one button and a hidden panel class, and no script. Check a posting, Tracker and Profile have no code change.

### Line above the list and Lighthouse (list header round)

The line under the Jobs title held *Use your resume*, *Edit profile*, *How the score works* and *Min. pay* side by side. Now a first-time visitor sees one filled, fully round button, *Use your resume*; once they have a profile of their own, the *Scored for you / Sample profile* switch takes its place (the resume stays on Profile). *Edit profile*, *How the score works* and *Min. pay* are a labelled group ("List settings") on a quieter line under it. Minimum pay stays a visible field, not behind a menu, so S-34 does not get a step. Before/after screenshots (1440 px and 375 px, English and Japanese, a first-time visitor and one with their own profile, scale 1): [docs/ux-review/list-toolbar-2026-12-15/](ux-review/list-toolbar-2026-12-15/), taken with `scripts/list-toolbar-shots.mjs`.

S-34 step counts are unchanged (desktop / phone: 1 / 2, 2 / 3, 2 / 2, 3 / 3, 3 / 3; dead ends 1 / 1), so the ceilings stay. On a phone the line is 20 px taller than before; the first card's *Save* is still on screen (its centre at 805 of 812 px), which S-34 checks. New cases S-37 and S-38; axe 0 on all four pages and on the new header at both sizes; CLS 0.

Lighthouse, same method (`scripts/lighthouse-mobile.mjs`, 13.8.0 phone defaults, pinned to the performance cores, `main` at 6d84b9b and this branch side by side, 7 rounds, median (range)). Two runs. In the first (CPU load 19–29%, benchmark index 586–3247) the branch was lower on Jobs (97 vs 100), Tracker (96 vs 100) and Profile (98 vs 100); Tracker and Profile have no code change, and the lower runs came with TBT spikes on single runs, so it was run again. Second run (CPU load before each round 7–30%; floor 100 (99–100)):

| Page | Performance `main` → branch | TBT `main` → branch | LCP `main` → branch | CLS | Accessibility |
|---|---|---|---|---:|---:|
| Jobs | 100 (88–100) → 100 (88–100) | 35 → 40 ms | 0.76 → 0.76 s | 0 | 100 |
| Check a posting | 100 (99–100) → 100 (92–100) | 40 → 43 ms | 0.76 → 0.76 s | 0 | 100 |
| Tracker | 100 (97–100) → 100 (93–100) | 46 → 44 ms | 0.76 → 0.76 s | 0 | 100 |
| Profile | 100 (90–100) → 100 (91–100) | 47 → 37 ms | 0.76 → 0.76 s | 0 | 100 |

No page is lower in the second run; the first run's gaps are within the spread of a single page on this machine.

### Lighthouse (own resume round)

Same method (`scripts/lighthouse-mobile.mjs`, 13.8.0 phone defaults, pinned, `main` at a5a9b18 and this branch side by side, 7 rounds, median (range)). Two runs; in the first, Check a posting was one point lower (99 (86–100) vs 100 (84–100)), within the spread, so it was run again. Second run (CPU load before each round 16–28%; floor 100 (99–100)):

| Page | Performance `main` → branch | TBT `main` → branch | CLS | Accessibility |
|---|---|---|---:|---:|
| Jobs | 100 (98–100) → 100 (99–100) | 73 → 55 ms | 0 | 100 |
| Check a posting | 100 (97–100) → 100 (99–100) | 62 → 68 ms | 0 | 100 |
| Tracker | 100 (94–100) → 100 (80–100) | 77 → 62 ms | 0 | 100 |
| Profile | 100 (94–100) → 100 (94–100) | 61 → 61 ms | 0 | 100 |

### First-time task test and Lighthouse (task test round)

S-34 runs five first-time tasks from a fresh browser at 1440 px and 375 px and counts steps and dead ends ([docs/ux-review/task-test-2026-12-15.md](ux-review/task-test-2026-12-15.md); a scripted path count, not a user study). Steps before → after, desktop / phone: find a good match 1 / 2 → 1 / 2; why it scored that 2 / 3 → 2 / 3; save it 3 / 3 → 2 / 2; hide a bad one 4 / 4 → 3 / 3; change minimum pay 4 / 4 → 3 / 3. Dead ends 3 → 1 on each size.

Lighthouse, same method as below (`scripts/lighthouse-mobile.mjs`, 13.8.0 phone defaults, pinned to the performance cores, `main` at a5a9b18 and this branch side by side, 7 rounds, median (range); CPU load before each round 15–29%; floor page 100 (100–100)):

| Page | Performance `main` → branch | TBT `main` → branch | LCP `main` → branch | CLS | Accessibility |
|---|---|---|---|---:|---:|
| Jobs | 99 (92–100) → 99 (93–100) | 123 → 108 ms | 0.76 → 0.77 s | 0 | 100 |
| Check a posting | 100 (94–100) → 100 (96–100) | 45 → 44 ms | 0.76 → 0.76 s | 0 | 100 |
| Tracker | 100 (93–100) → 100 (96–100) | 44 → 47 ms | 0.76 → 0.76 s | 0 | 100 |
| Profile | 99 (97–100) → 100 (93–100) | 95 → 41 ms | 0.76 → 0.76 s | 0 | 100 |

No page is lower; the differences are within the run-to-run spread. axe: 0 violations on all four pages (S-19).

### Lighthouse and fonts (friendly design round)

Same method as the round below (`scripts/lighthouse-mobile.mjs`, Lighthouse 13.8.0 phone defaults, pinned to the performance cores, `main` at 1abcbb5 and this branch served side by side, 7 rounds, median (range)). CPU load before each round 24–30%. The floor page scored 100 (100–100) in every round.

| Page | Performance `main` → branch | TBT `main` → branch | LCP `main` → branch | CLS | Accessibility |
|---|---|---|---|---:|---:|
| Jobs | 99 (99–100) → 100 (92–100) | 95 → 83 ms | 0.76 → 0.76 s | 0 | 100 |
| Check a posting | 99 (95–100) → 100 (95–100) | 118 → 65 ms | 0.76 → 0.76 s | 0 | 100 |
| Tracker | 99 (96–100) → 100 (92–100) | 121 → 62 ms | 0.76 → 0.76 s | 0 | 100 |
| Profile | 99 (90–99) → 100 (98–100) | 127 → 71 ms | 0.76 → 0.76 s | 0 | 100 |

axe (WCAG 2.1 A/AA) finds 0 violations on all four pages in both builds (S-19, S-33). Fonts: `main` preloads three files (Inter Tight and two DM Mono weights, 62 KB); the branch preloads one Nunito Sans file (31 KB) and its CSS shrank from 36 to 28 KB. Noto Sans JP is a separate stylesheet (95 KB, not in the HTML) requested only after 日本語 is chosen; the Jobs page in Japanese then fetches about 20 unicode-range slices (186 KB on a 375 px phone) with `display: swap`, so text shows at once in the system font. Layout shift measured in the browser (PerformanceObserver, 1.5 s after load): 0 on every page in English at 375 px and 1440 px; 0.000–0.007 in Japanese when Noto Sans JP swaps in (on `main`, 0.016–0.150 on a 375 px phone in Japanese).

### Lighthouse (usability round)

**Lighthouse 12.8.2**, local production build in demo mode on a Windows machine, this branch and `main` (ee51a31) served side by side and measured in turn, 3 runs each, median (range). The Vercel preview of the branch is behind Vercel login, so it could not be measured; the public demo (`main`) scored 97–98 Performance on a phone the same day, so local phone numbers run a few points under the hosted ones.

| Page | Preset | Performance, `main` | Performance, this branch | Accessibility | Best practices | SEO | CLS `main` → branch |
|---|---|---:|---:|---:|---:|---:|---|
| Jobs | desktop | 100 (100–100) | 100 (99–100) | 100 | 100 | 100 | 0 → 0.004 |
| Check a posting | desktop | 100 | 100 (99–100) | 100 | 100 | 100 | 0 → 0 |
| Tracker | desktop | 100 | 100 | 100 | 100 | 100 | 0 → 0 |
| Profile | desktop | 100 | 100 | 100 | 100 | 100 | 0 → 0 |
| Jobs | phone | 92 (92–93) | **86 (74–92)** | 100 | 100 | 100 | 0.033 → 0 |
| Check a posting | phone | 92 (91–92) | **90 (71–90)** | 100 | 100 | 100 | 0.014 → 0 |
| Tracker | phone | 96 (95–96) | **92 (89–96)** | 100 | 100 | 100 | 0.012 → 0 |
| Profile | phone | 96 (79–96) | 96 (95–96) | 100 | 100 | 100 | 0.014 → 0 |

Accessibility, Best practices and SEO are 100 on every page and preset. Desktop Performance is 99–100. **Phone Performance is under 95 on Jobs, Check a posting and Tracker in this local setup, for `main` too on Jobs and Check a posting.** The branch is a few points lower than `main` there: the simulated LCP grew by about 0.3–0.7 s because the page loads more JavaScript (Jobs: 216 → 230 KB gzip, +14 KB, mostly the guide, the explanations and about 190 new strings in two languages). The guide itself no longer delays LCP: in the trace, LCP is at first paint (it was 100–200 ms later when the guide opened after hydration, fixed by rendering step 1 in the HTML). Layout shift on a phone went from 0.012–0.033 to 0.

### Lighthouse (mobile performance round)

**Lighthouse 13.8.0**, phone preset (simulated throttling), local production builds in demo mode on a Windows machine. `main` (3a4912f) and this branch served side by side and measured in turn, 8 runs per page each, median (range). This machine scores low on every page (Chrome benchmark index about 750–860, where Lighthouse expects 1000+): the public demo, measured from the same machine the same day, scored 76 / 87 / 86 / 86 (Jobs / Check / Tracker / Profile), so these numbers show the change, not what the hosted site scores on a typical phone test.

| Page | Performance `main` | Performance branch | TBT `main` → branch | LCP `main` → branch | CLS | Accessibility |
|---|---:|---:|---|---|---:|---:|
| Jobs | 75 (73–79) | 74 (72–84) | 1379 → 1456 ms | 0.79 → 0.80 s | 0 | 100 |
| Check a posting | 75.5 (72–89) | 78.5 (76–93) | 1269 → 997 ms | 0.96 → 0.98 s | 0 | 100 |
| Tracker | 80.5 (77–87) | 85 (77–90) | 829 → 596 ms | 0.79 → 0.80 s | 0 | 100 |
| Profile | 81.5 (75–89) | 84 (80–90) | 790 → 646 ms | 0.98 → 1.06 s | 0 | 100 |

Main-thread work per page load, without throttling (Chrome performance counters, fresh browser context, no input, 6 s, median of 7 loads):

| Page | All tasks `main` → branch | Script `main` → branch |
|---|---|---|
| Jobs | 763 → 677 ms | 293 → 241 ms |
| Check a posting | 493 → 446 ms | 117 → 110 ms |
| Tracker | 458 → 399 ms | 110 → 93 ms |
| Profile | 537 → 469 ms | 119 → 91 ms |

JavaScript each page needs to start (the module scripts in its HTML, not the legacy `nomodule` polyfill), gzip:

| Page | `main` | Branch |
|---|---:|---:|
| Jobs | 185.5 KB (591.8 KB raw) | 181.4 KB (581.3 KB raw) |
| Check a posting | 177.0 KB (565.1 KB raw) | 172.4 KB (554.6 KB raw) |
| Tracker | 162.3 KB (526.2 KB raw) | 147.6 KB (485.7 KB raw) |
| Profile | 164.3 KB (531.9 KB raw) | 150.9 KB (495.0 KB raw) |

On `main` every page also fetched and ran the 42.7 KB (gzip) animation features chunk right after hydration (the motion provider sat in the root layout and `LazyMotion` asks for its features on mount, so the idle timer did not hold it back). Now Tracker and Profile do not load the motion code at all, and Jobs and Check a posting request the features chunk on the first pointer, touch or key input only. Japanese strings (4.8 KB gzip) load only when Japanese is chosen; the *Why this score* panel and its what-if re-scoring load when it is first opened.

What blocked the main thread (trace of Tracker on `main`, 4× CPU): hydration of the root layout, which also brought in the motion runtime and both dictionaries; the motion features chunk evaluated and re-rendered right after; a `/api/config` request from the shell and a re-render when it returned. Not fixed here: first layout is long on this machine because the `日本語` toggle label needs a system CJK fallback font (about 70–80 ms unthrottled, before first paint, so it shows in FCP rather than TBT); the remaining hydration cost is mostly React and the Next.js router.

### Lighthouse (Jobs startup round)

**How it was measured.** `scripts/lighthouse-mobile.mjs`: Lighthouse 13.8.0, phone defaults (simulated throttling, CPU slowdown multiplier left at 4, Chrome `--headless=new`, a fresh profile per run, so a first-time visitor with the guide open), local `next build` + `next start` in demo mode. Each round measures a static calibration page (the "floor") and every page of both builds in turn (`main` from a second checkout and this branch), 7 rounds, median (range). The machine's CPU load is sampled before each round (it was 6–14% here; nothing heavy was running). The whole run is pinned to the laptop's performance cores (`start /affinity FFF`).

**Why pinning.** Without it, the same build swung between 71 and 99 on Jobs, and even the static floor page dropped to 96 (TBT 231 ms): Chrome's benchmark index jumped between about 800–1000 and 2400–2900 depending on whether Windows put the renderer on an efficiency core. That, not the app, explains most of the 83–94 spread seen on the public demo. Pinned, the floor scores 100 (100–100) in every round and the index stays at 2500–2900.

| Page | `main` | Branch | TBT `main` → branch | LCP `main` → branch | CLS | Accessibility |
|---|---:|---:|---|---|---:|---:|
| Floor (static page) | 100 (100–100) | | 3 ms (0–53) | 0.67 s | 0 | 100 |
| Jobs | 99 (97–99) | **100 (99–100)** | 147 (105–202) → **55 (50–111) ms** | 0.76 → 0.76 s | 0 | 100 |
| Check a posting | 100 (100–100) | 99 (99–100) | 48 (43–82) → 102 (86–141) ms | 0.76 → 0.76 s | 0 | 100 |
| Tracker | 99 (99–99) | 99 (99–100) | 97 (93–116) → 94 (89–127) ms | 0.76 → 0.76 s | 0 | 100 |
| Profile | 99 (98–100) | 99 (98–100) | 95 (87–162) → 105 (45–153) ms | 0.76 → 0.76 s | 0 | 100 |

The public demo (`main`), measured the same way from the same machine the same day: 100 (100–100) on Jobs, 100 (99–100) on Check a posting, Tracker and Profile (TBT medians 61 / 81 / 84 / 88 ms). The branch's Vercel preview is behind Vercel login, so the hosted branch could not be measured before merge.

Check a posting scores one point lower in the median: Lighthouse's simulation places the same hydration task (145 ms simulated in both builds) before the estimated interactive time in the branch and after it in `main`. The work itself did not grow: in Chrome's own counters (below) Check a posting does slightly less.

**The same comparison on the efficiency cores** (`start /affinity FF000`, benchmark index 1000–2000, 7 rounds): floor 100 (100–100); Jobs 93 (89–100) vs `main` 94 (71–98); Check a posting 98 (85–100) vs 98 (92–100); Tracker 97 (91–99) vs 99 (95–99); Profile 98 (91–99) vs 96 (83–99). On slow cores the spread inside each page (up to 29 points) is larger than any difference between the builds, so these runs neither confirm nor contradict the gain above; they show how much of a single phone score is the machine. In these runs the hydration task of the React chunk was the same length in both builds (216 and 281–301 ms simulated); the branch moved the network wait before it, not the task itself.

**Main-thread work in Chrome** (`scripts/main-thread.mjs`: fresh context, 412 px, CPU slowed 4× by DevTools, no input, 6 s, median of 7 loads, two runs each):

| Page | All tasks `main` → branch | Script `main` → branch | API requests at startup `main` → branch |
|---|---|---|---|
| Jobs | 1217 / 1197 → 1095 / 1129 ms | 478 / 443 → 345 / 359 ms | `/api/jobs`, `/api/config`, `/api/analyze` → none |
| Check a posting | 847 / 840 → 814 / 811 ms | 213 / 209 → 192 / 199 ms | `/api/config` → none |
| Tracker | 784 / 805 → 803 / 823 ms | 160 / 163 → 163 / 168 ms | none |
| Profile | 820 / 790 → 831 / 851 ms | 162 / 171 → 168 / 172 ms | none |

**Page weight** (gzip): Jobs HTML 5.5 → 9.3 KB (the 12 cards are now in it; still one TCP window), startup JavaScript 181.8 → 178.3 KB; Check a posting JavaScript 172.7 → 161.0 KB; Tracker 147.9 → 147.3 KB; Profile 151.2 → 150.6 KB.

**What each change bought** (Jobs on a phone unless noted):

| Change | Effect |
|---|---|
| Default list rendered on the server in demo mode, with the card fields and sample-profile scores only (`ListItem`, 10 fields, no description or summaries) | No `/api/jobs` request and no skeleton-to-list render after load; the list is painted with the page. A first version that put the full postings in the page made the HTML 15 KB gzip (over one TCP window): FCP went from 0.78 to 0.99 s in a trace, so the payload was cut to the card fields (HTML 9.3 KB) |
| Full postings fetched only when a detail is shown or the profile is not the sample one | A phone first visit never downloads them; a desktop fetches them once, behind the cards |
| Detail as its own chunk, rendered only where visible (wide screen, or a phone after a tap) | On a phone: no detail render, no `/api/config`, no `/api/analyze` at startup (before, the hidden detail was rendered and analysed). Together with the two rows above, script time on Jobs fell by about 25% (443–478 → 345–359 ms) and Lighthouse TBT from 147 to 55 ms |
| Stored state, the restored list state and fetched lists rendered in transitions | Those re-renders are split into short slices instead of one task |
| Guide steps 2–3 and the Check a posting detail loaded on demand | Check a posting startup JavaScript −11.7 KB gzip; Jobs −3.5 KB overall |
| Shell rendered on the server; only its strings (`T`), nav and language switch hydrate | No measurable change on Tracker and Profile (within noise); kept because it removes a client tree from every page |
| Analysis mode asked from `/api/config` once, only when a detail is shown | One request and one re-render fewer on every Jobs and Check a posting load |

**Checked and left as is.** React Compiler: not turned on; the list and scoring are already memoised, and scoring 12 jobs takes well under a millisecond. `optimizePackageImports`: `motion` is not in Next's default list, but the app only imports `m`, `LazyMotion` and hooks, and the startup motion chunk is 8 KB gzip. Fonts: no Japanese web font is loaded; Japanese uses system fonts. The `日本語` label costs about 6 ms of first layout (route-modified HTML, 7 loads); naming Japanese system fonts for it did not change that, so it was not kept. First layout on this machine is about 36 ms even for the floor page. Scoring was not changed.

## 4. Defects found while testing (all fixed in this pull request)

| # | Found by | Defect | Fix |
|---|---|---|---|
| 1 | Unit (U-05) | Victoria was counted as "local" to Vancouver | Local now means Metro Vancouver cities only |
| 2 | Unit (U-04) | "2 years' experience" (with apostrophe) was not read | Pattern accepts `years'` / `years’` |
| 3 | Review of demo ranking (U-08) | A posting naming only 1–2 skills scored too high | Skill coverage uses a small prior so short lists are not over-rewarded |
| 4 | Unit (U-10), later review | BC salary shown from too few ads (n=11); the first fix silently switched to Canada | BC row always used for the occupation; under 30 ads it is labelled "reference only" and not scored; Canada only when BC has no row |
| 5 | Data check | Job Bank file read as empty (it is UTF-16) | Encoding detected from the byte-order mark |
| 6 | Data check | Same ad repeated per location skewed percentiles | Ads de-duplicated before percentiles |
| 7 | Review + S-10 | Claude analysis could start before the app knew it was in live mode | Analysis waits for the mode; live mode needs a click |
| 8 | System (S-07) | Job cards overflowed sideways on a phone; language toggle wrapped | Layout fixes; S-07 now guards it |
| 9 | Static, on a clean Windows checkout | Type check failed before the first build (`LayoutProps` is generated by Next.js) | `npm run typecheck` runs `next typegen` first, as CI does |
| 10 | Ranking evaluation (U-25) | A senior role with a perfect skill match, a citizens-only role and a US-only remote role all ranked in the top 5 (precision@5 0.60) | Blockers (−40 each) for hard mismatches |
| 11 | Ranking evaluation (U-25) | A .NET posting matching 1 of 4 skills scored exactly 65 (eval-19) | Few-skills blocker: 3+ skills asked, a quarter or fewer held |
| 12 | Owner labels on 20 real postings | Data Analyst 84 and Payroll & Accounting 66 ranked high; senior and manager roles the owner would apply to were blocked to 0–8 (AUC 0.48) | "Not a development role" blocker and an "open to senior roles" setting (AUC 0.93, tuned on the same 20, not independent; numbers recomputed after a label transcription fix on 2026-12-15) |
| 13 | Lighthouse, before/after motion | Animating the first list on load and loading the motion features early added main-thread work before LCP (one run at 83) | First render is still; the features load on the first input; motion runs for what the user does next |
| 14 | Usability review (docs/ux-review) | Nine first-use problems: no explanation of the score, numbers-only breakdown, phone detail below every card, filters lost on reload, no save/hide from the list, dead-end empty and error states, blank loading, no skip link, "92%" read for a 0–100 score | Guide, plain-language reasons and what would raise the score, phone list/detail with Back, URL + localStorage state, save/hide with undo, next-step buttons, skeletons, skip link and labels (S-20 – S-29) |
| 15 | Lighthouse, phone | The mode banner arrived from the API and pushed the page down (CLS 0.014 on Jobs and Tracker) | Banner rendered on the server (CLS 0) |
| 16 | E2E (S-27), one run in three | Back to the list sometimes did not return focus: the card was still hidden when focus was set | Focus is set in an effect after the list is shown again |
| 17 | Lighthouse, phone (public demo after the usability round) | Total Blocking Time 620–1060 ms on Tracker and Profile: every page hydrated the motion runtime and both dictionaries from the root layout, ran the animation features chunk right after load, and refetched `/api/config` | Motion only on the pages that animate, features on first input, Japanese strings on demand, banner and salary source from the server, *Why this score* panel on first open (see the mobile performance round above) |
| 18 | CI E2E (S-22), after the panel was split | The *Why this score* button could read `aria-expanded=false` right after the click while the panel chunk loaded, because the wait reached past the button | The panel waits in its own Suspense boundary; pointing at or focusing the button starts the download |
| 19 | Lighthouse, phone, this round | The same build scored 71–99 on Jobs and the static floor page 96 on this laptop: Windows moved Chrome between performance and efficiency cores, so the benchmark index jumped between about 800 and 2900 | Runs pinned to the performance cores, a floor page in every round and both builds measured in turn (`scripts/lighthouse-mobile.mjs`) |
| 21 | Owner labels on 20 real postings, read again by readers of the write-up | The "not a development role" blocker took only 40 points, so a Data Analyst (44) still ranked above an apply (43) | Role gate: such titles are capped at 20 (AUC 0.93 → 0.94 on the same 20; made after seeing them) |
| 20 | Trace, this round | The first server-rendered list put the full postings in the page (HTML 15 KB gzip, over one TCP window); FCP went from 0.78 to 0.99 s | The page carries only the card fields (HTML 9.3 KB); full postings load when a detail is shown |

## 5. Not tested, and residual risk

- **Quality of real Claude summaries**: not measured, because it needs paid API calls. The prompt and the response handling are tested with a fake client; real output should be spot-checked by hand when live mode is turned on.
- **Live Adzuna responses**: tested with fakes shaped like the documented API, plus one real call by hand (510 Vancouver IT jobs returned). Adzuna's free account allows 25 calls a month, so the app counts them and stops at the limit (I-10).
- **Live company boards**: the Greenhouse and Ashby replies used in the tests were checked against the real boards on 2026-12-14. A company can rename or close its board; that board is then listed as failed and the rest still load (I-11).
- **Browsers other than Chromium/Chrome**: not run.
