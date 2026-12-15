# Holdout, rule labels, untuned (2026-12-15)

20 new real postings fetched on 2026-12-15 ([`holdout-2026-12-15.json`](holdout-2026-12-15.json)), none of them in the 2026-12-14 set. The boards in `data/companies.json` returned no new developer postings that day, so all 20 come from the public Greenhouse/Ashby boards of 7 other companies with Canada-remote roles (Dropbox, Mozilla, Hopper, Ramp, Twilio, Grafana Labs, Neo Financial), picked for a mix of role types with seed 2026121515 and without looking at any score.

**These are rule labels, not the owner's judgement.** A separate labeller applied only the written rules in [`ranking-eval.md`](../ranking-eval.md) (default profile, *open to senior roles* off, as the rules are written), without seeing the scorer code or any score. The labels ([`holdout-2026-12-15-rule-labels.json`](holdout-2026-12-15-rule-labels.json)) were committed before the postings were scored, and the scorer was not changed after.

Result of labelling: **0 apply, 20 skip.** Most postings are senior, staff or principal roles, which rule R3 skips. Two (#5, #17) were marked uncertain: a different reading of the skill rule (R1) would make them apply.

Because every label is skip, AUC and precision cannot be measured on this set. What it does measure is how many skips the scorer would wrongly put at or above 65:

| Scorer setting | Scored 65 or more (should be 0) | Accuracy at 65 |
|---|---:|---:|
| *Open to senior roles* off (matches the rules) | 2 of 20: #5 Technical Consultant, Workday (71), #15 FDE & AI Platform Engineering Manager (65) | 0.90 (18/20) |
| *Open to senior roles* on (shipped default) | 4 of 20: #4 Senior Technical Account Manager (68), #5 (71), #15 (65), #16 Senior Engineering Manager (70) | 0.80 (16/20) |

Notes:
- #5 is one of the two uncertain labels, so its miss depends on how R1 is read. #15 sits exactly on the line (65): the rules skip it for 5+ years and 1 of 4 skills; the scorer reads its years from the people-management line (2 years).
- With the shipped default, two senior titles pass because that setting deliberately lets senior roles through; the rules were written for the other setting, so those two are expected disagreements, not new bugs.
- #13: the scorer applies the citizenship blocker, while the labeller read "Canadian citizen, Permanent Resident or have a valid work permit" as passing R6. The label is skip either way (R3), but the blocker reading looks too strict and is worth a fix. Fixed on 2026-12-15 after this result: a sentence that also accepts a work permit or "authorized/eligible to work in Canada" no longer triggers the blocker. #13 now scores 30 instead of 0 with either setting (staff blocker only); no other posting changed, so the table above is unchanged.
- n = 20, one fetch day, one labeller. Rule labels check the scorer against its own written rules on unseen postings; they say nothing about what a real job seeker would pick.

**Update 2026-12-16 (role gate, made after seeing this set):** titles outside software development are now capped at 20 on top of the blocker. With the shipped default, #1 Financial Reporting & Technical Accounting Sr Analyst drops from 30 to 20 and #3 Senior Data Scientist from 21 to 20; with the setting off nothing changes. All labels are skip and no score crosses 65, so the table above is unchanged.
