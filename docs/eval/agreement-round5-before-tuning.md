# Owner label agreement

Source: `docs/eval/real-labels-2026-12-14.json` · scored with the current scorer on 2026-12-14 · 20 postings (6 apply, 14 skip)

| Metric | Value |
|---|---:|
| AUC (score vs. apply label, ties count half) | 0.48 |
| Pairwise agreement (apply scored strictly above skip) | 0.43 (36/84, 9 tied) |
| Precision@5 | 0.40 |
| Precision@6 | 0.33 |
| Accuracy at 65 | 0.70 (14/20) |

## Misclassified at 65 (6)

| Posting | Label | Score | Breakdown |
|---|---|---:|---|
| ashby-procurify-5f6c4353-73aa-4e0a-a2e9-eeaa7a806a1c: Engineering Manager, AI Engineering | apply | 8 | skills 27, location 13, level 0, pay 8; blockers: yearsGap (-40) |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | apply | 0 | skills 20, location 13, level 2, pay 8; blockers: aboveLevel, yearsGap (-80) |
| ashby-trulioo-775fe1fa-c4a9-455b-9b3b-5bde05b8328e: Data Analyst, Revenue & Margin | skip | 84 | skills 46, location 15, level 15, pay 8 |
| greenhouse-unbounce-5507856008: Payroll & Accounting Specialist (AI First) | skip | 66 | skills 30, location 13, level 15, pay 8 |
| ashby-wealthsimple-e9261541-3693-42f6-a3cf-8c6ce0317f0b: Senior Software Developer, Agentic Acceleration | apply | 0 | skills 38, location 13, level 0, pay 8; blockers: aboveLevel, yearsGap (-80) |
| greenhouse-later-8917544002: Senior AI Automation Engineer | apply | 24 | skills 33, location 15, level 8, pay 8; blockers: aboveLevel (-40) |

## Wrongly ordered pairs (48)

| Apply posting | Score | Skip posting | Score |
|---|---:|---|---:|
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | 0 | ashby-trulioo-775fe1fa-c4a9-455b-9b3b-5bde05b8328e: Data Analyst, Revenue & Margin | 84 |
| ashby-wealthsimple-e9261541-3693-42f6-a3cf-8c6ce0317f0b: Senior Software Developer, Agentic Acceleration | 0 | ashby-trulioo-775fe1fa-c4a9-455b-9b3b-5bde05b8328e: Data Analyst, Revenue & Margin | 84 |
| ashby-procurify-5f6c4353-73aa-4e0a-a2e9-eeaa7a806a1c: Engineering Manager, AI Engineering | 8 | ashby-trulioo-775fe1fa-c4a9-455b-9b3b-5bde05b8328e: Data Analyst, Revenue & Margin | 84 |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | 0 | greenhouse-unbounce-5507856008: Payroll & Accounting Specialist (AI First) | 66 |
| ashby-wealthsimple-e9261541-3693-42f6-a3cf-8c6ce0317f0b: Senior Software Developer, Agentic Acceleration | 0 | greenhouse-unbounce-5507856008: Payroll & Accounting Specialist (AI First) | 66 |
| greenhouse-later-8917544002: Senior AI Automation Engineer | 24 | ashby-trulioo-775fe1fa-c4a9-455b-9b3b-5bde05b8328e: Data Analyst, Revenue & Margin | 84 |
| ashby-procurify-5f6c4353-73aa-4e0a-a2e9-eeaa7a806a1c: Engineering Manager, AI Engineering | 8 | greenhouse-unbounce-5507856008: Payroll & Accounting Specialist (AI First) | 66 |
| greenhouse-later-8917544002: Senior AI Automation Engineer | 24 | greenhouse-unbounce-5507856008: Payroll & Accounting Specialist (AI First) | 66 |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | 0 | greenhouse-abcellera-8017344003: QA for QC Specialist (15-month contract) | 36 |
| ashby-wealthsimple-e9261541-3693-42f6-a3cf-8c6ce0317f0b: Senior Software Developer, Agentic Acceleration | 0 | greenhouse-abcellera-8017344003: QA for QC Specialist (15-month contract) | 36 |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | 0 | greenhouse-unbounce-5494798008: Security & Compliance Lead | 33 |
| ashby-wealthsimple-e9261541-3693-42f6-a3cf-8c6ce0317f0b: Senior Software Developer, Agentic Acceleration | 0 | greenhouse-unbounce-5494798008: Security & Compliance Lead | 33 |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | 0 | ashby-wealthsimple-5ad17d9a-fb95-4978-a26f-8382e5a4a892: Senior Data Scientist, Banking Data | 30 |
| ashby-wealthsimple-e9261541-3693-42f6-a3cf-8c6ce0317f0b: Senior Software Developer, Agentic Acceleration | 0 | ashby-wealthsimple-5ad17d9a-fb95-4978-a26f-8382e5a4a892: Senior Data Scientist, Banking Data | 30 |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | 0 | ashby-wealthsimple-b6df1708-ebd6-4699-a31e-c6a1f346b0d1: Senior Product Manager, Clients & Accounts | 29 |
| ashby-wealthsimple-e9261541-3693-42f6-a3cf-8c6ce0317f0b: Senior Software Developer, Agentic Acceleration | 0 | ashby-wealthsimple-b6df1708-ebd6-4699-a31e-c6a1f346b0d1: Senior Product Manager, Clients & Accounts | 29 |
| ashby-procurify-5f6c4353-73aa-4e0a-a2e9-eeaa7a806a1c: Engineering Manager, AI Engineering | 8 | greenhouse-abcellera-8017344003: QA for QC Specialist (15-month contract) | 36 |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | 0 | ashby-wealthsimple-1c468e02-4abf-452a-8952-aa5082b7157a: Senior Security Incident Response Developer | 28 |
| ashby-wealthsimple-e9261541-3693-42f6-a3cf-8c6ce0317f0b: Senior Software Developer, Agentic Acceleration | 0 | ashby-wealthsimple-1c468e02-4abf-452a-8952-aa5082b7157a: Senior Security Incident Response Developer | 28 |
| ashby-procurify-5f6c4353-73aa-4e0a-a2e9-eeaa7a806a1c: Engineering Manager, AI Engineering | 8 | greenhouse-unbounce-5494798008: Security & Compliance Lead | 33 |

