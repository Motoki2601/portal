# マイポータル

個人用のポータルアプリ。GitHubに接続すると、以下のリストを管理できる。

- 欲しいものリスト
- 作ってみたい料理
- 読んだ本（Google Books検索でタイトル/著者を補完）
- つぶやきメモ（近日公開）

## データの置き場所

データの正本は非公開の [Motoki2601/life](https://github.com/Motoki2601/life) の `main` ブランチ。サーバーを介さず、ブラウザからGitHub APIで直接読み書きする。このリポジトリは公開なので、個人データを置かない。

| 画面 | ファイル | 操作 |
| --- | --- | --- |
| 欲しいものリスト | `portal/wishlist.json` | 読み書き |
| 作ってみたい料理 | `portal/recipes.json` | 読み書き |
| 読んだ本 | `portal/books.json` | 読み書き |
| Gitの読書棚 | `notes/reading_log.md` | 読み取りのみ |

- JSONの形は `{ "items": [...] }`、各項目は `src/types.ts` のとおり。最初の保存か移行のときにファイルを作る。
- 保存ごとに1コミット。毎回最新のファイルに変更を適用し、他の端末と競合したらやり直す。
- Portalの外で項目を編集するときは `updatedAt` も更新する（古い画面からの上書きを防ぐ判定に使う）。
- 画面を開いたときと、アプリに戻ったときに読み直す。

## 接続

端末ごとに一度、`life` だけを対象にContentsのRead and writeを許可したfine-grained personal access tokenを登録する。トークンはその端末のlocalStorageに保存する。`motoki2601.github.io` で公開する他のページからも読める保存領域なので、対象リポジトリと権限を広げない。

## Firebaseからの移行

ポータル下部の「Firebaseから移行」で、旧Firestoreの3リストを一度だけコピーする。GitHubに既にあるリストは変更せず、Firebase側も消さない。移行の確認後に `src/MigrationPage.tsx`、`src/firebase.ts`、`firebase` 依存を削除する。

## 使用技術

- React 19 / TypeScript / Vite
- Tailwind CSS
- GitHub REST API（データの保存先）

## 開発

```bash
npm install
npm run dev
```

## ビルド

```bash
npm run build
```

読んだ本のGoogle Books検索でAPIキーを使う場合は `VITE_GOOGLE_BOOKS_API_KEY` を環境変数で渡す（未設定でもキーなしでAPIは動くが、リクエスト数が多いとレート制限にかかりやすい）。

## デプロイ

`main` ブランチへのpushで GitHub Actions (`.github/workflows/deploy.yml`) が GitHub Pages へ自動デプロイする。

## Personal Commerce API（凍結）

2026-12-29に開発を凍結した。関連するIssueとPRは`凍結`ラベルを付けて閉じてあり、ブランチは残している。再開するときは該当のIssueとPRを開き直す。

認証・購入履歴取得・商品状態の記録を行う別サーバー。画面からは使っておらず、こちらは引き続きFirebaseを使う。[server/README.md](server/README.md)にローカル実行・匿名fixture・検証・デプロイ手順を記載。

