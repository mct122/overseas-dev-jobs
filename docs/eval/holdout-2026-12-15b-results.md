# Holdout 2, rule labels, untuned (2026-12-15b)

The first holdout ([`holdout-2026-12-15-results.md`](holdout-2026-12-15-results.md)) came out all skip, so it could not show ranking. This second set was chosen so the rules *can* say apply: 20 new real postings ([`holdout-2026-12-15b.json`](holdout-2026-12-15b.json)) picked **by title and location only, without any score**: 16 mid-level developer titles (no senior/staff/lead/manager words) in Vancouver/BC or remote-in-Canada, plus 4 other roles. Seed 2026121516, at most 4 per company, 12 companies (Render, Mercury, Brex, Instacart, Ramp, Mozilla, Kabam, Asana, D2L, Chainguard, Neo Financial, Grafana Labs). None of the postings are in the earlier sets.

**These are rule labels, not the owner's judgement.** A separate labeller applied only the written rules in [`ranking-eval.md`](../ranking-eval.md) (default profile, *open to senior roles* off, as the rules are written), without seeing the scorer code or any score. The labels ([`holdout-2026-12-15b-rule-labels.json`](holdout-2026-12-15b-rule-labels.json)) were committed before scoring (650ba2a), and the scorer was run once, unchanged (main at 023d42c, which includes the citizenship fix).

Labels: **8 apply, 12 skip.** The labeller marked **10 of 20 as uncertain**: a different reasonable reading of a rule (mostly R1, how to count skills in "e.g." or "X or Y" lists, and whether a posting that names no skills passes) would flip them. Treat the numbers below as having wide error bars.

| | *Open to senior roles* off (matches the rules) | Shipped default (on) |
|---|---:|---:|
| AUC | **0.90** (85 of 96 pairs in order, 2 ties) | 0.83 (79 of 96, 2 ties) |
| Accuracy at 65 | 0.75 (15/20) | 0.70 (14/20) |
| All-skip baseline | 0.60 (12/20) | 0.60 (12/20) |
| P@5 | 1.00 (5/5) | 1.00 (5/5) |
| P@8 | 0.75 (6/8) | 0.75 (6/8) |
| AUC on the 10 certain labels only (3 apply / 7 skip) | 1.00 | 1.00 |

Where the scorer and the rules disagree (setting off):
- Scored 65 or more but labelled skip: #8 Kabam Software Engineer (Systems) 74, #4 Mozilla iOS 71, #14 D2L Software Developer 68, #17 Instacart SE II Ads 65. Three of the four are uncertain labels that hinge on how skills are counted; #4 is certain (it asks only for Swift, which the profile lacks), so the scorer is too generous to a single-language mobile role.
- Labelled apply but scored under 65: #9 Neo Technical Product Manager 32. The scorer flags it as another role; the rules have no "is this a development role" test, so the labeller passed it literally (marked uncertain).
- With the shipped default, #1 Ramp Frontend rises to 78: its 5-year minimum is "preferred", and the default lets a years gap through.

Limits: n = 20, one fetch day, one labeller, half the labels uncertain. Rule labels check the scorer against its own written rules on unseen postings; they say nothing about what a real job seeker would pick. A useful follow-up is to make R1 explicit about "e.g." / "or" lists and roles that name no skills, then relabel.

**Update 2026-12-16 (role gate, made after seeing this set):** titles outside software development are now capped at 20 on top of the blocker. On this set that moves #9 Technical Product Manager (labelled apply) from 32 to 20 and #18 Senior Analytics Engineer (skip) from 25 to 20 with the shipped default. Setting off: AUC 0.90 → 0.89 (84 of 96 pairs, 2 ties). Shipped default: AUC 0.83 → 0.83 (78 of 96, 3 ties; was 79, 2 ties). Accuracy at 65, P@5 and P@8 do not change. Because the rule was added after this set was scored, this set is no longer untuned for it.
