# PORTAL

個人用のポータルアプリ。Googleログイン後、以下を見られる。画面は表示だけで、データの追加や変更は行わない。

下のメニュー（広い画面では上）は「今日」「読む」「リスト」「振り返り」の4つで、「今日」以外は上のタブで画面を切り替える（仕様は `specs/002-navigation-and-new/`）。

| # | メニュー | 画面 |
|---|---|---|
| 1 | 今日 | 今週の予定、新着、補充が近い消耗品 |
| 2 | 読む | ニュース、解説、アップデート |
| 3 | リスト | 欲しいもの、食事、お酒、読書 |
| 4 | 振り返り | 家計、使い方 |

「新着」は、この端末で前に見たあとに更新された「読む」と「振り返り」の画面を出す（解説は出さない）。見た記録は端末のブラウザに短い値だけを持ち、本文や金額は保存しない。

- 欲しいものリスト（非公開の life の `lists/wishlist.json` を表示。状態、欲しい理由、次にすること、候補の商品を出し、買った・やめたは切り替えて見る）
- 食事: 作ってみたい料理（非公開の life の `lists/recipes.json` を表示）
- お酒: 飲んだお酒の一覧と、その下の「飲みたい」欄、写真（非公開の life の `alcohols/records/` を表示。追加と修正は会話で行う）
- 読書（非公開の life の読書記録を表示。追加は会話で行う）
- アップデート状況（非公開の life の `docs/updates.json` を表示。追加は life の `docs/WORKFLOW.md` に従う）
- ニュース（Claudeの新情報の日本語まとめ。life の `news/` にある直近2週間分を表示。仕様は `specs/001-claude-code-news/` と `specs/009-news-from-life/`）
- 解説（図の入った説明のページ。非公開の life の `explainers/` を表示。追加と修正は会話で行う。仕様は `specs/008-explainers/`）
- 使い方の振り返り（非公開の life の `docs/insights.html` をそのまま表示。life の `insights-weekly` が週1回作り直す。スクリプトは動かさない）
- 今週の予定（Googleカレンダーを読み取り専用で表示）

欲しいものと料理の追加・変更は会話で伝え、life のファイルを書き換える。形式は life の `lists/README.md` にある。

画面はログインした本人のIDトークンを付けてCloud RunのAPI（`server/`）を呼び、APIが読み取り専用の鍵で life を読む。結果を5分間再利用するため、変更が画面に出るまで最大5分ほどかかる。「リスト」の4つの内容は、ログイン後の最初の画面を開いた時点で先に取得する。一度取得した内容は、画面を開き直すとすぐ表示し、裏で最新の内容に入れ替える。開いたままのアプリに戻ったときも、前の取得から5分以上たっていれば取り直す（読書を除く）。取得した内容は画面のメモリに置く。端末のブラウザに残すのは、「今日」の画面をすぐ出すための予定と消耗品だけで、ログアウトすると消す（仕様は `specs/004-instant-today/`）。

2026-12-29より前は、欲しいものと料理をFirestoreに保存していた。元のデータは残しているが、`firestore.rules` はブラウザからの読み書きをすべて拒否する。本番への反映は [server/README.md](server/README.md) の手順で別途行う。

全体の流れは [システム構成図](docs/architecture.md) にある。

## 使用技術

- React 19 / TypeScript / Vite
- Tailwind CSS
- Firebase Authentication

## 開発

```bash
npm install
npm run dev
```

## 画面の確認

```bash
npx playwright install chromium   # 最初の1回だけ
npm run screens
```

架空のデータで全画面をスマホの幅（375と320）で開き、`screens/out/screens.html` に画像をまとめる。ログインとAPIは偽物に差し替えるため、本番のデータには触れない。次のどれかがあると失敗する。

- 横へのはみ出し、画面のエラー
- 取得に失敗したのに、そう表示しない
- 更新に失敗したのに、前回の内容だと表示しない
- 架空のデータ（`screens/data.mjs`）がない通信

PRでは、チェック「screens」の概要にある画像のリンクから見られる（GitHubへのログインが必要。14日で消える）。

## ビルド

```bash
npm run build
```

## デプロイ

`main` ブランチへのpushで GitHub Actions (`.github/workflows/deploy.yml`) が GitHub Pages へ自動デプロイする。

## Personal Commerce API（凍結）

2026-12-29に開発を凍結した。関連するIssueとPRは`凍結`ラベルを付けて閉じてあり、ブランチは残している。再開するときは該当のIssueとPRを開き直す。

認証・購入履歴取得・商品状態の記録を行うサーバーを追加。[server/README.md](server/README.md)にローカル実行・匿名fixture・検証・デプロイ手順を記載。

