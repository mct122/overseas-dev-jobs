# Ranking evaluation

A small, fixed, labelled set of postings used to check that the match score
orders jobs the way the written rules below say it should. It is a regression
check for the scorer, **not** a measure of real-world performance.

- Postings: [`tests/fixtures/ranking-eval.json`](../tests/fixtures/ranking-eval.json), 22 fictional postings (invented companies and text, no personal data).
- Test: [`tests/unit/ranking-eval.test.ts`](../tests/unit/ranking-eval.test.ts), runs in CI with the unit tests.
- Metrics: [`lib/ranking-eval.ts`](../lib/ranking-eval.ts).

## Profile the labels are for

The default profile in [`lib/profile.ts`](../lib/profile.ts):

- 3 years of experience (mid level), based in Vancouver, open to remote work in Canada.
- Skills: Java, TypeScript, JavaScript, Python, SQL, Shell, Spring, React, Next.js, Node.js, AWS, Linux, Git, PostgreSQL, SOAP, EDI, Claude, AWS Bedrock, LLMs, plus practices (testing, code review, project management, client-facing work, mentoring).
  Implied skills count as held: Next.js → React, TypeScript → JavaScript, AWS Bedrock → AWS and LLMs, Claude → LLMs, Spring → Java.
- Lowest salary worth applying for: 80,000 CAD.
- Not a Canadian citizen or permanent resident.
- *Open to senior roles* **off**. The rules R3 and R4 treat senior titles and 2+
  extra years as skip, so the test scores this set with that setting off. The
  owner's real labels (below) later showed the opposite preference, and the
  app's default is now on; with it on, this set gives precision@5 1.00, NDCG@10
  0.97 and accuracy 0.91 (eval-09 and eval-11, senior roles labelled skip, score 80).

## Label rules

A posting is labelled **apply** only if every rule holds; otherwise it is **skip**.
For each posting the fixture records the facts the rules were applied to
(`facts.asks`, `locationOk`, `levelOk`, `minYears`, `authOk`), and the test
re-derives every label from those facts, so a label cannot drift from the rules.