28 more not listed.

## All postings

| Posting | Label | Interest | Score | Breakdown |
|---|---|---:|---:|---|
| ashby-trulioo-775fe1fa-c4a9-455b-9b3b-5bde05b8328e: Data Analyst, Revenue & Margin | skip |  | 84 | skills 46, location 15, level 15, pay 8 |
| ashby-trulioo-835506e4-f3af-4309-97c3-73968bb0139e: Intermediate Software Engineer (Agentic AI Verification) | apply |  | 79 | skills 41, location 15, level 15, pay 8 |
| ashby-procurify-e6871697-5416-40dd-94ef-9bcb7957e484: Solutions Consultant | apply |  | 66 | skills 30, location 13, level 15, pay 8 |
| greenhouse-unbounce-5507856008: Payroll & Accounting Specialist (AI First) | skip |  | 66 | skills 30, location 13, level 15, pay 8 |
| greenhouse-abcellera-8017344003: QA for QC Specialist (15-month contract) | skip |  | 36 | skills 44, location 15, level 9, pay 8; blockers: yearsGap (-40) |
| greenhouse-unbounce-5494798008: Security & Compliance Lead | skip |  | 33 | skills 44, location 13, level 8, pay 8; blockers: aboveLevel (-40) |
| ashby-wealthsimple-5ad17d9a-fb95-4978-a26f-8382e5a4a892: Senior Data Scientist, Banking Data | skip |  | 30 | skills 41, location 13, level 8, pay 8; blockers: aboveLevel (-40) |
| ashby-wealthsimple-b6df1708-ebd6-4699-a31e-c6a1f346b0d1: Senior Product Manager, Clients & Accounts | skip |  | 29 | skills 40, location 13, level 8, pay 8; blockers: aboveLevel (-40) |
| ashby-wealthsimple-1c468e02-4abf-452a-8952-aa5082b7157a: Senior Security Incident Response Developer | skip |  | 28 | skills 39, location 13, level 8, pay 8; blockers: aboveLevel (-40) |
| greenhouse-later-8917544002: Senior AI Automation Engineer | apply |  | 24 | skills 33, location 15, level 8, pay 8; blockers: aboveLevel (-40) |
| greenhouse-unbounce-5505542008: Accounting Manager, Automation (AI First) | skip |  | 20 | skills 33, location 13, level 6, pay 8; blockers: yearsGap (-40) |
| ashby-wealthsimple-98e565b5-9043-45c0-9d4d-89e1b62fb895: Senior Security Developer, Cloud Security | skip |  | 18 | skills 29, location 13, level 8, pay 8; blockers: aboveLevel (-40) |
| ashby-klue-794e42f3-8995-4506-88f2-b1e4646049fd: Senior Engineering Manager, Platform, Integrations & Software Factory | skip |  | 11 | skills 20, location 15, level 8, pay 8; blockers: aboveLevel (-40) |
| ashby-procurify-5f6c4353-73aa-4e0a-a2e9-eeaa7a806a1c: Engineering Manager, AI Engineering | apply |  | 8 | skills 27, location 13, level 0, pay 8; blockers: yearsGap (-40) |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | apply |  | 0 | skills 20, location 13, level 2, pay 8; blockers: aboveLevel, yearsGap (-80) |
| ashby-thinkific-27fb2023-5f75-4291-b916-3e53947a0def: Senior Product Manager (Acquire and Monetize) | skip |  | 0 | skills 35, location 13, level 0, pay 8; blockers: aboveLevel, yearsGap (-80) |
| ashby-wealthsimple-6f8ab2cd-3426-4e9e-bc53-2b5534a29601: Sr Analytics Developer, Finance, Brokerage & Market Risk | skip |  | 0 | skills 50, location 13, level 2, pay 8; blockers: aboveLevel, yearsGap (-80) |
| ashby-wealthsimple-e9261541-3693-42f6-a3cf-8c6ce0317f0b: Senior Software Developer, Agentic Acceleration | apply |  | 0 | skills 38, location 13, level 0, pay 8; blockers: aboveLevel, yearsGap (-80) |
| greenhouse-abcellera-7751915003: Senior Systems Engineer | skip |  | 0 | skills 39, location 15, level 0, pay 8; blockers: aboveLevel, yearsGap (-80) |
| greenhouse-later-8750809002: Staff Engineer (Platform) | skip |  | 0 | skills 30, location 15, level 0, pay 8; blockers: aboveLevel, yearsGap (-80) |
