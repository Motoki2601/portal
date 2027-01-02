# 設計：Claudeニュース

状態：承認（2026-12-30）。置き場所と読み方（方針の2、3、5と、lab・Cloud Storageの記述）は `specs/009-news-from-life/` で、画面の並べ方と日付は `specs/011-news-one-page/` で置き換えた

## 方針
1. Claude Codeのクラウド定期タスク（7:17 JST）が新情報を集め、HTMLを1日1ファイル作る
2. タスクは非公開の lab の `news/YYYY-MM-DD.html` にコミットして main へpushする
3. lab の GitHub Actions が、そのファイルをCloud Storageの非公開バケットへ送る。認証はWorkload Identity連携で、鍵はどこにも保存しない
4. タスクはActionsの成功を確かめてから、Gmailコネクタでお知らせを送る
5. ポータルは既存のCloud Run API経由で読む。バケットを読めるのはAPIの実行アカウントだけ

定期タスクにGoogle Cloudの鍵を持たせないため、アップロードは GitHub Actions に任せる。

## 画面・データ
- ポータルに「ニュース」を追加。直近2週間（今日を含む14日）の日付の一覧（新しい順）と、選んだ日のHTMLを表示する。古いファイルは削除しない
- 上部に固定するのは「Claudeニュース」と発表日。発表日は CSS の `position: sticky` で切り替える（スクリプトは使わない）
- まとめを公開した日（日本時間）は日付の一覧に使う。1日1ファイルで残し、上書きしない
- 画面は、上の帯と下のタブの間いっぱいに iframe を置き、その中を上下にスクロールする
- HTMLはスクリプトなしの1ファイル。`sandbox="allow-popups allow-popups-to-escape-sandbox"` を付けた iframe に表示する
- 参照元は各情報の下にURLをそのまま表示し、別のタブで開くリンクにする
- API：`GET /news`（日付の一覧）、`GET /news/{日付}`（HTML）。認証は既存の読み取りと同じ
- 掲載済みかどうかは、lab の過去のファイルにある出典URLで判定する
- バケットは米国リージョン（無料枠の対象）
- iPhoneの画面上部（Dynamic Island）と下部のホームバーは、既存の共通の枠（`Shell.tsx`）の余白を使う。横向きは左右の余白（safe-area-inset-left/right）を追加し、実機で確認する

## お知らせ
- 成功：件名 `【Claudeニュース】M/D` または `【Claudeニュース】M/D｜出来事`
- 失敗：件名 `【Claudeニュース】M/D｜失敗`。本文に失敗した段階を書く
- 新情報なし：何も送らない
- 定期タスク自体が起動しなかった日や、Gmailが使えない日は、お知らせできない

## 見本（見た目があるもの）
`specs/001-claude-code-news/mock.html`（内容は架空）

## 変更するファイル
- portal：`server/news.mjs`、`server/http.mjs`、`server/index.mjs`、`src/News.tsx`、`src/App.tsx`、`src/Portal.tsx`、`src/types.ts`、各README、テスト
- lab：`news/`、アップロード用のワークフロー
- Google Cloud：バケット、アップロード用と読み取り用の権限（手順を書き、実行は本人の確認後）
- 定期タスク：指示文

## 確認方法
- R1、R2、R5：定期タスクを手動で実行し、出典、重複、新情報なしの場合を確かめる
- R3、R6：APIのテスト、未ログインで401、スマホ幅の表示、APIキーを使っていないこと
- R4、R7：確認なしでメールが送られるかを最初に試す。失敗はわざと起こして確かめる