| # | Rule | Apply when |
|---|---|---|
| R1 | Skills | At least half of the technical skills the posting asks for (`facts.asks`: languages, frameworks, cloud, databases, tools) are in the profile, counting implied skills. |
| R2 | Location | Metro Vancouver (on-site or hybrid), or remote open to people in Canada. Victoria, Toronto, or remote limited to another country is skip. |
| R3 | Level | The title is not senior, staff, lead, principal, head of or director, and it is not an internship, co-op or student role. Junior and mid titles pass. |
| R4 | Experience | The minimum years asked is at most 4 (the profile's 3 years plus a one-year stretch). No years stated passes. |
| R5 | Pay | If a salary is posted, the top of the range is at least 80,000 CAD. No salary posted passes. |
| R6 | Work authorization | The posting does not require Canadian citizenship, permanent residence or a security clearance. "Must be eligible to work in Canada" alone passes. |

The labels were written from these rules, not from the scores. 8 postings are
apply and 14 are skip.

## Metrics

Postings are ranked by score (highest first, ties by id).

- **precision@5**: share of the top 5 that are labelled apply.
- **NDCG@10**: normalised discounted cumulative gain over the top 10, with apply = 1 and skip = 0.
- **Accuracy at the threshold**: share of postings where "score ≥ 65" (`APPLY_THRESHOLD` in `lib/match.ts`) matches the label.

## Results

Measured on this fixed set with the default profile (December 2026):

| Scorer | precision@5 | NDCG@10 | Accuracy (score ≥ 65) |
|---|---:|---:|---:|
| Before blockers (fit points only, `main` at 5543ec1) | 0.60 | 0.76 | 0.55 (12/22) |
| With blockers (round 4, 1ab4cd0) | 1.00 | 1.00 | 0.95 (21/22) |
| With the few-skills blocker (this version) | 1.00 | 1.00 | 1.00 (22/22) |

Round 4 had one error: a .NET posting (eval-19, C#/.NET/Azure/SQL) scored
exactly 65. It matches only 1 of 4 skills, but the skill part still gave it 20
of 55 (small samples are pulled toward the middle), and full location, level
and pay points added 45. By R1 it is a skip. A weak skill match is now a
blocker too: 3 or more recognised skills asked and a quarter or fewer held. It
is stricter than R1's "at least half" on purpose, so a posting with 2 of 5
skills only loses fit points. eval-19 now scores 25. The lowest apply posting
(eval-21) scores 67 and the highest skip posting (eval-14) 51.

This blocker was added after seeing eval-19 fail, so the 22/22 is partly fitted
to this set; treat it as a regression floor, not as evidence the scorer
generalises.

The "before" row is the scorer on `main` before this change, with its own
default profile (no minimum salary); same postings, same labels, same threshold.

The CI floors are precision@5 ≥ 0.8, NDCG@10 ≥ 0.9 and accuracy ≥ 0.9.

### Limits

- 22 postings is small. The numbers show the scorer follows its own rules on
  typical cases; they say nothing about how often it agrees with a person on
  real postings.
- The rules and the scorer were written by the same project, and the blockers
  encode rules R2–R6 directly, so high numbers on this set are expected.
  Skill coverage (R1) is the only part the scorer has to estimate from text.
- Real-world agreement is measured separately, on postings the owner labelled
  (next section) and from the "Would I apply?" labels on the Profile page.

## Owner label agreement (real postings)

The fixed set above checks the scorer against its own rules. Agreement with a
person's real decisions needs real postings labelled by that person. The
first such set is [`eval/real-labels-2026-12-14.json`](eval/real-labels-2026-12-14.json):
20 real postings from public Vancouver company boards, fetched 2026-12-14,
labelled by the owner (labels pre-filled from the profile and target roles,
then confirmed by the owner; 6 apply, 14 skip;
one label, #20, was first stored wrongly as skip and fixed on 2026-12-15). The description field keeps
only what the scorer reads (recognised skills, minimum years, remote/hybrid and
work-authorization sentences); scores from it equal the scores from the full
text, for both the scorer of that time and the current one. Results are in the
README and in full in [`eval/`](eval/):

| Report | Scorer |
|---|---|
| [`agreement-labeling-time.md`](eval/agreement-labeling-time.md) | Scores shown when labelling (5543ec1) |
| [`agreement-round5-before-tuning.md`](eval/agreement-round5-before-tuning.md) | Round 4 scorer plus the few-skills blocker, before any change based on these labels (the few-skills blocker does not fire on any of the 20) |
| [`agreement-round5-after-tuning.md`](eval/agreement-round5-after-tuning.md) | After adding the "not a development role" blocker and "open to senior roles"; **tuned on these same 20**, so not an independent result |
| [`agreement-2026-12-16-role-gate.md`](eval/agreement-2026-12-16-role-gate.md) | Plus the role gate (non-development titles capped at 20), added on 2026-12-16 **after seeing these 20 and both holdouts**: AUC 0.93 → 0.94 (79/84), precision and accuracy unchanged |

```sh
npm run labels:agreement -- docs/eval/real-labels-2026-12-14.json --at 5,6 --out report.md
# the scores shown at labelling time instead of the current scorer:
npm run labels:agreement -- docs/eval/real-labels-2026-12-14.json --scorer labeling
```

Code: [`lib/label-agreement.ts`](../lib/label-agreement.ts), CLI
[`scripts/label-agreement.ts`](../scripts/label-agreement.ts), tests
[`tests/unit/label-agreement.test.ts`](../tests/unit/label-agreement.test.ts)
(run on the fictional
[`tests/fixtures/label-sample.example.json`](../tests/fixtures/label-sample.example.json)
only).

### Input schema

```jsonc
{
  // Optional: only the fields that differ from the default profile above
  // (yearsExperience, skills, languages, openToRemote, minSalary, citizenOrPR, openToSenior).
  "profile": { "openToRemote": true },
  "postings": [              // at least 2
    {
      "id": "p-01",            // required, unique
      "title": "Full-Stack Developer", // required
      "company": "…", "location": "Vancouver, BC", "remote": false,
      "description": "full posting text",  // the skills and years are read from here
      "url": "…",
      "salaryMin": 95000, "salaryMax": 115000,  // CAD per year, or null
      "label": "apply",        // required: "apply" or "skip"
      "interest": 4,           // optional: 1 (not interested) to 5 (very)
      "note": "…",             // optional, not scored
      "labelingScore": 66      // optional: the score shown when labelling (--scorer labeling)
    }
  ]
}
```

Missing optional fields default to an empty string, `false` or `null`. Unknown
keys are ignored.

### Output

Each posting is scored with the current scorer and profile. The report lists:

- **AUC**: the chance that a random apply posting scores higher than a random
  skip posting (ties count half). 0.5 is chance, 1.0 is perfect.
- **Pairwise agreement**: share of apply/skip pairs where the apply posting
  scores strictly higher. Same as AUC when no pair is tied; ties are shown.
- **Precision@k** (`--at 5,6`): share of the top k by score that are apply.
- **Accuracy at 65**: share of postings where "score ≥ 65" matches the label.
- **Interest pairs** (only when `interest` is given): share of pairs with
  different interest where the more interesting posting scores higher.
- Every misclassified posting and every wrongly ordered apply/skip pair (first
  20 listed), each with its score breakdown and blockers, so each error can be
  traced to a part of the score.

- **Blocker coverage** (current scorer only): how often each blocker fired,
  overall and on apply postings, and how many postings have a posted salary.
  It also counts the postings left without a salary only because the parser
  will not guess their pay (only USD, or a part-time hourly rate with no
  hours): the pay rule is neutral on those, so a growing count means the pay
  rule is switched off for more of the data.
  A blocker that never fires is a rule these labels have not tested; one that
  fires on an apply posting is a rule to reword, not a weight to tune.
  **Redundant** counts fires on postings whose weighted fit alone (before any
  blocker) was already below the apply threshold: a blocker whose fires are all
  redundant does no work on these labels, so it is the first to re-check once
  there are more labels. **Near** is the part of the redundant fires whose
  weighted fit was within 10 points of the threshold (55 to 64): far below is
  dead weight, near the line is a rule that a small weight change would make
  decisive. The CLI prints the same counts on one line.

With about 20 postings these numbers are rough: one posting moves accuracy by
5 points. Report them with the sample size.

### Blocker coverage of the 20 real postings (2026-12-18)

`npm run labels:agreement -- docs/eval/real-labels-2026-12-14.json`, current
scorer: only two of the eight blockers fired. "Not a development role" fired on
11 postings and "title above my level" on 1, none of them apply postings. The
other six (years gap, student role, location, pay, work authorization, few
skills) never fired, and **0 of the 20 postings had a posted salary**, so the
pay rule has not been checked against a real decision yet. A reader of the
case study pointed this out; the probe pairs below are the follow-up.

Redundant fires (same run, 2026-12-18): the one "title above my level" fire
and 3 of the 11 "not a development role" fires were on postings the weights
alone already scored below 65. So on these labels only 8 blocker fires changed
the outcome (apply by the weights, skip after the blocker), all of them "not a
development role". Another reader suggested this count.

Near vs. far (2026-12-20, same labels, also a reader's suggestion): all 3
redundant "not a development role" fires were near the threshold (weighted fit
56, 58 and 60), while the one "title above my level" fire was far below it (53).
So the role rule is one weight change away from deciding three more postings,
and the level rule has still not been tested close to the line.

Posted salary in the text (2026-12-20, a reader's question: "which currency
does your minimum assume?"): the minimum is CAD per year. Until this date only
Adzuna sent a salary (as numbers); pasted postings and the company job boards
never had one, which is why none of the 20 labelled postings did.
[`lib/pay-text.ts`](../lib/pay-text.ts) now reads the pay written in the text
of pasted and job-board postings: an hourly rate (x 2,080 hours), "120k-140k",
"$", "C$" or "CAD", and a range with no currency after a word such as "salary"
or "pay". USD amounts are not converted; a posting that gives pay only in USD
counts as having no salary, so the pay rule stays neutral instead of guessing
a rate. [`tests/unit/pay-text.test.ts`](../tests/unit/pay-text.test.ts) holds
these formats as probes. The 20 labels above are unchanged: they were saved
before this parser existed.

Part-time hourly pay and the "no salary" count (2026-12-21, the same reader's
follow-up): an hourly rate is now turned into a year at the hours a week the
posting states ("20 hours per week", the top of "15-25 hours a week"), else
40. A part-time posting with an hourly rate and no hours is skipped, because
2,080 hours would overstate its year. "120-140k" (the k only on the second
number) was already read as 120,000-140,000 and is now a probe of its own.
The report and the CLI line say how many postings have no salary only because
their pay is USD or part-time hourly with no hours; on the 20 labels both
counts are 0.

## Probe pairs

[`tests/fixtures/probe-pairs.json`](../tests/fixtures/probe-pairs.json) holds
fictional postings written twice, changing one field: the salary just under
vs. at the profile's minimum, a range that stops short of the minimum vs. one
that reaches it, the same on-site role in Vancouver vs. Toronto, and remote in
Canada vs. remote limited to the US.
[`tests/unit/probe-pairs.test.ts`](../tests/unit/probe-pairs.test.ts) checks
that only the blocked side gets the blocker and that nothing else in the score
moves.

Use them in the next blind labelling pass, mixed in with real postings. If a
person labels both sides of a pair the same, the rule for that field does not
describe them: change the rule's wording (for example the minimum salary), not
the blocker's weight.
