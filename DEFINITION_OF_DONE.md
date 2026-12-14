# Definition of done

A change merges into `main` only when everything below is true. The first group
is enforced by CI (`.github/workflows/ci.yml`, on every push and pull request);
the rest is checked by hand in the pull request.

## Enforced by CI

| Check | Command | Fails when |
|---|---|---|
| Lint | `npm run lint` | Any ESLint error |
| Type check | `npm run typecheck` | `next typegen` + `tsc --noEmit` reports an error |
| Unit and integration tests with coverage | `npm run test:coverage` | A test fails, or line coverage on `lib/` and `app/api/` is under 90% or branch coverage under 80% (`vitest.config.mts`) |
| Ranking evaluation | part of the unit tests (`tests/unit/ranking-eval.test.ts`) | A label no longer follows the written rules in `docs/ranking-eval.md`, or precision@5 < 0.8, NDCG@10 < 0.9 or accuracy at 65 < 0.9 on the fixed set |
| README sync | part of the unit tests (`tests/unit/readme-sync.test.ts`) | The weights, blocker penalty, apply line, reliable-sample size or blocker rows in `README.md` / `README.ja.md` differ from the code |
| English and Japanese strings | part of the unit tests (`tests/unit/i18n-validate.test.ts`) | A key exists in one language only, a string is empty, or the placeholders differ |
| Demo build | `DEMO_MODE=true npm run build` | The production build fails |
| End-to-end tests in Chrome | `npm run test:e2e` | Any flow fails on the demo build, including reduced motion, layout shift (CLS under 0.01 on Jobs) and axe (WCAG 2.1 A/AA): **0 serious or critical issues** on all four pages |

No test calls a paid API: Claude and Adzuna are faked, and the demo build uses no keys.

## Checked in the pull request

- **Test documents updated.** `docs/TEST_PLAN.md` and `docs/TEST_REPORT.md`, and their Japanese versions, list any new cases and the real counts and coverage from this run.
- **Both READMEs updated** when behaviour, numbers or setup change (`README.md` and `README.ja.md`).
- **No personal information.** No real names other than the public GitHub handle, no email addresses, phone numbers or addresses, no keys or tokens, in code, fixtures, screenshots or commit messages. Real postings are stored only as public fields (see `docs/eval/`). A quick search before pushing:
  `git diff origin/main --stat` and `git grep -nE "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}"` (expected: no matches).
- **Results are honest.** Numbers measured on data used for tuning are labelled as such, with the sample size.
- **CI is green** on the pull request.

## After merge

- **Production check.** Open the demo at <https://overseas-dev-jobs.vercel.app> once the deployment finishes: the Jobs page loads in demo mode, a job opens with its score breakdown, and the language toggle works.
