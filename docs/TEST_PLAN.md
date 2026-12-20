# Test plan

**Product:** Overseas Dev Jobs (job search tool that ranks Vancouver developer postings against my resume)
**Version under test:** `main` + this pull request · **Author:** mct122 · **Date:** 2026-12-15
Japanese version: [TEST_PLAN.ja.md](TEST_PLAN.ja.md) · Results: [TEST_REPORT.md](TEST_REPORT.md)

## 1. Purpose

Show that the app does what it claims, at three levels, before anyone relies on it for a real job search:

- the ranking and salary numbers are computed correctly and explainably,
- the app never calls a paid or external API unless it is configured to, and never leaks keys,
- the screens work for a reader on desktop and phone, in English and Japanese.

## 2. Scope

| In scope | Out of scope (and why) |
|---|---|
| Matching and scoring (`lib/match.ts`, `lib/skills.ts`) | Real Claude output quality: needs paid API calls, so only the request/response contract is tested with a fake client |
| Job sources: company boards (Greenhouse, Lever, Ashby), Adzuna client, demo data (`lib/sources/*`, `lib/jobs.ts`) | The live services themselves: tested against fakes shaped like their documented APIs, not the network |
| Cost control: 24-hour cache and the Adzuna monthly call limit (`lib/cache.ts`) | |
| Pasted postings (`lib/paste.ts`, Check a posting screen) | |
| Salary benchmarks and the Job Bank builder (`lib/salary.ts`, `scripts/salary-lib.mjs`) | Load and performance testing: single-user tool, no server state |
| Claude analysis contract, demo analysis, input validation (`lib/analyze.ts`, `lib/validate.ts`) | Cross-browser matrix beyond Chromium/Chrome |
| API routes `/api/jobs`, `/api/analyze`, `/api/config` | |
| Profile, tracker, i18n logic (`lib/profile.ts`, `lib/tracker.ts`, `lib/i18n-core.ts`) | |
| Screens: Jobs, Check a posting, Tracker, Profile; language toggle; mobile layout; accessibility basics | |

## 3. Test levels and perspectives

| Level | What it proves | Perspectives covered | Tool | Where |
|---|---|---|---|---|
| **Unit** | Each function gives the right answer, including edge and bad input | Backend logic, frontend logic (i18n, profile, tracker, paste), data | Vitest 5 | `tests/unit/{skills,match,salary,adzuna,boards,cache,jobs,analyze,paste,profile-tracker,i18n-validate}.test.ts` |
| **Integration** | Route handlers + libraries + upstream clients + file cache work together; HTTP status codes and error mapping | Backend API, external services (faked boards and Adzuna via a `fetch` stub, faked Anthropic SDK via module mock), cost control, security (no secrets in responses) | Vitest 5 | `tests/unit/api.test.ts`, `tests/unit/api-analyze-live.test.ts`, live part of `tests/unit/jobs.test.ts` |
| **System (E2E)** | The built app, served by `next start`, works for a user in a real browser | UI/screens, user flows, persistence, i18n, responsive layout, accessibility, error states, network isolation, data-source attribution | Playwright (playwright-core) + `node:test`, Chrome/Chromium | `tests/e2e/app.test.mjs` |
| **Static** | Code is type-safe and lint-clean | Code quality | TypeScript `tsc --noEmit`, ESLint 10 | CI |

## 4. Test cases

### 4.1 Unit

