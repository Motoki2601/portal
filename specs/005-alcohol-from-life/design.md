# 設計：お酒の記録を life から読む

## 方針
- 記録の形と読み取りの処理は変えず、読むリポジトリだけを変える。
- 鍵は、life のほかの記録を読むのに使っている `LIFE_GITHUB_DEPLOY_KEY`（読み取り専用）をそのまま使う。新しい鍵や権限は足さない。
- life のほかの記録とは別に取得する。写真の取得に失敗しても、ほかの画面に影響しない。

## 反映の順番（R4）
画面とAPIは別々に本番に出るため、APIを先に足す。

1. API：`/life/alcohols` と `/life/alcohols/{番号}/photo` を足す。`/lab/alcohols` も残す
2. 画面：読む先を `/life/alcohols` に変える
3. 本人が本番で見て、lab の記録を消す（消す前に本人に確認する）
4. API：`/lab/alcohols` と lab 用の鍵を読む処理を消す

## 変更するファイル
- `server/lab-reading.mjs`、`server/http.mjs`、`server/index.mjs`、`server/test/`、`server/README.md`
- `src/AlcoholPage.tsx`、`src/App.tsx`、`test/`、`README.md`

## 確認方法
- R1、R4：本人が本番をスマホで見る
- R2、R3：架空のデータのテスト。401は本番のAPIでも見る
