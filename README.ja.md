# Overseas Dev Jobs

[![CI](https://github.com/mct122/overseas-dev-jobs/actions/workflows/ci.yml/badge.svg)](https://github.com/mct122/overseas-dev-jobs/actions/workflows/ci.yml)
![Tests](https://img.shields.io/badge/tests-126%20passing-c6ff00)
![Coverage](https://img.shields.io/badge/coverage-99.2%25%20lines-c6ff00)
![Next.js](https://img.shields.io/badge/Next.js-16.5-black)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[English](README.md) · **日本語**

バンクーバーでの就職のために自分用に作っている求人検索ツールです。バンクーバーのIT企業が公開している求人ボードからカナダのエンジニア求人を無料で集め（Adzuna は任意）、職務経歴と照らして根拠の見えるマッチ度で並べ、BC州の公的データと比べた年収相場を出し、応募状況を管理します。APIキーを設定すると、Claude が求人ごとに英語か日本語で要約します。

![求人画面](docs/screenshot-jobs-ja.png)

## 作った理由

第二言語で1日30件の求人を読むのは時間がかかり、その多くは合いません（シニア限定、米国のみ、使わない技術）。求人ごとに「自分に合うか、何が足りないか、BC州として普通の給与か」が1画面で分かるようにしたかったのが出発点です。

## できること

- **ランキング表示**: 0〜100のマッチ度。内訳（スキル一致率、勤務地＝メトロバンクーバー／リモート、必要年数と自分の年数、日本語の加点）は詳細画面で確認できます。就労許可の条件、シニア職、既知のスキルが無い求人には警告を出します。
- **一致スキルと不足スキル**: 別名と含意（Next.js → React、AWS Bedrock → AWS・LLMs）に対応した約50スキルの辞書で判定。
- **年収チェック**: 求人の給与幅を、同じ NOC 2021 職種の25〜75パーセンタイルと比較。データはカナダ政府 Job Bank のオープンデータ（BC州で20件以上ならBC州、未満はカナダ全体）。
- **要約と適合度の分析**: `ANTHROPIC_API_KEY` があれば Claude が要約・必須条件・合う点・足りない点・面接で聞くことを構造化して返します。求人本文はデータとして渡し、指示としては扱いません。キーが無いときはルールベースの分析を表示し、どこにも送信しません。
- **求人を貼ってチェック**: LinkedIn や Indeed などの求人本文を貼り付けると、同じマッチ度・スキル・年収チェックを表示。どこにも送信しません。
- **応募トラッカー**（保存 → 応募 → 面接 → 内定／不採用）とメモ。ブラウザ内に保存。
- **プロフィール編集**: スキル、経験年数、リモート希望。既定のプロフィールは職務経歴書に書いてある内容だけを使っています。
- **English / 日本語** 切替（ブラウザごとに記憶）。スマホ対応。

## データの出どころと規約

| ソース | 用途 | 規約 |
|---|---|---|
| 企業の求人ボード（[Greenhouse](https://developers.greenhouse.io/job-board.html)、[Lever](https://github.com/lever/postings-api)、[Ashby](https://developers.ashbyhq.com/docs/public-job-posting-api)） | バンクーバーのIT企業11社の最新求人（`data/companies.json`） | 各社が自社の採用ページ用に公開している API。無料・キー不要。カナダのソフトウェア職だけを残します。 |
| [Adzuna API](https://developer.adzuna.com/)（任意） | カナダ全体の求人を追加 | 無料アカウントは月25回まで、有料プランは月£8から（2026年12月確認）。規約どおり全画面に adzuna.ca への「Adzuna」リンクを表示。キーはサーバー側だけで使用。 |
| [Job Bank オープンデータ](https://open.canada.ca/data/en/dataset/ea639e28-c0fc-48bf-b5dd-b8899bd43072) | NOC 2021 別の年収パーセンタイル（2026年11月分） | Open Government Licence – Canada。集計前に重複求人を除去。 |

スクレイピングは一切していません。

## 無料で動かすための工夫

- 取得した結果は24時間保存して使い回します（`JOBS_CACHE_HOURS`）。ページを開き直しても通信しません。**最新にする** ボタンを押したときだけ取り直します。
- Adzuna の呼び出し回数を月ごとに数え、`ADZUNA_MONTHLY_LIMIT`（無料枠の25回）で止めます。上限後は最後の Adzuna の結果を残したまま、企業の求人ボードだけ更新します。
- Claude は「Analyze with Claude」を押したときだけ、`ANTHROPIC_API_KEY` がある場合に限り呼び出します。
- 一覧の上に、取得時刻・保存データかどうか・Adzuna の残り回数を表示します。

## デモモード

`DEMO_MODE=true`（公開している Vercel デモ）では、**架空の**求人12件とルールベースの分析で動きます。求人ボード、Adzuna、Anthropic のどこにも通信しません（E2E テストで確認しています）。

## 動かし方

```bash
npm ci
cp .env.example .env.local   # 任意: キーが無くても動きます
npm run dev                  # http://localhost:3000
```

| 環境変数 | 効果 |
|---|---|
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | Adzuna の求人を追加（無料アカウントは月25回） |
| `ADZUNA_MONTHLY_LIMIT` | 月あたりの Adzuna 呼び出し上限。既定 `25` |
| `JOBS_CACHE_HOURS` | 取得結果を使い回す時間。既定 `24` |
| `JOBS_CACHE_DIR` | 保存先。既定 `.cache/`（Vercel では一時フォルダ） |
| `ANTHROPIC_API_KEY` | Claude による分析。「Analyze with Claude」を押したときだけ実行 |
| `ANTHROPIC_MODEL` | 既定は `claude-opus-5-5` |
| `DEMO_MODE=true` | 架空のデモデータで動かし、通信しない |

ほかの企業を追うときは `data/companies.json` にボードを追加します（`greenhouse`・`lever`・`ashby` のどれかと、採用ページURLにある識別子）。

新しい Job Bank のファイルで年収表を作り直すとき: `npm run salary:build -- path/to/file.csv "December 2026"`

## テスト

3つのレベルでテストし、計画書と結果報告書を残しています。

- **テスト計画書:** [docs/TEST_PLAN.ja.md](docs/TEST_PLAN.ja.md) · **結果報告書:** [docs/TEST_REPORT.ja.md](docs/TEST_REPORT.ja.md)

| レベル | 件数 | ツール |
|---|---:|---|
| 単体テスト（スコア、スキル、年収、求人ソース、キャッシュ、貼り付け、分析、多言語、トラッカー） | 99 | Vitest |
| 結合テスト（API ルート、キャッシュと Adzuna 上限を含むライブ検索。通信と Anthropic SDK は偽装） | 13 | Vitest |
| 総合テスト / E2E（Chrome で本番ビルド: 操作の流れ、貼り付けチェック、スマホ表示、アクセシビリティ、エラー表示、外部通信なし） | 14 | Playwright |

`lib/` と `app/api/` の行カバレッジ 99.2%、分岐カバレッジ 91.7%（90% / 80% を下回ると CI が失敗）。

```bash
npm run lint && npm run typecheck
npm run test:coverage
DEMO_MODE=true npm run build && npm run test:e2e
```

## 構成

```
app/            Next.js App Router のページと API（/api/jobs, /api/analyze, /api/config）と /check
components/     求人一覧、求人詳細、貼り付けチェック、トラッカー、プロフィール、外枠
lib/            match.ts, skills.ts, salary.ts, analyze.ts, cache.ts, paste.ts, sources/（boards, adzuna）, 多言語
data/           companies.json, demo-jobs.json（架空）, salary-benchmarks.json（Job Bank から作成）
scripts/        Job Bank → 年収相場
tests/          unit/, e2e/
```

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Anthropic SDK（Zod による構造化出力）· Vitest · Playwright · GitHub Actions

## ケーススタディ

自分の就職活動で実際に使った結果は、数字が揃ってからここに書きます。

## ライセンス

[MIT](LICENSE)
