# Overseas Dev Jobs

[![CI](https://github.com/mct122/overseas-dev-jobs/actions/workflows/ci.yml/badge.svg)](https://github.com/mct122/overseas-dev-jobs/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**English** · [日本語](README.ja.md) · **Live demo: [overseas-dev-jobs.vercel.app](https://overseas-dev-jobs.vercel.app)** (fictional sample jobs, no keys)

A job search tool I am building for my own move to Vancouver. It pulls developer postings in Canada for free from the public job boards of Vancouver tech companies (Adzuna is optional), ranks them against my resume with an explainable match score, shows the salary against BC government data, and tracks my applications. Claude summarises each posting in English or Japanese when an API key is set.

![Jobs screen](docs/screenshot-jobs-en.png)

## Why

Reading 30 postings a day in a second language is slow, and most of them are a poor fit (senior-only, US-only, a stack I don't use). I wanted one screen that answers three questions per posting: *does it fit me, what is missing, and is the pay normal for BC?*

## What it does

- **Ranked list.** Each posting gets a 0–100 match score from four parts shown in the detail view (see [How the score works](#how-the-score-works)). Flags warn about work-authorization lines, roles above or below my level, pay below market and postings with no recognisable skills.
- **Matched and missing skills** from a dictionary of ~50 skills with aliases and implied skills (Next.js → React, AWS Bedrock → AWS, LLMs).
- **Salary check.** The posting's range against the 25th–75th percentile for the same NOC 2021 occupation, from the Government of Canada's Job Bank open data (BC when there are at least 20 ads, otherwise Canada). The number of ads is always shown, and a range built from fewer than 30 ads is labelled a rough reference. Job Bank does not record seniority, so the range cannot be split by level.
- **Summary and fit analysis.** With `ANTHROPIC_API_KEY`, Claude returns a structured summary, must-haves, fit, gaps and questions to ask. The posting is passed as data, never as instructions. Without a key, a rule-based analysis is shown and nothing is sent anywhere.
- **Check a posting.** Paste a posting from LinkedIn, Indeed or anywhere else and get the same score, skills and salary check. Nothing is sent anywhere.
- **Application tracker** (saved → applied → interview → offer / rejected) with notes, stored in the browser.
- **Would I apply?** Mark jobs *Yes, I would* or *Not for me*. The Profile page then shows how often the score puts a yes above a no, and names the pairs it gets wrong, so the ranking is checked against my own judgement rather than assumed.
- **Profile** editor: skills, years, remote preference, and an optional lowest salary worth applying for. The default profile uses only what is on my resume.
- **English / 日本語** toggle, remembered per browser. Works on phones.

## How the score works

All of it is in [`lib/match.ts`](lib/match.ts) and runs in the browser, with no API.

| Part | Points | How |
|---|---:|---|
| Skills | 55 | Share of the skills the posting names that the profile has, with implied skills (Next.js → React). Postings that name only one or two skills are pulled toward the middle so one hit does not swing the score. |
| Location | 15 | Metro Vancouver 15, remote in Canada 13 (6 if I am not open to remote), hybrid elsewhere 5, other 2. |
| Level | 15 | Junior / mid / senior from the title, against my level from years of experience. Same level 15, one level up 8, one level down 3, two apart 0. Then 3 points off for every year the posting asks beyond mine. |
| Pay | 15 | Against my minimum salary when I set one (all above 15, partly 8, all below 0); otherwise against the Job Bank median (at or above 15, between p25 and median 9, below p25 2). No salary posted: 8. |
| Japanese | +5 | When the posting values Japanese and the profile speaks it. The total is capped at 100. |

With the default profile (3 years, mid level), the fictional *Forward Deployed Engineer* scores 92 and the *Junior Developer (Co-op)* scores 70: same skills, but the co-op loses on level and pay.

## Data sources and terms

| Source | Used for | Terms |
|---|---|---|
| Company job boards ([Greenhouse](https://developers.greenhouse.io/job-board.html), [Lever](https://github.com/lever/postings-api), [Ashby](https://developers.ashbyhq.com/docs/public-job-posting-api)) | Live postings from 11 Vancouver tech companies, listed in `data/companies.json` | Public APIs the companies publish for their own careers pages. Free, no key. Only software roles in Canada are kept. |
| [Adzuna API](https://developer.adzuna.com/) (optional) | More postings from across the Canadian market | A free account gets 25 calls a month; paid plans start at £8/month (checked December 2026). Every page shows an "Adzuna" link to adzuna.ca, as their terms require. Keys stay on the server. |
| [Job Bank open data](https://open.canada.ca/data/en/dataset/ea639e28-c0fc-48bf-b5dd-b8899bd43072) | Salary percentiles by NOC 2021 (Nov 2026 file) | Open Government Licence – Canada. Ads are de-duplicated before percentiles. |

No site is scraped.

## Free to run

- Results are saved and reused for 24 hours (`JOBS_CACHE_HOURS`), so opening the page again makes no network call. The **Refresh** button fetches again on request.
- Adzuna calls are counted per month and stop at `ADZUNA_MONTHLY_LIMIT` (25, the free allowance). After that the app keeps the last Adzuna results and still updates the company boards.
- Claude is called only when you click "Analyze with Claude", and only with `ANTHROPIC_API_KEY` set.
- The status line above the list shows when the data was fetched, whether it came from the saved copy, and how many Adzuna calls are left.

## Demo mode

With `DEMO_MODE=true` (the public Vercel demo) the app runs on 12 **fictional** postings and the rule-based analysis. No request goes to any job board, Adzuna or Anthropic; an end-to-end test checks this.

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

- **Test plan:** [docs/TEST_PLAN.md](docs/TEST_PLAN.md) · **Results:** [docs/TEST_REPORT.md](docs/TEST_REPORT.md)

| Level | Tests | Tool |
|---|---:|---|
| Unit (scoring, skills, salary, job sources, cache, paste, preferences, analysis, i18n, tracker) | 113 | Vitest |
| Integration (API routes, live search with cache and Adzuna limit, network and Anthropic SDK faked) | 13 | Vitest |
| System / E2E (production build in Chrome: flows, paste-to-check, ranking check, phone layout, accessibility, error states, no external calls) | 15 | Playwright |

Line coverage 99.3%, branch coverage 93.2% on `lib/` and `app/api/` (CI fails below 90% / 80%).

```bash
npm run lint && npm run typecheck
npm run test:coverage
DEMO_MODE=true npm run build && npm run test:e2e
```

## How it is built

```
app/            Next.js App Router pages and API routes (/api/jobs, /api/analyze, /api/config) and /check
components/     Jobs, job detail, check a posting, tracker, profile, shell
lib/            match.ts, skills.ts, salary.ts, preferences.ts, analyze.ts, cache.ts, paste.ts, sources/ (boards, adzuna), i18n
data/           companies.json, demo-jobs.json (fictional), salary-benchmarks.json (built from Job Bank)
scripts/        Job Bank → salary benchmarks
tests/          unit/, e2e/
```

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Anthropic SDK (structured outputs with Zod) · Vitest · Playwright · GitHub Actions

## Design

Each of my portfolio apps has its own look on purpose, so they don't read as one template. This one is "Paper": off-white background, one cobalt accent, Inter Tight for text and DM Mono for numbers. I picked it from three mockups because a job board should feel calm and easy to scan for a long time.

## How I built this with AI

I built this with Claude Code. I owned the product decisions and judged the results; Claude turned them into code and tests.

- **Scope.** I picked the problem (my own move to Vancouver), the target (Vancouver and Canada-remote developer roles) and the four screens: ranked list, posting detail, profile and application tracker, plus a paste-a-posting check for jobs found elsewhere.
- **Scoring design.** I chose what a "good fit" means and how much each part weighs: skills 55, location 15, level 15, pay 15, plus 5 for Japanese. Level and pay were added after I saw a junior co-op role scoring almost the same as a senior FDE role.
- **Data choices.** Public company job boards and Job Bank open data, Adzuna only as an option, no scraping, free tiers only (Adzuna's free account allows 25 calls a month, so the app counts them), and nothing personal in the public repo.
- **Verification.** Every change must pass lint, type checks, 113 unit, 13 integration and 15 browser tests in CI (lines 99.3%, branches 93.2%; details in [docs/TEST_REPORT.md](docs/TEST_REPORT.md)). Each version is also run as a demo build in English and Japanese, with the screenshots in docs/ regenerated from it, and goes through a separate harsh review; the score spread, the salary reference label and the yes/no ranking check came from that review.
- **Claude's part.** The Next.js code, the test plan and the 141 tests, the CI setup and the first drafts of these docs.

## Case study

Not written yet: I have not used it long enough in my own search to report honest numbers. What I will measure over the next weeks: postings read per day, how many I applied to, time to decide per posting, and the ranking check score on my own yes/no labels.

## License

[MIT](LICENSE)
