# Owner label agreement

Source: `docs/eval/real-labels-2026-12-14.json` · scores shown at labelling time · 20 postings (6 apply, 14 skip)

| Metric | Value |
|---|---:|
| AUC (score vs. apply label, ties count half) | 0.35 |
| Pairwise agreement (apply scored strictly above skip) | 0.35 (29/84, 1 tied) |
| Precision@5 | 0.20 |
| Precision@6 | 0.17 |
| Accuracy at 65 | 0.40 (8/20) |

## Misclassified at 65 (12)

| Posting | Label | Score | Breakdown |
|---|---|---:|---|
| ashby-procurify-5f6c4353-73aa-4e0a-a2e9-eeaa7a806a1c: Engineering Manager, AI Engineering | apply | 48 | labelling-time score (no breakdown) |
| ashby-wealthsimple-1c468e02-4abf-452a-8952-aa5082b7157a: Senior Security Incident Response Developer | skip | 68 | labelling-time score (no breakdown) |
| ashby-wealthsimple-b6df1708-ebd6-4699-a31e-c6a1f346b0d1: Senior Product Manager, Clients & Accounts | skip | 69 | labelling-time score (no breakdown) |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | apply | 43 | labelling-time score (no breakdown) |
| greenhouse-unbounce-5494798008: Security & Compliance Lead | skip | 73 | labelling-time score (no breakdown) |
| ashby-trulioo-775fe1fa-c4a9-455b-9b3b-5bde05b8328e: Data Analyst, Revenue & Margin | skip | 84 | labelling-time score (no breakdown) |
| ashby-wealthsimple-5ad17d9a-fb95-4978-a26f-8382e5a4a892: Senior Data Scientist, Banking Data | skip | 70 | labelling-time score (no breakdown) |
| greenhouse-unbounce-5507856008: Payroll & Accounting Specialist (AI First) | skip | 66 | labelling-time score (no breakdown) |
| ashby-wealthsimple-e9261541-3693-42f6-a3cf-8c6ce0317f0b: Senior Software Developer, Agentic Acceleration | apply | 59 | labelling-time score (no breakdown) |
| greenhouse-abcellera-8017344003: QA for QC Specialist (15-month contract) | skip | 76 | labelling-time score (no breakdown) |
| ashby-wealthsimple-6f8ab2cd-3426-4e9e-bc53-2b5534a29601: Sr Analytics Developer, Finance, Brokerage & Market Risk | skip | 73 | labelling-time score (no breakdown) |
| greenhouse-later-8917544002: Senior AI Automation Engineer | apply | 64 | labelling-time score (no breakdown) |

## Wrongly ordered pairs (55)

| Apply posting | Score | Skip posting | Score |
|---|---:|---|---:|
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | 43 | ashby-trulioo-775fe1fa-c4a9-455b-9b3b-5bde05b8328e: Data Analyst, Revenue & Margin | 84 |
| ashby-procurify-5f6c4353-73aa-4e0a-a2e9-eeaa7a806a1c: Engineering Manager, AI Engineering | 48 | ashby-trulioo-775fe1fa-c4a9-455b-9b3b-5bde05b8328e: Data Analyst, Revenue & Margin | 84 |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | 43 | greenhouse-abcellera-8017344003: QA for QC Specialist (15-month contract) | 76 |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | 43 | ashby-wealthsimple-6f8ab2cd-3426-4e9e-bc53-2b5534a29601: Sr Analytics Developer, Finance, Brokerage & Market Risk | 73 |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | 43 | greenhouse-unbounce-5494798008: Security & Compliance Lead | 73 |
| ashby-procurify-5f6c4353-73aa-4e0a-a2e9-eeaa7a806a1c: Engineering Manager, AI Engineering | 48 | greenhouse-abcellera-8017344003: QA for QC Specialist (15-month contract) | 76 |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | 43 | ashby-wealthsimple-5ad17d9a-fb95-4978-a26f-8382e5a4a892: Senior Data Scientist, Banking Data | 70 |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | 43 | ashby-wealthsimple-b6df1708-ebd6-4699-a31e-c6a1f346b0d1: Senior Product Manager, Clients & Accounts | 69 |
| ashby-procurify-5f6c4353-73aa-4e0a-a2e9-eeaa7a806a1c: Engineering Manager, AI Engineering | 48 | ashby-wealthsimple-6f8ab2cd-3426-4e9e-bc53-2b5534a29601: Sr Analytics Developer, Finance, Brokerage & Market Risk | 73 |
| ashby-procurify-5f6c4353-73aa-4e0a-a2e9-eeaa7a806a1c: Engineering Manager, AI Engineering | 48 | greenhouse-unbounce-5494798008: Security & Compliance Lead | 73 |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | 43 | ashby-wealthsimple-1c468e02-4abf-452a-8952-aa5082b7157a: Senior Security Incident Response Developer | 68 |
| ashby-wealthsimple-e9261541-3693-42f6-a3cf-8c6ce0317f0b: Senior Software Developer, Agentic Acceleration | 59 | ashby-trulioo-775fe1fa-c4a9-455b-9b3b-5bde05b8328e: Data Analyst, Revenue & Margin | 84 |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | 43 | greenhouse-unbounce-5507856008: Payroll & Accounting Specialist (AI First) | 66 |
| ashby-procurify-5f6c4353-73aa-4e0a-a2e9-eeaa7a806a1c: Engineering Manager, AI Engineering | 48 | ashby-wealthsimple-5ad17d9a-fb95-4978-a26f-8382e5a4a892: Senior Data Scientist, Banking Data | 70 |
| ashby-procurify-5f6c4353-73aa-4e0a-a2e9-eeaa7a806a1c: Engineering Manager, AI Engineering | 48 | ashby-wealthsimple-b6df1708-ebd6-4699-a31e-c6a1f346b0d1: Senior Product Manager, Clients & Accounts | 69 |
| ashby-procurify-5f6c4353-73aa-4e0a-a2e9-eeaa7a806a1c: Engineering Manager, AI Engineering | 48 | ashby-wealthsimple-1c468e02-4abf-452a-8952-aa5082b7157a: Senior Security Incident Response Developer | 68 |
| greenhouse-later-8917544002: Senior AI Automation Engineer | 64 | ashby-trulioo-775fe1fa-c4a9-455b-9b3b-5bde05b8328e: Data Analyst, Revenue & Margin | 84 |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | 43 | greenhouse-abcellera-7751915003: Senior Systems Engineer | 62 |
| ashby-procurify-5f6c4353-73aa-4e0a-a2e9-eeaa7a806a1c: Engineering Manager, AI Engineering | 48 | greenhouse-unbounce-5507856008: Payroll & Accounting Specialist (AI First) | 66 |
| ashby-procurify-e6871697-5416-40dd-94ef-9bcb7957e484: Solutions Consultant | 66 | ashby-trulioo-775fe1fa-c4a9-455b-9b3b-5bde05b8328e: Data Analyst, Revenue & Margin | 84 |