| ID | Area | Case | Expected |
|---|---|---|---|
| U-01 | Skills | Aliases map to canonical skills (e.g. "ReactJS" → React) | Canonical names returned |
| U-02 | Skills | Java vs JavaScript, React vs React Native, symbols (C#, C++, .NET) | No false matches |
| U-03 | Skills | Implied skills (Next.js → React, Bedrock → AWS, LLMs) | Expanded set |
| U-04 | Match | Years of experience parsed from "3+ years", "5-7 years", "2 years' experience", several numbers | Smallest required number, or none |
| U-05 | Match | Location: Metro Vancouver is local, Victoria is not, remote detected | Correct fit |
| U-06 | Match | Strong local match scores above weak remote one; score stays 0-100 | Ordering and bounds hold |
| U-07 | Match | Flags: work authorization, seniority, Japanese, no known skills | Flags set only when text supports them |
| U-08 | Match | Demo jobs rank in the order a reader would expect for the resume profile | Expected top and bottom |
| U-09 | Salary | Job title → NOC 2021 code (8 titles) | Correct NOC |
| U-10 | Salary | BC row for the same NOC used even from few ads; under 30 ads labelled "reference only" and not scored; Canada only when BC has no row | Correct row and label |
| U-11 | Salary | Builder converts hourly/weekly/monthly to annual, drops bad values, percentiles | Correct numbers |
| U-12 | Adzuna | URL building with paging clamps; normalisation strips markup and entities; dedupe; HTTP errors | As specified |
| U-13 | Jobs | Demo vs live mode switch; query defaults and limits; keyword matching; demo data marked fictional; sidebar source label (demo: no provider; live: the configured board services, Adzuna only with keys) | As specified |
| U-19 | Company boards | Greenhouse / Lever / Ashby replies normalised; escaped HTML turned into safe text; only software roles in Canada kept; one failing board does not stop the rest | As specified |
| U-20 | Cache | Entries saved and read back; broken or unwritable files never crash; 24-hour freshness; Adzuna calls counted per month | As specified |
| U-21 | Paste | Pasted text becomes a scorable job; stable id; non-http links dropped; input clipped | As specified |
| U-22 | Level and pay | Level read from the title; points off for roles above or below the profile level and for missing years; pay against the profile minimum or the market median; parts add up to the score | A co-op role scores >15 points below a role at my level |
| U-24 | Blockers | Title above level, 2+ years short, co-op/intern, outside Vancouver and not remote in Canada (incl. US-only remote), pay under minimum, citizens/PR only (not when a work permit is accepted), 3+ skills asked with a quarter or fewer held, non-development title (analyst, accounting, QA, product, security…): each takes 40 off; one blocker drops a perfect match below 65. With *open to senior roles* on, senior titles and extra years are a stretch, staff and above still block. Role gate: a non-development title is also capped at 20 (`breakdown.roleCap` records the cut) and never ranks above a developer posting scoring over 20 | Each blocker detected; score under 65; software titles never caught as other roles; non-development titles capped at 20 |
| U-25 | Ranking evaluation | 22 fictional postings labelled apply/skip by the rules in docs/ranking-eval.md; labels re-derived from recorded facts; precision@5, NDCG@10 and accuracy at 65 | Labels match rules; metrics at or above the CI floors (0.8 / 0.9 / 0.9) |
| U-26 | README sync | Weights, blocker penalty, threshold, reliable-sample size and blocker rows in README.md and README.ja.md equal the code | Same numbers |
| U-27 | Label agreement | Fictional labelled sample: schema checked, AUC (ties half), pairwise agreement, interest pairs, precision@k, accuracy at 65, misses and wrong pairs with breakdowns in the Markdown report; labelling-time scores mode | As specified; real labels only in docs/eval, not in tests |
| U-28 | Motion timings | Every transition ≤ 300 ms including the chip stagger; reduced motion gives zero duration and delay; fill and ring offset clamp | As specified |
| U-29 | List state | Search, filters, sort and view read from the URL first, then localStorage, then the default; bad values cleaned; only non-default values written to the URL; round trip; sort by match / pay / newest; equal scores ordered by more matched skills, then the newer posting, then the job id, whatever order the jobs arrive in, with no score changed (pay and date ties fall back to the same order); the list knows when it has equal scores (for the note); filters narrow the main list only, saved and hidden lists stay whole; the phone's Filters button counts the settings behind it that differ from the default (remote only, minimum match, sort; not the search or the view) | As specified |
| U-30 | Saved and hidden | Hide, unhide, bad storage ignored; Save puts a job in the tracker as Saved, saving again removes it, a job already applied to is never removed by Save | As specified |
| U-31 | First-visit guide | Shown until done, bad storage shows it again; three steps; sample profile told apart from an edited one; the bands in both languages state the code's apply line (65) and stretch floor (40) | As specified |
| U-32 | Why this score | Verdict from the apply line; plain-language reasons for skills, location, level, years, pay and Japanese; what would raise the score, largest gain first, each gain re-scored with the same scorer; settings suggested only for blockers the visitor controls; blockers about the posting listed apart | As specified; weights and threshold unchanged |
| U-33 | Analysis mode in the browser | Asked from `/api/config` once per page load and only when a detail is shown; an unreachable server counts as live (nothing sent to Claude without a click) | As specified |
| U-34 | Reading a pasted resume (`lib/resume.ts`) | Skills found with the scorer's skill dictionary; years from a stated number (largest; English and 「経験N年」), else from dated roles with overlaps counted once; a city from a short list; nothing found in unrelated text; only the first 20,000 characters read | As specified. Japanese: years and cities; skills only by their Latin names |
| U-36 | Card reasons (`cardReasons` in `lib/list-state.ts`) | Without a blocker: up to two matched skills, then Vancouver area or Remote OK; with blockers: the first blocker first, then the matched skills or a second blocker; never "Remote OK" when remote is a location blocker; one or two reasons on every demo card; the server list carries them | As specified |
| U-37 | Blind labels (`lib/blind-label.ts`) | Set, change, clear; only the scorer's and export's fields kept, long text clipped; bad storage ignored; fixed order by id hash, not by score; reveal: accuracy at 65, all-skip baseline, AUC (ties half, null with one class), disagreements furthest from the line first; JSON export parses as label-agreement input and gives the same AUC and accuracy; CSV quoting | As specified |
| U-38 | 3D job city layout (`lib/city.ts`) | Area from the location (remote first, North Vancouver before Vancouver, unknown = elsewhere); every demo job placed on the map, no two on one spot; height and colour from the score (clamped); one company's jobs on one lot, the best company in the middle; remote jobs evenly round the ring; at most 80 towers with the rest counted; same layout in any input order; lot rings of 6, 12, 18; tour order and timing; towers rise in turn; heights spread over the shown score range; towers at least 2 units apart; a touch picks the nearest tower top within reach; the same projection as the baked OpenStreetMap file; every area on land at its real place and elsewhere at sea; water and land checks; point in polygon; data size; labels nudged apart so none overlap (job tags stay put) | As specified |
| U-35 | Scored for you or for the sample | The visitor's profile scores jobs unless they chose the sample or have none; the stored choice defaults to the visitor | As specified |
| U-23 | Ranking check | Yes/no labels set, switched and cleared; bad storage ignored; share of yes/no pairs in the right order (ties half) | Obvious yes jobs above obvious no jobs for the resume profile |
| U-14 | Analysis | Demo analysis uses pre-written summary in chosen language; falls back to extractive summary | No API call in demo mode |
| U-15 | Analysis | Claude request carries job and profile inside data tags; long descriptions clipped; odd output sanitised | Contract holds |
| U-16 | Profile/Tracker | Bad stored data falls back safely; status history; notes; pipeline counts; a typed minimum salary (empty or not positive is none, rounded, capped at 500,000) | As specified |
| U-17 | i18n | English and Japanese have the same keys and placeholders; money/date formats | No missing text |
| U-18 | Validation | Request bodies validated and clipped; defaults for language and profile | Bad input rejected |

### 4.2 Integration

| ID | Case | Expected |
|---|---|---|
| I-01 | `GET /api/jobs` in demo mode | 200, `mode: demo`, jobs returned |
| I-02 | `GET /api/config` with a key set | Reports modes only; key never appears in body |
| I-03 | `POST /api/analyze` in demo mode, then with broken JSON and empty body | 200, then 400 `badBody` twice |
| I-04 | `GET /api/jobs` in live mode with Adzuna faked | Query passed through, reply normalised to `adzuna-*` jobs |
| I-05 | `GET /api/jobs` when Adzuna answers 503 | 502 |
| I-06 | `POST /api/analyze` in live mode with the Anthropic SDK faked | 200, structured analysis, model name, data tags in prompt |
| I-07 | Same, SDK throws / refuses / returns nothing parseable | 502 `apiError` / 422 `refusal` / 502 `unparseable` |
| I-08 | Live search with no key | Company boards only, Adzuna never called |
| I-09 | Same search again within 24 hours; after 24 hours; with Refresh | Served from cache with no network call; fetched again; fetched again |
| I-10 | Adzuna with a limit of 2 calls, three searches, then a new month | Third search makes no Adzuna call, keeps the last Adzuna jobs; allowance resets next month |
| I-11 | Every source down, then one board down, then all down again | 502 when nothing is cached; partial list with the failed company named; last good list served from cache |

### 4.3 System (E2E, production build in demo mode)

| ID | Case | Expected |
|---|---|---|
| S-01 | Open Jobs | Jobs ranked by match (descending), summary shown |
| S-02 | Select a job | Detail opens; job id kept in URL hash |
| S-03 | Switch to 日本語, reload | Japanese UI persists |
| S-04 | Save a job | It appears in Tracker with the right count |
| S-05 | Remove skills in Profile | Scores on Jobs change |
| S-06 | Demo mode network | No request to Anthropic or Adzuna |
| S-07 | 390 px phone width on all 4 pages | No horizontal scroll |
| S-08 | Accessibility basics | Every control has a name; `main`, `nav[aria-label=Main]`, `form[role=search]`; search works with keyboard only |
| S-09 | Job API fails (mocked 502, on a search: the demo list itself is in the HTML) | Error message shown, no crash |
| S-10 | Live analysis mode (config mocked) | Claude analysis is not requested until the user clicks |
| S-11 | Filters: remote only, minimum match (select) | List narrows correctly |
| S-12 | Data-source labels in demo mode, English and Japanese, all 4 pages | Sidebar says "Sample jobs (fictional)" / 「サンプル求人（架空）」; no Adzuna attribution and no "Adzuna" text anywhere; the open posting says "Sample job (fictional)" |
| S-13 | Paste a posting on Check a posting, then save it | Score and skills shown, no request leaves the app, job appears in Tracker |
| S-14 | Live list (API mocked, on a search): cached result, Adzuna allowance used up, one board failed; press Refresh | Status line says so; Refresh asks for fresh data once |
| S-16 | Open the co-op job, then the DevOps job | Co-op lists two blockers (−40 each) and a "Reference only" salary label; DevOps has a reliable range and no blockers |
| S-17 | Motion on: open a job, change a filter | Ring, bars and chips reach their values within 350 ms; chips are mid-fade two frames after the click; cards slide (transform) after a filter change |
| S-18 | Motion with `reducedMotion: 'reduce'` | Final values on the first frames; no card transform after a filter change |
| S-19 | Layout shift and axe on all 4 pages | CLS under 0.01 on Jobs; axe (WCAG 2.1 A/AA) finds no violation of any impact |
| S-20 | First visit: guide, set years and skills, finish; reload; reopen; Esc | Guide explains 0–100 and the three bands; axe finds nothing with it open; list re-ranks for the new profile ("your profile"); not shown after reload; reopens from "How the score works"; Esc closes |
| S-21 | First visit: skip the guide | Sample profile kept; guide stays closed after reload |
| S-22 | Open "Why this score?", add a suggested skill, switch to a blocked job | Verdict and plain reasons; "What would raise it" lists a skill with its gain; adding it raises the score; panel stays open; blockers about the posting named; axe finds nothing |
| S-23 | Remote only + sort by pay, reload, open again without the query, clear filters | State in the URL; same list after reload and on a new visit (localStorage); clear filters restores 12 jobs |
| S-24 | Save, hide, undo, reload, hidden list, unhide, saved list, Tracker | Toasts with Undo; hidden stays hidden after reload; hidden and saved lists show the right jobs; Tracker counts the saved job |
| S-25 | Strict filters; a search with no results; job API fails then recovers | Each state names the cause and offers a next step (Clear filters, Reset search, Try again) that works |
| S-26 | Slow job API (800 ms, on a search) | Card-sized skeletons (height within 2 px of a card); CLS under 0.01 |
| S-27 | 375 px phone: guide, open a job, back, shared link to a job | Guide inside the screen; detail replaces the list with focus on its title and no axe violation; Back returns focus to the card; no sideways scroll; a #job link opens its detail |
| S-28 | Keyboard and screen reader | Skip link first and moves focus to main; card actions named "Save …" / "Hide …"; score read as "Match score 92 out of 100"; focus moves to the next card after hiding |
| S-29 | Japanese | Guide, filters and verdicts in Japanese; no English words left outside job content |
| S-30 | Page weight | On a phone, Tracker and Profile load no animation code and no Japanese strings; choosing 日本語 loads the Japanese strings and switches the page |
| S-31 | Startup work | The Jobs HTML holds all 12 demo cards and no skeleton; on a phone no `/api/jobs`, `/api/config` or `/api/analyze` request and no detail until a job is opened, then the analysis runs |
| S-32 | Returning visitor with their own filters | The prerendered list is hidden until re-ranked (never shown in the default order), then visible with the stored filters; CLS under 0.01 |
| S-33 | Design rules on every page | No text in capitals by CSS and no monospace font in the UI; Nunito Sans on body text; job cards 24 px round; search and view buttons fully round; "Yes, I would" outlined; English loads one font file and Noto Sans JP files arrive only after 日本語 is chosen; blockers visible next to the score parts in the warning colour, not behind *Why this score?*; the mode banner shows one short "Demo" badge |
| S-34 | First-time task test (`tests/e2e/task-test.mjs`): find a good match, see why it scored that, save it, hide a bad one, change the minimum pay; each from a fresh browser with the guide open, at 1440 px and 375 px | Every task reaches its goal within its ceiling of steps and dead ends (icon-only control, needed scroll): 1 / 2 / 2 / 3 / 3 steps on desktop, 2 / 3 / 2 / 3 / 3 on a phone, one dead end at most (the scroll to the lowest job). A scripted path count, not a user study. Also keeps the line above the list from pushing the first card's *Save* below a phone screen |
| S-35 | Own resume: open it from Jobs, paste a fictional resume, read it, remove and add a skill chip, set the minimum pay, save, see Jobs, open a job, switch to the sample, reload, switch back, then delete the data | Privacy line shown; chips, years and city found; axe finds nothing; the saved profile has the edited skills and pay but not the text; Jobs shows "Scored for you" with the DevOps job first; the sample switch restores the default order and is kept after reload; **no request URL or body contains the text or any line of it** (the analysis request included); after deleting, the profile is gone and the sample order is back |
| S-36 | Own resume from the first-visit guide | "Have a resume? Paste it instead" closes the guide and opens Profile at the resume box |
| S-37 | Line above the job list, at 1440 px and 375 px: a first-time visitor, then change the minimum pay there, then open Edit profile | First visit: *Use your resume* is the one filled, fully round button in the header (to Profile at the resume box) and there is no switch; *Edit profile*, *How the score works* and *Min. pay* sit in a labelled group ("List settings") on their own line, in smaller text, with the pay field visible; no sideways scroll; axe finds nothing. With a profile of their own the *Scored for you / Sample profile* switch replaces the button (same height on desktop), the pay is kept, and *Edit profile* opens Profile with the resume box |
| S-38 | Line above the job list in Japanese | 「職務経歴書を使う」; the group is named 「一覧の設定」; 「プロフィールを編集」「スコアの見方」「年収の下限」 in that order |
| S-39 | Phone first screen at 390 × 844 and 375 × 812, English and Japanese, a first visit (guide open) and a returning visitor (guide closed) | The whole first job card (top and bottom) is inside the first screen; search and *Min. pay* are visible; the filters are folded |
| S-40 | Phone filters at 390 px: open the *Filters* button, set *Remote only* and sort by pay, come back, switch to 日本語; then 768 px and 1400 px | The button has `aria-expanded` (false, then true) and `aria-controls` naming the panel; axe finds nothing with the panel closed or open; CLS under 0.01 when it opens; it reads "Filters · 2" (screen readers: "(2 changed)"), the URL has `remote=1&sort=pay` and a new visit starts folded with the count and the same list; in Japanese 「絞り込み · 2」. From 768 px up there is no button and the filters are always shown |
| S-41 | Live list (API mocked, on a search) with an Adzuna posting and an Ashby posting | The Adzuna posting shows "Jobs by Adzuna" linking to adzuna.ca; the Ashby posting names Ashby and has no Adzuna link |
| S-42 | Jobs list in demo mode: equal scores (92 and 92, 78 and 78), then a new search, then only jobs at 80+ with one of the 92s hidden, then sort by pay; the same list in Japanese | The job with more matched skills comes first at 92; at 78 (same number of matched skills) the newer posting comes first; the same order after the search; under the list "Same score: ordered by matched skills, then newest." while the match-sorted list has equal scores, gone when it has none or when sorted by pay; in Japanese 「同じスコアは、一致したスキルが多い順、次に新しい順に並べています。」 |
| S-43 | Check a posting: a Data Analyst posting with skills the profile has, in English and Japanese | Score 20 with the "not a development role" blocker, and under it "Score capped at 20, so it stays below developer roles" / 「スコアの上限は20点（開発職より上に並ばない）」 |
| S-44 | Jobs list in demo mode at 1400 px and 375 px, English and Japanese; then a profile with only Go | Every card has a one-line reason row next to the score: the top job "TypeScript, Python match · Vancouver area" / 「TypeScript・Pythonが一致 · バンクーバー圏」, the co-op job starts with "Co-op or internship" / 「Co-op・インターン」 in the warning colour; after re-ranking for the Go profile the Go job says "Go match". Layout shift, skeleton and phone first-screen checks (S-19, S-26, S-39) still pass |
| S-45 | Profile → *Label postings without seeing any score*; label three postings, reload, export JSON and CSV, reveal; Japanese; 375 px; then *Delete my data* | `/label` shows title, company and description only (no score ring, reasons, blockers, verdict or pay); each label moves to the next posting; 3 of 12 kept after reload; the JSON has the three labels in order with descriptions, the CSV four lines; reveal shows agreement at 65, the all-skip baseline (67%) and an AUC; axe 0 in English and Japanese; no horizontal scroll at 375 px; *Delete my data* removes the blind labels |
| S-46 | Phone (412 px), sample profile: search "react", then open a job | The list is narrowed; opening the job sends no `/api/jobs` request, so the default search does not replace the results |
| S-47 | Jobs list, first view, demo mode, no input | The intro class is in the server HTML; cards rise in turn (each card's delay ≥ the one before, capped), score rings fill and numbers count up from 0, every part ending within 300 ms, with the motion code still not loaded; afterwards the intro class is gone and each card shows its score as digits matching its accessible name |
| S-48 | Same, with reduced motion | No intro animation runs; the digits are shown at once |
| S-49 | 3D job city at 1440 px and 390 px | One tower and one list button per job of the default search (12), the list ranked by score, the best match shown; the canvas fills its stage and is hidden from screen readers; no horizontal scroll, axe 0, no console error (a fallback is accepted where the browser has no WebGL) |
| S-50 | Pick the third job in the city's list, then Open in the list | The job is pressed and shown; the Jobs page opens with that job's detail |
| S-51 | Saved list filter Remote only, open the city | Only the remote jobs are towers |
| S-52 | Motion switch off, reload; then reduced motion | The city stands still and stays so after a reload; with reduced motion it is still and the switch is disabled |
| S-53 | Jobs → View as a 3D city → Japanese → Back to the list | Links work both ways; labels are translated |
| S-54 | 3D city: drag the scene, zoom in, reset, double-click, wheel | A drag turns the camera and picks nothing; zoom and reset work; the wheel zooms without scrolling the page; touch-action is pan-y; the map credit and the buttons have names |
| S-58 | Counts and the chosen view after the first input | The job count and the view counts roll with the plain sentence hidden for screen readers (one accessible name); one filled pill moves to the chosen view; with reduced motion nothing rolls or slides |
| S-15 | Read the score breakdown, label a yes and a no job, open Profile, set a high minimum salary | Parts add up to the score; ranking check shows 100% for 1 yes, 1 no; pay part drops to 0 |

## 5. Environment

- Node.js 24 (CI) / 22 (local), Next.js 16.5, React 19.3
- `DEMO_MODE=true` for E2E: fictional jobs, no keys. Unit and integration tests run with no keys and fake every upstream.
- Browser: Google Chrome on GitHub Actions `ubuntu-latest`; Chromium locally (`CHROME_PATH`).

## 6. Entry and exit criteria

- **Entry:** code builds; dependencies installed with `npm ci`.
- **Exit:** all unit, integration and E2E tests pass; lint and type check clean; line coverage ≥ 90% and branch coverage ≥ 80% on `lib/` and `app/api/` (enforced by Vitest thresholds in CI).

## 7. Commands

```bash
npm run lint && npm run typecheck
npm run test:coverage                  # unit + integration
npm run build && npm run test:e2e      # system (set DEMO_MODE=true for the build)
```

## 8. Risks and how the plan answers them

| Risk | Covered by |
|---|---|
| A paid API is called without the user knowing | U-14, I-02, I-08 – I-10, S-06, S-10, S-14 |
| Job posting text tries to steer Claude (prompt injection) | U-15 (data tags, system prompt, output sanitised and clipped) |
| Scores look precise but are wrong | U-04 – U-08, U-22 – U-27, S-15, S-16 |
| Salary numbers misread the open data | U-09 – U-11 |
| Breaking the Adzuna terms (attribution), or crediting Adzuna for fictional jobs | U-13, S-12, S-41 |
| Phone users cannot read the list | S-07, S-27, S-39 |
| A first-time visitor cannot tell what the score means or whose profile it uses | U-31, U-32, S-20 – S-22 |
| Filters, saved and hidden jobs are lost on reload | U-29, U-30, S-23, S-24 |
| Pasted resume text leaks out of the browser | U-34, S-35 |
| A basic task quietly gets slower (a control moves below the fold or loses its label) | S-34 |
