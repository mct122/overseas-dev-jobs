# Overseas Dev Jobs

[![CI](https://github.com/mct122/overseas-dev-jobs/actions/workflows/ci.yml/badge.svg)](https://github.com/mct122/overseas-dev-jobs/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**English** · [日本語](README.ja.md) · **Live demo: [overseas-dev-jobs.vercel.app](https://overseas-dev-jobs.vercel.app)** (fictional sample jobs, no keys)

A job search tool I am building for my own move to Vancouver. It pulls developer postings in Canada for free from the public job boards of Vancouver tech companies (Adzuna is optional), ranks them against my resume with an explainable match score, shows the salary against BC government data, and tracks my applications. Claude summarises each posting in English or Japanese when an API key is set.

![Demo: choosing a job fills its score ring, breakdown bars and skill chips; the co-op posting shows two blockers; the list slides when a filter changes](docs/demo-en.webp)

## Why

Reading 30 postings a day in a second language is slow, and most of them are a poor fit (senior-only, US-only, a stack I don't use). I wanted one screen that answers three questions per posting: *does it fit me, what is missing, and is the pay normal for BC?*

## What it does

- **Ranked list.** Each posting gets a 0–100 match score: four fit parts and a Japanese bonus, minus 40 points for each blocker (title above my level, too many years asked, internship or co-op, outside Vancouver and not remote in Canada, pay under my minimum, citizens or PR only, not a development role). A posting outside software development is also capped at 20, so it can never rank above a developer posting that scores more. Each card shows its top one or two reasons next to the score, for example *TypeScript, Python match · Vancouver area*, *TypeScript, React match · Remote OK*, or a blocker first in orange (*Co-op or internship · SQL, React match*). The detail view shows every part and every blocker (see [How the score works](#how-the-score-works)).
- **Matched and missing skills** from a dictionary of ~50 skills with aliases and implied skills (Next.js → React, AWS Bedrock → AWS, LLMs).
- **Salary check.** The posting's range against the 25th–75th percentile of BC Job Bank ads for the same NOC 2021 occupation (Government of Canada open data). A range from fewer than 30 ads is labelled *Reference only* and is not used in the score; when BC has no ads for that occupation, the Canada-wide range is shown and labelled as such. Job Bank postings carry no seniority field, so the range cannot be split by level.
- **Summary and fit analysis.** With `ANTHROPIC_API_KEY`, Claude returns a structured summary, must-haves, fit, gaps and questions to ask. The posting is passed as data, never as instructions. Without a key, a rule-based analysis is shown and nothing is sent anywhere.
- **Check a posting.** Paste a posting from LinkedIn, Indeed or anywhere else and get the same score, skills and salary check. Nothing is sent anywhere. Pay written in the text is read as CAD per year ("$40/hour", "120k-140k", "C$85,000"); pay given only in USD is not converted and counts as not posted. An hourly rate uses the hours a week the posting states (else 40); a part-time hourly rate with no hours counts as not posted. Company job-board postings are read the same way.
- **Application tracker** (saved → applied → interview → offer / rejected) with notes, stored in the browser.
- **Would I apply?** Mark jobs *Yes, I would* or *Not for me*. The Profile page then shows how often the score puts a yes above a no, and names the pairs it gets wrong, so the ranking is checked against my own judgement rather than assumed. For labels the score cannot steer, use [blind labelling](#blind-labelling).
- **Use it with your own resume.** On Profile (or from the first-visit guide), paste your resume as plain text: skills are found with the same skill dictionary the scorer uses, years of experience from a stated number ("6+ years of experience", 「経験5年」) or else from the dates of your roles, and a city from a short list. What was found shows as chips and fields you can edit (remove or add a skill, years, where you live, minimum pay) before you save. Jobs then shows a **Scored for you / Sample profile** switch. English and Japanese text are read; skills are found by their Latin names (Java, AWS…) in either language, Japanese spellings such as 「ジャバ」 are not. *Delete my data from this browser* removes the profile, saved jobs, notes, hidden jobs and labels.
  **Privacy:** the resume text is read in your browser and is not saved or sent anywhere (an end-to-end test checks that no request contains it); only the profile you save is kept, in localStorage. Like before, that profile (skills, years, location, not the text) goes to this app's own `/api/analyze` with a posting, and on to Claude only in live mode when you press the analysis button.

  ![Use your own resume: skills found as editable chips, years, where you live and minimum pay](docs/screenshot-resume.png)
- **Profile** editor: skills, years, remote preference, citizen/PR status, whether senior roles are worth a try, and the lowest salary worth applying for. Skills and years in the default profile come from my resume; "open to senior roles" is on because my own labels on real postings say so; the default minimum of 80,000 CAD is the Canada-wide lower quartile for software developers in the Job Bank data.
- **Motion that explains the score.** When you open a job, its score ring and breakdown bars fill to their values and the matched and missing skills fade in one after another; cards slide to their new place when a filter or the ranking changes. Every transition is 300 ms or less and uses only transform and opacity (no layout shift). The first view renders still, and with *reduce motion* set in the OS everything shows its final state at once. Built with [Motion](https://motion.dev) (MIT).
- **3D job city.** [/city](https://overseas-dev-jobs.vercel.app/city) shows the same jobs, scored for your profile and filtered like the list, as towers on a real map of Metro Vancouver from OpenStreetMap (Three.js): office jobs stand at their area's real place, grouped by company, remote jobs float on a ring, and height and colour follow the match score. Drag to turn the camera, scroll or pinch to zoom, and pick a tower or a job in the list beside it to see it and open it in the list. On phones it draws lighter; the Motion switch or *reduce motion* stands it still, and without WebGL the list beside it is all you need.
- **World job city.** [/city/world](https://overseas-dev-jobs.vercel.app/city/world) puts software developer pay in 13 tech hubs on a 3D world map: one pillar per city, taller and brighter for higher typical pay, converted to Canadian dollars so cities compare. Pick a pillar or a city in the list to see the official figure in its own currency and period (median or mean, with the published percentiles), the source, period and licence, and 2–3 fictional sample jobs in that city scored for your profile. The pay is real; the sample jobs are not.
- **Easy to start.** A first visit opens a short guide: what the 0–100 score means, then your years and skills in two steps (skippable, never shown again, reopened from *How the score works*). Each job says in plain words why it scored what it did and what would raise it (for example a missing skill, with a button to add it). Filters and sort live in the URL and are remembered; equal scores are ordered by a fixed, stated rule (more matched skills first, then the newer posting, then the job id), and the list says so under the cards ("Same score: ordered by matched skills, then newest."); jobs can be saved or hidden with labelled buttons on each card, with undo; above the list a first-time visitor sees one main button, *Use your resume* (once they have a profile, the *Scored for you / Sample profile* switch instead), with *Edit profile*, *How the score works* and the minimum pay on a quieter line under it; on a phone the filters and sort fold behind one *Filters* button next to Search (it shows how many are changed, for example "Filters · 2") so the first job card is on the first screen, and the detail replaces the list with a way back. Loading shows card-sized placeholders, and empty, no-results and error states each offer a next step. Review with before/after screenshots: [docs/ux-review/2026-12-15.md](docs/ux-review/2026-12-15.md).
- **English / 日本語** toggle, remembered per browser. Works on phones.

## How the score works

All of it is in [`lib/match.ts`](lib/match.ts) and runs in the browser, with no API. The score is **fit points (capped at 100) minus 40 per blocker**, floored at 0. A posting that is not a development role is then **capped at 20** (the role gate). A posting at **65 or more** is worth applying to.

**Fit points**

| Part | Points | How |
|---|---:|---|
| Skills | 55 | Share of the skills the posting names that the profile has, with implied skills (Next.js → React). Postings that name only one or two skills are pulled toward the middle so one hit does not swing the score. |
| Location | 15 | Metro Vancouver 15, remote in Canada 13 (6 if I am not open to remote), hybrid elsewhere 5, other 2. |
| Level | 15 | Junior / mid / senior from the title, against my level from years of experience. Same level 15, one level up 8, one level down 3, two apart 0. Then 3 points off for every year the posting asks beyond mine. |
| Pay | 15 | Against my minimum salary (all of the range above it 15, partly 8, all below 0). With no minimum set: against the BC Job Bank range, only when it rests on 30+ ads (at or above median 15, between p25 and median 9, below p25 2). No salary posted, or no reliable range: 8. |
| Japanese | +5 | When the posting values Japanese and the profile speaks it. |

**Blockers** (−40 each)

| Blocker | When |
|---|---|
| Title above my level | The level read from the title (senior, staff, principal, lead, head of, director → senior) is above my level from years (under 2 junior, 2–5 mid, 6+ senior). With *open to senior roles* on (the default), only staff, principal, head of, director and VP titles block; a senior title is a stretch that only loses level points. |
| Too many years | The posting asks for 2 or more years beyond mine. One year short is only a stretch. Off when *open to senior roles* is on (level points still drop 3 per missing year). |
| Internship or co-op | Intern, co-op or student title, and I have 2+ years. |
| Location | Not Metro Vancouver and not remote in Canada (or remote and I am not open to remote). Remote limited to another country counts as elsewhere. |
| Pay | The top of the posted range is under my minimum (or, with no minimum, under the p25 of a reliable BC range). |
| Citizenship | Citizens / permanent residents only, or a security clearance, and I am neither. A work permit accepted as an alternative does not count. |
| Few required skills | The posting names 3 or more skills I can recognise and I have a quarter of them or fewer (for example 1 of 4). With only 1–2 skills named there is too little to judge. |
| Not a development role | The title is analysis, data science, finance or payroll, QA/QC, product management, security or compliance, people, sales or marketing, or design. A title that is only data science or analytics (for example *Data Scientist*) is a vote, not a veto: if the posting body lists at least two build duties (production, deploy, APIs, pipelines, on-call…) and more of them than analysis duties (reports, dashboards, experiments…), it counts as a development role. Besides the 40 points, the score is capped at 20 (the role gate), and the detail view says so under the blocker. |

A blocker is 40 so that one blocker drops even a perfect 100 below 65. The role gate exists because 40 was not enough for roles outside development: on my real postings a Data Analyst still scored 44, above a role I would apply to at 43. With the cap it scores 20. The cap only orders it below developer postings that score above 20; a developer posting with two blockers can still sit at or under it. A unit test reads this section and fails if the numbers here differ from the code.

With the default profile, the fictional *Forward Deployed Engineer* scores 92 with no blockers, and the *Junior Developer (Co-op)* scores 0: its fit points are 68, but it has two blockers (co-op role, pay under the minimum).

### Ranking check on a labelled set

[`docs/ranking-eval.md`](docs/ranking-eval.md) defines written apply/skip rules for the default profile and applies them to 22 fictional postings in [`tests/fixtures/ranking-eval.json`](tests/fixtures/ranking-eval.json). A unit test ranks them by score and checks the results against floors in CI.

| Scorer | precision@5 | NDCG@10 | Accuracy at 65 |
|---|---:|---:|---:|
| Before blockers | 0.60 | 0.76 | 0.55 |
| Current, with *open to senior roles* off (not the shipped default) | 1.00 | 1.00 | 1.00 (22/22) |

Measured on this fixed labelled set only, not real-world performance: the set is small and the blockers encode most of the label rules directly. The rules were written for a profile that is not open to senior roles, so the test runs with that setting off; with the new default (on) the same set gives 1.00 / 0.97 / 0.91, because two fictional senior postings labelled skip now score 80.

How to read the numbers: **precision@5** is the share of the top 5 by score that are labelled apply. **NDCG@10** (0 to 1) rewards putting apply postings near the top of the first 10, more for higher places. **AUC / pairs in the right order** is the share of (apply, skip) pairs where the apply posting scores higher; 0.5 is what random order gives. **Accuracy at 65** counts a score of 65 or more as "apply" and checks it against the label.

### Agreement with my own labels on 20 real postings

20 real postings from the public Greenhouse and Ashby boards of 8 Vancouver companies (Klue, Thinkific, AbCellera, Procurify, Wealthsimple, Unbounce, Trulioo, Later), Vancouver or remote in Canada, fetched on 2026-12-14. They were picked from the developer postings live mode returned that day, spread across the score range (43 to 84 at the time), and listed in mixed order; the score was visible while labelling. Each label (apply / skip) was pre-filled from my profile and target roles and then confirmed by me: 6 apply, 14 skip. They are in [`docs/eval/real-labels-2026-12-14.json`](docs/eval/real-labels-2026-12-14.json), reduced to the fields the scorer reads, with a link to each posting. Measured with `npm run labels:agreement` ([how](docs/ranking-eval.md#owner-label-agreement-real-postings)).

| Scorer | AUC | Pairs in the right order | Precision@5 | Precision@6 | Accuracy at 65 |
|---|---:|---:|---:|---:|---:|
| Shown when I labelled (5543ec1) | 0.35 | 0.35 (29/84, 1 tied) | 0.20 | 0.17 | 0.40 (8/20) |
| Round 4 + few-skills blocker, **before any tuning on these 20** | 0.48 | 0.43 (36/84, 9 tied) | 0.40 | 0.33 | 0.70 (14/20) |
| After tuning on the same 20 | 0.93 | 0.93 (78/84) | 0.80 | 0.67 | 0.80 (16/20) |
| **Changed 2026-12-16:** + role gate (cap at 20), added after seeing this set | 0.94 | 0.94 (79/84) | 0.80 | 0.67 | 0.80 (16/20) |
| Trivial baseline: answer "skip" for every posting | 0.50 | all tied | — | — | 0.70 (14/20) |

Read AUC and pair order first. With 14 of the 20 labelled skip, answering "skip" every time is already 70% accurate, so accuracy is a weak measure here: 0.40 at labelling time was below that baseline, 0.70 before tuning only equalled it, and only the tuned 0.80 is above it. By AUC, the scorer before tuning (0.48) was no better than random order (0.50), and the scorer at labelling time (0.35) was worse.

**Correction (2026-12-15):** one label was copied wrongly into the data file: #20, Senior AI Automation Engineer, was confirmed as apply but stored as skip. It is fixed and every number in this section was recomputed. The tuning was done while that label was still wrong; the tuned scorer was not changed afterwards.

What went wrong before tuning: non-development roles scored high (Data Analyst 84, Payroll & Accounting Specialist 66), and three senior or manager roles I would apply to (Senior Full Stack, Senior Software Developer for agentic work, Engineering Manager for AI) were blocked to 0–8 by the "above my level" and "too many years" blockers. My own labels disagree with those two blockers.

The tuning added the "not a development role" blocker and an *open to senior roles* setting (on by default). **The after row was tuned on the same 20 postings, so it is not an independent result.** It still got 6 pairs wrong: a Senior Systems Engineer (62), a Senior Engineering Manager for platform work (51) and a Data Analyst (44), all skips, scored above some of my applies. **2026-12-16:** readers of the write-up pointed out the Data Analyst above an apply at 43, so the role gate above was added; the Data Analyst now scores 20 and 5 pairs are wrong (AUC 0.93 → 0.94; precision and accuracy unchanged). This change was made after seeing these 20 postings and both holdouts, so none of these sets is untuned for this rule any more. Four applies stay under 65: the three senior/manager roles (43–59), because they list tools I do not have, and the Senior AI Automation Engineer (64), one point short. Every miss and pair is in [`docs/eval/`](docs/eval/).

### Holdout, rule labels, untuned

20 new real postings from 2026-12-15, labelled by a separate labeller from the written rules only (no scores seen), labels committed before scoring, scorer unchanged. **These are rule labels, not my judgement.** All 20 came out skip (mostly senior/staff roles), so only wrong "apply" calls can be counted: with *open to senior roles* off, as the rules assume, 2 of 20 scored 65 or more (accuracy 0.90); with the shipped default (on), 4 of 20 (0.80). Details and each miss: [`docs/eval/holdout-2026-12-15-results.md`](docs/eval/holdout-2026-12-15-results.md).

**2026-12-15:** citizenship blocker no longer fires when a work permit is accepted. Posting #13 of this holdout ("Canadian citizen, Permanent Resident or have a valid work permit") was blocked as citizens/PR only; rule R6 passes it. The fix came after the holdout was scored: #13 now scores 30 instead of 0 (still skip, as a staff role), and no other score in the three evaluation sets changed, so the numbers above stay the same.

### Holdout 2, rule labels, untuned (mid-level roles)

Because the first holdout was all skip, a second set of 20 new postings was picked by title and location only (16 mid-level developer titles, 4 other roles; no scores seen), labelled the same way from the written rules, labels committed before one untuned run. **Rule labels, not my judgement**, and the labeller marked 10 of 20 as uncertain. Result with *open to senior roles* off, as the rules assume: **AUC 0.90**, accuracy at 65 0.75 (all-skip baseline 0.60), P@5 5/5. Shipped default: AUC 0.83, accuracy 0.70. **Changed 2026-12-16 by the role gate** (made after seeing this set, so it is no longer untuned for that rule): the Technical Product Manager, labelled apply by the rules, drops from 32 to 20, so AUC with the setting off is 0.89 (84 of 96 pairs; was 0.90); the shipped default stays 0.83 (78 of 96, 3 ties; was 79, 2 ties); accuracy and P@5 do not change. The first holdout's numbers do not change (two skips there drop to 20; no score crosses 65). Details and each disagreement: [`docs/eval/holdout-2026-12-15b-results.md`](docs/eval/holdout-2026-12-15b-results.md).

Neither label set is blind: the 22 fictional labels were written by me after the scoring rules existed, and the 20 real labels started as a pre-filled list that I reviewed and confirmed, with the score on screen.

### Blind labelling

To get labels the score cannot steer, **Profile → Label postings without seeing any score** opens [`/label`](https://overseas-dev-jobs.vercel.app/label). Each posting shows only its title, company and description, in a fixed order that does not follow the score (a hash of the job id); no score, reason, blocker or pay is on the page, and none is computed. Mark **Apply** or **Skip**; the next unlabelled posting follows, and Previous / Next move freely. Labels are saved in this browser only (localStorage, removed by *Delete my data*).

- **Export JSON** writes the label-agreement format, so `npm run labels:agreement -- blind-labels-<date>.json` scores it like the sets above; **Export CSV** gives one row per label (id, title, company, location, link, label, time) for a spreadsheet.
- **Reveal agreement with the score** scores the labelled postings only then, for the profile in use, and shows agreement at 65 next to what answering Skip for every posting would get, AUC when there is at least one Apply and one Skip, and the postings where the two disagree most. Labels changed after the reveal are no longer blind.

![Blind labelling: title, company and description only, Apply and Skip, export, and the agreement shown after Reveal (fictional demo postings, labels clicked for the screenshot)](docs/screenshot-blind.png)

I have not labelled real postings this way yet, so there is no blind result to report here.

Write-up of this evaluation: [My job-matching score looked perfect on my test set. On 20 real postings it was worse than a coin flip.](https://dev.to/matt_cheegyuu/my-job-matching-score-looked-perfect-on-my-test-set-on-20-real-postings-it-was-worse-than-a-coin-34bb) (DEV)

## Data sources and terms

| Source | Used for | Terms |
|---|---|---|
| Company job boards ([Greenhouse](https://developers.greenhouse.io/job-board.html), [Lever](https://github.com/lever/postings-api), [Ashby](https://developers.ashbyhq.com/docs/public-job-posting-api)) | Live postings from 11 Vancouver tech companies, listed in `data/companies.json` | Public APIs the companies publish for their own careers pages. Free, no key. Only software roles in Canada are kept. In live mode the sidebar names the services the listed companies use (today Greenhouse and Ashby; Lever is supported but no listed company uses it). |
| [Adzuna API](https://developer.adzuna.com/) (optional) | More postings from across the Canadian market | A free account gets 25 calls a month; paid plans start at £8/month (checked December 2026). When the keys are set, every page shows a "Jobs by Adzuna" link to adzuna.ca in the sidebar, and every Adzuna posting shows it too, as their terms require. Without keys no Adzuna data is shown, so Adzuna is not credited. Keys stay on the server. |
| [Job Bank open data](https://open.canada.ca/data/en/dataset/ea639e28-c0fc-48bf-b5dd-b8899bd43072) | Salary percentiles by NOC 2021 (Nov 2026 file) | Open Government Licence – Canada. Ads are de-duplicated before percentiles. |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Coastline, water, parks and main roads of Metro Vancouver for the 3D job city (`lib/city-map.json`, baked by `scripts/build-city-map.py`) | © OpenStreetMap contributors, ODbL. |
| `data/world-pay.json` (world job city) | Pay references for software developers in 13 tech hubs, one official source per country: [BLS OEWS](https://www.bls.gov/oes/tables.htm) (US, May 2025, public domain), [Job Bank wages](https://www.jobbank.gc.ca/marketreport/wages-occupation/22548/BC) (Canada, Nov 2026, OGL – Canada), [ONS ASHE](https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/regionbyoccupation4digitsoc2010ashetable15) (London, April 2026 provisional, OGL v3.0), [Entgeltatlas](https://web.arbeitsagentur.de/entgeltatlas/) (Statistik der Bundesagentur für Arbeit, 2025), [MOM Occupational Wages](https://data.gov.sg/datasets/d_9917e751f7498502f70052a940a3f312/view) (Singapore, June 2025, Singapore Open Data Licence), [Jobs and Skills Australia](https://www.jobsandskills.gov.au/data/labour-market-insights/occupations/2613-software-and-applications-programmers) (ABS EEH May 2025, national), [job tag](https://shigoto.mhlw.go.jp/User/Occupation/Detail/316) (Japan, 2025 wage census, mean incl. bonus; 出典：job tag（厚生労働省職業情報提供サイト）). Converted to CAD at [Bank of Canada](https://www.bankofcanada.ca/rates/exchange/daily-exchange-rates/) rates of 18 Dec 2026. | Each figure keeps its own statistic (median or mean, percentiles) and period, as published; the file records the source, reference date and licence per city. |
| [Natural Earth](https://www.naturalearthdata.com/) | World land outlines for the world job city (`lib/world-map.json`, baked by `scripts/build-world-map.py` from 1:110m land) | Public domain. |
| `data/world-jobs.json` (world job city) | 30 sample jobs in the 12 hubs outside Vancouver | Fictional: written for this demo, companies marked "(fictional)". |

No site is scraped.

## Free to run

- Results are saved and reused for 24 hours (`JOBS_CACHE_HOURS`), so opening the page again makes no network call. The **Refresh** button fetches again on request.
- Adzuna calls are counted per month and stop at `ADZUNA_MONTHLY_LIMIT` (25, the free allowance). After that the app keeps the last Adzuna results and still updates the company boards.
- Claude is called only when you click "Analyze with Claude", and only with `ANTHROPIC_API_KEY` set.
- The status line above the list shows when the data was fetched, whether it came from the saved copy, and how many Adzuna calls are left.

## Demo mode

With `DEMO_MODE=true` (the public Vercel demo) the app runs on 12 **fictional** postings and the rule-based analysis. No request goes to any job board, Adzuna or Anthropic; an end-to-end test checks this. The sidebar says "Sample jobs (fictional)" instead of naming a job provider, and each posting is marked "Sample job (fictional)".

## Run it

```bash
npm ci
cp .env.example .env.local   # optional: works with no keys at all
npm run dev                  # http://localhost:3000
```

| Variable | Effect |
|---|---|
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | Adds Adzuna postings (free account: 25 calls a month) |
| `ADZUNA_MONTHLY_LIMIT` | Adzuna calls allowed per month, default `25` |
| `JOBS_CACHE_HOURS` | How long fetched results are reused, default `24` |
| `JOBS_CACHE_DIR` | Where results are saved, default `.cache/` (a temp folder on Vercel) |
| `ANTHROPIC_API_KEY` | Claude analysis; runs only when you click "Analyze with Claude" |
| `ANTHROPIC_MODEL` | Defaults to `claude-opus-5-5` |
| `DEMO_MODE=true` | Fictional demo data, no network calls |

To follow other companies, add their board to `data/companies.json` (`greenhouse`, `lever` or `ashby` and the slug from their careers page URL).

To rebuild the salary table from a newer Job Bank file: `npm run salary:build -- path/to/file.csv "December 2026"`.

## Testing

Tested at three levels, with a written plan and a report:

- **Test plan:** [docs/TEST_PLAN.md](docs/TEST_PLAN.md) · **Results:** [docs/TEST_REPORT.md](docs/TEST_REPORT.md) · **What must be true before a change merges:** [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md)

| Level | Tests | Tool |
|---|---:|---|
| Unit (scoring, blockers and the role gate, ranking evaluation, label agreement, motion timings, README sync, skills, salary, job sources, cache, paste, preferences, analysis, i18n, tracker, list state, saved and hidden jobs, first-visit guide, why this score, resume reading, tie-break for equal scores, card reasons, blind labelling, 3D job city layout, world job city pay, map, sample jobs and Japanese source notes, words around a rolling count) | 312 | Vitest |
| Integration (API routes, live search with cache and Adzuna limit, network and Anthropic SDK faked) | 13 | Vitest |
| System / E2E (production build in Chrome: flows, first-visit guide, why this score, filters kept after reload, save/hide/undo, empty and error states, skeletons, paste-to-check, ranking check, motion and reduced motion, layout shift, axe, phone layout, keyboard, page weight, no external calls, design rules, first-time task test with step ceilings, own resume with no request carrying it, the line above the list, the first job card in a phone's first screen with the filters folded, data-source labels in demo and live, the order and note for equal scores, the role-gate cap on a pasted posting, card reasons on desktop and phone, blind labelling with export and reveal, the 3D job city on desktop and phone with Motion off and reduced motion, turning and zooming its camera, the world job city on desktop and phone with pay, source and sample jobs per city, in English and Japanese, counts that roll their changed digits and the sliding view pill) | 58 | Playwright |

Line coverage 99.7%, branch coverage 94.7% on `lib/` and `app/api/` (CI fails below 90% / 80%).

```bash
npm run lint && npm run typecheck
npm run test:coverage
DEMO_MODE=true npm run build && npm run test:e2e
```

### First-time task test

A script plays five tasks as a first-time visitor (fresh browser, guide open, demo build) and counts steps: clicks, taps, typed values and scrolls. **This is a scripted path count, not a user study.** Steps, desktop 1440 px / phone 375 px:

| Task | Before | After |
|---|---:|---:|
| Find a good match | 1 / 2 | 1 / 2 |
| Understand why it scored that | 2 / 3 | 2 / 3 |
| Save it | 3 / 3 | 2 / 2 |
| Hide a bad one | 4 / 4 | 3 / 3 |
| Change minimum pay | 4 / 4 | 3 / 3 |

Dead ends (icon-only buttons, needed scrolls) went from 3 to 1 on each size; the one left is the scroll to the lowest jobs. The e2e suite fails if a task needs more steps than "After". Method and paths: [docs/ux-review/task-test-2026-12-15.md](docs/ux-review/task-test-2026-12-15.md).

## How it is built

```
app/            Next.js App Router pages and API routes (/api/jobs, /api/analyze, /api/config), /check and /label
components/     Jobs, job detail, check a posting, tracker, profile, shell
lib/            match.ts, skills.ts, salary.ts, preferences.ts, analyze.ts, cache.ts, paste.ts, sources/ (boards, adzuna), i18n
data/           companies.json, demo-jobs.json (fictional), salary-benchmarks.json (built from Job Bank)
scripts/        Job Bank → salary benchmarks, phone Lighthouse and main-thread measurements, review screenshots
tests/          unit/, e2e/
```

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Anthropic SDK (structured outputs with Zod) · Vitest · Playwright · GitHub Actions

## Design

Each of my portfolio apps has its own look on purpose, so they don't read as one template. This one is friendly and soft: a cobalt (#1f4bff) sidebar with white text, a pale blue page, white cards with 24 px corners and a soft blue shadow, fully round buttons, and sentence-case labels instead of small capitals. Text is Nunito Sans; Japanese uses Noto Sans JP, self-hosted and loaded only when 日本語 is chosen (English visitors download one 31 KB font file). Numbers use tabular figures instead of a monospace font. Blockers sit in a warm box right under the score parts, never behind a toggle. The earlier "Paper" look (off-white, Inter Tight, DM Mono, letter-spaced capitals) read as hard to use, so it was redesigned; before/after screenshots in [docs/ux-review/redesign-2026-12-15/](docs/ux-review/redesign-2026-12-15/).

## How I built this

- **Scope.** I picked the problem (my own move to Vancouver), the target (Vancouver and Canada-remote developer roles) and the four screens: ranked list, posting detail, profile and application tracker, plus a paste-a-posting check for jobs found elsewhere.
- **Scoring design.** I chose what a "good fit" means and how much each part weighs: skills 55, location 15, level 15, pay 15, plus 5 for Japanese, then 40 off per blocker. Level and pay were added after a junior co-op role scored almost the same as a senior FDE role; blockers were added after a labelled set showed that a senior role with a perfect skill match still ranked near the top.
- **Data choices.** Public company job boards and Job Bank open data, Adzuna only as an option, no scraping, free tiers only (Adzuna's free account allows 25 calls a month, so the app counts them), and nothing personal in the public repo.
- **Verification.** Every change must pass lint, type checks, 312 unit, 13 integration and 58 browser tests in CI (lines 99.7%, branches 94.7%; details in [docs/TEST_REPORT.md](docs/TEST_REPORT.md)). Each version is also run as a demo build in English and Japanese, with the screenshots in docs/ regenerated from it, and goes through a separate harsh review; the score spread, the salary reference label and the yes/no ranking check came from that review.

## Case study

**What it does today.** It is a working tool, not yet a habit. The demo runs on 12 fictional postings. Live mode reads the public boards of the 11 companies in `data/companies.json` (plus Adzuna if a key is set), scores every posting against my profile, and lets me track applications and mark postings "Yes, I would" / "Not for me". The ranking is checked on a fixed labelled set ([results above](#ranking-check-on-a-labelled-set)), and against my own labels on 20 real postings ([results above](#agreement-with-my-own-labels-on-20-real-postings)). I have no usage numbers yet: I have not used it for long enough in my own search to report any.

**What I will measure, and how.** Over the next weeks of my own search:

| Question | Measure | Where it comes from |
|---|---|---|
| Does the ranking match my real decisions? | Share of yes/no pairs where the yes scores higher, and the pairs it gets wrong | The ranking check on the Profile page, from my own labels |
| Does the apply line (65) work for me? | Share of my "yes" labels at 65+ and "no" labels under 65 | Same labels, against the score |
| Does it save reading time? | Postings I label per session, and time to decide per posting | A plain log I keep while using it, compared with reading postings on the boards directly |
| Does it lead to applications? | Postings saved → applied → interview | The application tracker |

Results will be added here with the number of postings they are based on. Until then this section has no numbers on purpose.

## License

[MIT](LICENSE)
