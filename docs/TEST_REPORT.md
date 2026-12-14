# Test report

**Run date:** 2026-12-15 · **Build:** this pull request · **Plan:** [TEST_PLAN.md](TEST_PLAN.md) · Japanese: [TEST_REPORT.ja.md](TEST_REPORT.ja.md)
CI repeats every run below on each push (see the CI badge in the README).

## 1. Summary

| Level | Tests | Passed | Failed | Notes |
|---|---:|---:|---:|---|
| Static (ESLint, `tsc --noEmit`) | 2 checks | 2 | 0 | No warnings |
| Unit | 183 | 183 | 0 | 17 files |
| Integration (API routes, job sources + cache with faked network) | 13 | 13 | 0 | 3 files |
| System / E2E (production build, Chromium) | 30 | 30 | 0 | axe: 0 violations of any impact |
| **Total** | **226** | **226** | **0** | |

Exit criteria from the plan: **met**.

Run on Windows with Google Chrome (Node 24); CI repeats the run on Linux.

## 2. Coverage (unit + integration, `lib/` and `app/api/`)

| Metric | Result | Threshold |
|---|---:|---:|
| Lines | **99.53%** (644/647) | 90% |
| Branches | **94.03%** (757/805) | 80% |
| Functions | 98.97% (193/195) | - |
| Statements | 98.56% (825/837) | - |

Uncovered lines are defensive fallbacks (for example, re-throwing an unexpected error in `app/api/analyze/route.ts:17`, a missing-value guard in `lib/salary.ts`). UI components are covered by the E2E level instead of line coverage.

## 3. Results by case

| Plan ID | Result | Evidence |
|---|---|---|
| U-01 – U-03 Skills | Pass (9 tests) | `tests/unit/skills.test.ts` |
| U-04 – U-08, U-22, U-24 Match, level, pay and blockers | Pass (46 tests) | `tests/unit/match.test.ts` |
| U-09 – U-11 Salary | Pass (17 tests) | `tests/unit/salary.test.ts` |
| U-12 Adzuna | Pass (6 tests) | `tests/unit/adzuna.test.ts` |
| U-13 Jobs | Pass (6 tests) | `tests/unit/jobs.test.ts` |
| U-19 Company boards | Pass (14 tests) | `tests/unit/boards.test.ts` |
| U-20 Cache | Pass (6 tests) | `tests/unit/cache.test.ts` |
| U-21 Paste | Pass (3 tests) | `tests/unit/paste.test.ts` |
| U-23 Ranking check | Pass (7 tests) | `tests/unit/preferences.test.ts` |
| U-25 Ranking evaluation | Pass (5 tests): precision@5 1.00, NDCG@10 1.00, accuracy 1.00 (22/22) | `tests/unit/ranking-eval.test.ts` |
| U-26 README sync | Pass (6 tests) | `tests/unit/readme-sync.test.ts` |
| U-27 Label agreement | Pass (8 tests, fictional example only) | `tests/unit/label-agreement.test.ts` |
| U-28 Motion timings | Pass (6 tests) | `tests/unit/motion.test.ts` |
| U-29 – U-32 List state, saved and hidden, first-visit guide, why this score | Pass (20 tests) | `tests/unit/usability.test.ts` |
| U-14 – U-15 Analysis | Pass (10 tests) | `tests/unit/analyze.test.ts` |
| U-16 Profile/Tracker | Pass (7 tests) | `tests/unit/profile-tracker.test.ts` |
| U-17 – U-18 i18n/Validation | Pass (7 tests) | `tests/unit/i18n-validate.test.ts` |
| I-01 – I-05 | Pass (5 tests) | `tests/unit/api.test.ts` |
| I-06 – I-07 | Pass (4 tests) | `tests/unit/api-analyze-live.test.ts` |
| I-08 – I-11 | Pass (4 tests) | `tests/unit/jobs.test.ts` (live, fake network, temporary cache folder) |
| S-01 – S-30 | Pass (30 tests; run three times in a row, no flaky result) | `tests/e2e/app.test.mjs` |

Screens checked by eye after the E2E run (demo mode):

| Desktop, English | Desktop, Japanese | Phone (390 px) | Check a posting |
|---|---|---|---|
| ![Jobs EN](screenshot-jobs-en.png) | ![Jobs JA](screenshot-jobs-ja.png) | ![Phone](evidence/mobile-jobs.png) | ![Check](screenshot-check.png) |

### Performance and bundle (motion change)

Lighthouse 13.8.0, `--preset=desktop`, Jobs page of a local production build in demo mode. The build before this change (1ab4cd0) and this build were served side by side and measured in turn, 6 runs each, on the same Windows machine (other programs were running, so single runs vary).

| Build | Performance (median, range) | LCP median | TBT median | CLS | Accessibility |
|---|---:|---:|---:|---:|---:|
| Before (1ab4cd0) | 99 (89–100) | 0.71 s | 69 ms | 0 | 100 |
| After | 97.5 (94–99) | 0.87 s | 115 ms | 0 | 100 |

JS loaded by the Jobs page (from the files in the prerendered HTML): 193.6 → 210.9 KB gzip (+17.3 KB; 615.6 → 659.3 KB raw). The animation and layout features are a separate 32.9 KB (gzip) chunk loaded on the first pointer, touch or key input, or after a few idle seconds.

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

## 5. Not tested, and residual risk

- **Quality of real Claude summaries**: not measured, because it needs paid API calls. The prompt and the response handling are tested with a fake client; real output should be spot-checked by hand when live mode is turned on.
- **Live Adzuna responses**: tested with fakes shaped like the documented API, plus one real call by hand (510 Vancouver IT jobs returned). Adzuna's free account allows 25 calls a month, so the app counts them and stops at the limit (I-10).
- **Live company boards**: the Greenhouse and Ashby replies used in the tests were checked against the real boards on 2026-12-14. A company can rename or close its board; that board is then listed as failed and the rest still load (I-11).
- **Browsers other than Chromium/Chrome**: not run.
