# Overseas Dev Jobs

[![CI](https://github.com/mct122/overseas-dev-jobs/actions/workflows/ci.yml/badge.svg)](https://github.com/mct122/overseas-dev-jobs/actions/workflows/ci.yml)
![Tests](https://img.shields.io/badge/tests-126%20passing-c6ff00)
![Coverage](https://img.shields.io/badge/coverage-99.2%25%20lines-c6ff00)
![Next.js](https://img.shields.io/badge/Next.js-16.5-black)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**English** · [日本語](README.ja.md)

A job search tool I am building for my own move to Vancouver. It pulls developer postings in Canada for free from the public job boards of Vancouver tech companies (Adzuna is optional), ranks them against my resume with an explainable match score, shows the salary against BC government data, and tracks my applications. Claude summarises each posting in English or Japanese when an API key is set.

![Jobs screen](docs/screenshot-jobs-en.png)

## Why

Reading 30 postings a day in a second language is slow, and most of them are a poor fit (senior-only, US-only, a stack I don't use). I wanted one screen that answers three questions per posting: *does it fit me, what is missing, and is the pay normal for BC?*

## What it does

- **Ranked list.** Each posting gets a 0–100 match score from four parts you can read in the detail view: skill coverage, location (Metro Vancouver / remote), required years vs. mine, and a bonus for Japanese. Flags warn about work-authorization lines, senior titles and postings with no recognisable skills.
- **Matched and missing skills** from a dictionary of ~50 skills with aliases and implied skills (Next.js → React, AWS Bedrock → AWS, LLMs).
- **Salary check.** The posting's range against the 25th–75th percentile for the same NOC 2021 occupation, from the Government of Canada's Job Bank open data (BC when there are at least 20 ads, otherwise Canada).
- **Summary and fit analysis.** With `ANTHROPIC_API_KEY`, Claude returns a structured summary, must-haves, fit, gaps and questions to ask. The posting is passed as data, never as instructions. Without a key, a rule-based analysis is shown and nothing is sent anywhere.
- **Check a posting.** Paste a posting from LinkedIn, Indeed or anywhere else and get the same score, skills and salary check. Nothing is sent anywhere.
- **Application tracker** (saved → applied → interview → offer / rejected) with notes, stored in the browser.
- **Profile** editor: skills, years, remote preference. The default profile uses only what is on my resume.
- **English / 日本語** toggle, remembered per browser. Works on phones.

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
| Unit (scoring, skills, salary, job sources, cache, paste, analysis, i18n, tracker) | 99 | Vitest |
| Integration (API routes, live search with cache and Adzuna limit, network and Anthropic SDK faked) | 13 | Vitest |
| System / E2E (production build in Chrome: flows, paste-to-check, phone layout, accessibility, error states, no external calls) | 14 | Playwright |

Line coverage 99.2%, branch coverage 91.7% on `lib/` and `app/api/` (CI fails below 90% / 80%).

```bash
npm run lint && npm run typecheck
npm run test:coverage
DEMO_MODE=true npm run build && npm run test:e2e
```

## How it is built

```
app/            Next.js App Router pages and API routes (/api/jobs, /api/analyze, /api/config) and /check
components/     Jobs, job detail, check a posting, tracker, profile, shell
lib/            match.ts, skills.ts, salary.ts, analyze.ts, cache.ts, paste.ts, sources/ (boards, adzuna), i18n
data/           companies.json, demo-jobs.json (fictional), salary-benchmarks.json (built from Job Bank)
scripts/        Job Bank → salary benchmarks
tests/          unit/, e2e/
```

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Anthropic SDK (structured outputs with Zod) · Vitest · Playwright · GitHub Actions

## Case study

I will add what I learned from using it in my own job search here, once I have real numbers to report.

## License

[MIT](LICENSE)
