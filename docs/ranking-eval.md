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
| With blockers (this version) | 1.00 | 1.00 | 0.95 (21/22) |

The one error: a .NET posting (eval-19, C#/.NET/Azure/SQL) scores exactly 65.
It matches only 1 of 4 skills, but the skill part still gives it 20 of 55
(small samples are pulled toward the middle), and full location, level and pay
points add 45. By R1 it is a skip. Skill coverage is not a blocker, so a weak
skill match alone cannot push a posting far below the line.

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
- Real-world agreement is measured separately, from the owner's own
  "Would I apply?" labels on the Profile page (see the README case study).