35 more not listed.

## All postings

| Posting | Label | Interest | Score | Breakdown |
|---|---|---:|---:|---|
| ashby-trulioo-775fe1fa-c4a9-455b-9b3b-5bde05b8328e: Data Analyst, Revenue & Margin | skip |  | 84 | labelling-time score (no breakdown) |
| ashby-trulioo-835506e4-f3af-4309-97c3-73968bb0139e: Intermediate Software Engineer (Agentic AI Verification) | apply |  | 79 | labelling-time score (no breakdown) |
| greenhouse-abcellera-8017344003: QA for QC Specialist (15-month contract) | skip |  | 76 | labelling-time score (no breakdown) |
| ashby-wealthsimple-6f8ab2cd-3426-4e9e-bc53-2b5534a29601: Sr Analytics Developer, Finance, Brokerage & Market Risk | skip |  | 73 | labelling-time score (no breakdown) |
| greenhouse-unbounce-5494798008: Security & Compliance Lead | skip |  | 73 | labelling-time score (no breakdown) |
| ashby-wealthsimple-5ad17d9a-fb95-4978-a26f-8382e5a4a892: Senior Data Scientist, Banking Data | skip |  | 70 | labelling-time score (no breakdown) |
| ashby-wealthsimple-b6df1708-ebd6-4699-a31e-c6a1f346b0d1: Senior Product Manager, Clients & Accounts | skip |  | 69 | labelling-time score (no breakdown) |
| ashby-wealthsimple-1c468e02-4abf-452a-8952-aa5082b7157a: Senior Security Incident Response Developer | skip |  | 68 | labelling-time score (no breakdown) |
| ashby-procurify-e6871697-5416-40dd-94ef-9bcb7957e484: Solutions Consultant | apply |  | 66 | labelling-time score (no breakdown) |
| greenhouse-unbounce-5507856008: Payroll & Accounting Specialist (AI First) | skip |  | 66 | labelling-time score (no breakdown) |
| greenhouse-later-8917544002: Senior AI Automation Engineer | apply |  | 64 | labelling-time score (no breakdown) |
| greenhouse-abcellera-7751915003: Senior Systems Engineer | skip |  | 62 | labelling-time score (no breakdown) |
| greenhouse-unbounce-5505542008: Accounting Manager, Automation (AI First) | skip |  | 60 | labelling-time score (no breakdown) |
| ashby-wealthsimple-e9261541-3693-42f6-a3cf-8c6ce0317f0b: Senior Software Developer, Agentic Acceleration | apply |  | 59 | labelling-time score (no breakdown) |
| ashby-wealthsimple-98e565b5-9043-45c0-9d4d-89e1b62fb895: Senior Security Developer, Cloud Security | skip |  | 58 | labelling-time score (no breakdown) |
| ashby-thinkific-27fb2023-5f75-4291-b916-3e53947a0def: Senior Product Manager (Acquire and Monetize) | skip |  | 56 | labelling-time score (no breakdown) |
| greenhouse-later-8750809002: Staff Engineer (Platform) | skip |  | 53 | labelling-time score (no breakdown) |
| ashby-klue-794e42f3-8995-4506-88f2-b1e4646049fd: Senior Engineering Manager, Platform, Integrations & Software Factory | skip |  | 51 | labelling-time score (no breakdown) |
| ashby-procurify-5f6c4353-73aa-4e0a-a2e9-eeaa7a806a1c: Engineering Manager, AI Engineering | apply |  | 48 | labelling-time score (no breakdown) |
| ashby-procurify-fc0bb55c-22bc-4c9a-b9d2-5e8ef9f48389: Senior Full Stack Engineer | apply |  | 43 | labelling-time score (no breakdown) |
