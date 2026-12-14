# Test report

**Run date:** 2026-12-15 · **Build:** this pull request · **Plan:** [TEST_PLAN.md](TEST_PLAN.md) · Japanese: [TEST_REPORT.ja.md](TEST_REPORT.ja.md)
CI repeats every run below on each push (see the CI badge in the README).

## 1. Summary

| Level | Tests | Passed | Failed | Notes |
|---|---:|---:|---:|---|
| Static (ESLint, `tsc --noEmit`) | 2 checks | 2 | 0 | No warnings |
| Unit | 183 | 183 | 0 | 17 files |
| Integration (API routes, job sources + cache with faked network) | 13 | 13 | 0 | 3 files |
| System / E2E (production build, Chromium) | 29 | 29 | 0 | axe: 0 violations of any impact |
| **Total** | **225** | **225** | **0** | |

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
| S-01 – S-29 | Pass (29 tests; run three times in a row, no flaky result) | `tests/e2e/app.test.mjs` |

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
| 12 | Owner labels on 20 real postings | Data Analyst 84 and Payroll & Accounting 66 ranked high; senior and manager roles the owner would apply to were blocked to 0–8 (AUC 0.47) | "Not a development role" blocker and an "open to senior roles" setting (AUC 0.88, tuned on the same 20, not independent) |
| 13 | Lighthouse, before/after motion | Animating the first list on load and loading the motion features early added main-thread work before LCP (one run at 83) | First render is still; the features load on the first input; motion runs for what the user does next |
| 14 | Usability review (docs/ux-review) | Nine first-use problems: no explanation of the score, numbers-only breakdown, phone detail below every card, filters lost on reload, no save/hide from the list, dead-end empty and error states, blank loading, no skip link, "92%" read for a 0–100 score | Guide, plain-language reasons and what would raise the score, phone list/detail with Back, URL + localStorage state, save/hide with undo, next-step buttons, skeletons, skip link and labels (S-20 – S-29) |
| 15 | Lighthouse, phone | The mode banner arrived from the API and pushed the page down (CLS 0.014 on Jobs and Tracker) | Banner rendered on the server (CLS 0) |
| 16 | E2E (S-27), one run in three | Back to the list sometimes did not return focus: the card was still hidden when focus was set | Focus is set in an effect after the list is shown again |

## 5. Not tested, and residual risk

- **Quality of real Claude summaries**: not measured, because it needs paid API calls. The prompt and the response handling are tested with a fake client; real output should be spot-checked by hand when live mode is turned on.
- **Live Adzuna responses**: tested with fakes shaped like the documented API, plus one real call by hand (510 Vancouver IT jobs returned). Adzuna's free account allows 25 calls a month, so the app counts them and stops at the limit (I-10).
- **Live company boards**: the Greenhouse and Ashby replies used in the tests were checked against the real boards on 2026-12-14. A company can rename or close its board; that board is then listed as failed and the rest still load (I-11).
- **Browsers other than Chromium/Chrome**: not run.
