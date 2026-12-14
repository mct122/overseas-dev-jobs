# Overseas Dev Jobs

[![CI](https://github.com/mct122/overseas-dev-jobs/actions/workflows/ci.yml/badge.svg)](https://github.com/mct122/overseas-dev-jobs/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[English](README.md) · **日本語** · **デモ: [overseas-dev-jobs.vercel.app](https://overseas-dev-jobs.vercel.app)**（架空の求人、キー不要）

バンクーバーでの就職のために自分用に作っている求人検索ツールです。バンクーバーのIT企業が公開している求人ボードからカナダのエンジニア求人を無料で集め（Adzuna は任意）、職務経歴と照らして根拠の見えるマッチ度で並べ、BC州の公的データと比べた年収相場を出し、応募状況を管理します。APIキーを設定すると、Claude が求人ごとに英語か日本語で要約します。

![求人画面](docs/screenshot-jobs-ja.png)

## 作った理由

第二言語で1日30件の求人を読むのは時間がかかり、その多くは合いません（シニア限定、米国のみ、使わない技術）。求人ごとに「自分に合うか、何が足りないか、BC州として普通の給与か」が1画面で分かるようにしたかったのが出発点です。

## できること

- **ランキング表示**: 0〜100のマッチ度。4つの内訳を詳細画面に表示します（[スコアの仕組み](#スコアの仕組み)）。就労許可の条件、自分より上・下の職位、相場より低い給与、既知のスキルが無い求人には警告を出します。
- **一致スキルと不足スキル**: 別名と含意（Next.js → React、AWS Bedrock → AWS・LLMs）に対応した約50スキルの辞書で判定。
- **年収チェック**: 求人の給与幅を、同じ NOC 2021 職種の25〜75パーセンタイルと比較。データはカナダ政府 Job Bank のオープンデータ（BC州で20件以上ならBC州、未満はカナダ全体）。元の求人件数を常に表示し、30件未満なら「参考値」と明示します。Job Bank には職位の情報がないため、職位別には絞れません。
- **要約と適合度の分析**: `ANTHROPIC_API_KEY` があれば Claude が要約・必須条件・合う点・足りない点・面接で聞くことを構造化して返します。求人本文はデータとして渡し、指示としては扱いません。キーが無いときはルールベースの分析を表示し、どこにも送信しません。
- **求人を貼ってチェック**: LinkedIn や Indeed などの求人本文を貼り付けると、同じマッチ度・スキル・年収チェックを表示。どこにも送信しません。
- **応募トラッカー**（保存 → 応募 → 面接 → 内定／不採用）とメモ。ブラウザ内に保存。
- **応募したい？**: 求人に「応募したい」「応募しない」を付けると、プロフィール画面に「応募したい求人がしない求人より上に来ている割合」と、順番を間違えた組が出ます。並び順を自分の判断で検証できます。
- **プロフィール編集**: スキル、経験年数、リモート希望、応募する最低年収（任意）。既定のプロフィールは職務経歴書に書いてある内容だけを使っています。
- **English / 日本語** 切替（ブラウザごとに記憶）。スマホ対応。

## スコアの仕組み

すべて [`lib/match.ts`](lib/match.ts) にあり、APIを使わずブラウザで計算します。

| 項目 | 点 | 計算 |
|---|---:|---|
| スキル | 55 | 求人に書かれたスキルのうち自分が持つ割合（Next.js → React などの含意込み）。スキルが1〜2個しか書かれていない求人は、1つの一致で点が振れすぎないよう中央に寄せます。 |
| 勤務地 | 15 | メトロバンクーバー15、カナダ国内リモート13（リモート不可なら6）、その他のハイブリッド5、その他2。 |
| 職位 | 15 | タイトルからジュニア／ミドル／シニアを判定し、経験年数から出した自分のレベルと比較。同じ15、1つ上8、1つ下3、2つ離れて0。さらに求める年数が自分より多い分、1年につき3点減点。 |
| 給与 | 15 | 最低年収を設定していればそれと比較（全額上15、一部8、全額下0）。なければ Job Bank の中央値と比較（中央値以上15、25パーセンタイル〜中央値9、それ未満2）。給与の記載なし8。 |
| 日本語 | +5 | 求人が日本語を評価し、プロフィールが日本語を話す場合。合計は100が上限。 |

既定のプロフィール（経験3年＝ミドル）では、架空の「Forward Deployed Engineer」が92点、「Junior Developer (Co-op)」が70点です。スキルは同程度でも、職位と給与で差がつきます。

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
| 単体テスト（スコア、スキル、年収、求人ソース、キャッシュ、貼り付け、応募したい？、分析、多言語、トラッカー） | 113 | Vitest |
| 結合テスト（API ルート、キャッシュと Adzuna 上限を含むライブ検索。通信と Anthropic SDK は偽装） | 13 | Vitest |
| 総合テスト / E2E（Chrome で本番ビルド: 操作の流れ、貼り付けチェック、並び検証、スマホ表示、アクセシビリティ、エラー表示、外部通信なし） | 15 | Playwright |

`lib/` と `app/api/` の行カバレッジ 99.3%、分岐カバレッジ 93.2%（90% / 80% を下回ると CI が失敗）。

```bash
npm run lint && npm run typecheck
npm run test:coverage
DEMO_MODE=true npm run build && npm run test:e2e
```

## 構成

```
app/            Next.js App Router のページと API（/api/jobs, /api/analyze, /api/config）と /check
components/     求人一覧、求人詳細、貼り付けチェック、トラッカー、プロフィール、外枠
lib/            match.ts, skills.ts, salary.ts, preferences.ts, analyze.ts, cache.ts, paste.ts, sources/（boards, adzuna）, 多言語
data/           companies.json, demo-jobs.json（架空）, salary-benchmarks.json（Job Bank から作成）
scripts/        Job Bank → 年収相場
tests/          unit/, e2e/
```

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Anthropic SDK（Zod による構造化出力）· Vitest · Playwright · GitHub Actions

## デザイン

ポートフォリオのアプリは、同じテンプレートに見えないよう、あえて1つずつ別のデザインにしています。このアプリは「Paper」です。オフホワイトの背景にコバルトブルー1色、本文は Inter Tight、数字は DM Mono。求人を長時間ながめても疲れず読みやすいように、3案の中から選びました。

## AIとの作り方

Claude Code と作りました。プロダクトの判断と結果の評価は私が持ち、Claude がそれをコードとテストにしました。

- **スコープ:** 解く課題（自分のバンクーバー移住）、対象（バンクーバーとカナダ国内リモートのエンジニア職）、4つの画面（ランキング、求人詳細、プロフィール、応募管理）と、他サイトの求人を貼り付けて判定するページを決めました。
- **スコアの設計:** 「合う」の定義と配点を決めました。スキル55・勤務地15・職位15・給与15、日本語で+5。職位と給与は、ジュニアのCo-op求人がシニアのFDE求人とほぼ同じ点になったのを見て追加しました。
- **データの選択:** 企業の公開求人ボードと Job Bank のオープンデータ、Adzuna は任意、スクレイピングはしない、無料枠のみ（Adzuna の無料枠は月25回なので、アプリが回数を数える）、公開リポジトリに個人情報を載せない。
- **検証:** 変更のたびに CI で lint・型検査・単体113件・結合13件・ブラウザ15件のテストを通すことを条件にしています（行カバレッジ99.3%、分岐93.2%。詳細は [docs/TEST_REPORT.ja.md](docs/TEST_REPORT.ja.md)）。各バージョンは英語・日本語のデモビルドでも動かし、docs/ のスクリーンショットはそこから撮り直しています。さらに別の辛口レビューを通し、スコア差・年収の参考値表示・「応募したい？」での並び検証はそのレビューを受けて加えたものです。
- **Claude の担当:** Next.js のコード、テスト計画と141件のテスト、CI の設定、ドキュメントの下書き。

## ケーススタディ

まだ書いていません。自分の就職活動で十分に使ってから、正直な数字で書きます。これから測るのは、1日に読んだ求人数、応募数、1件あたりの判断時間、自分の「応募したい／しない」に対する並び検証の割合です。

## ライセンス

[MIT](LICENSE)
