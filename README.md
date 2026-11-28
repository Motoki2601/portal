# マイポータル

個人用のポータルアプリ。Googleログイン後、以下の機能を使える。

- 欲しいものリスト
- 作ってみたい料理
- 読書棚（Gitにある読書記録を作家別・読了・読みたいで表示）
- つぶやきメモ（近日公開）

欲しいものと料理はFirebase AuthでログインしたユーザーごとにFirestoreへ同期される。読書棚は本人のログインを確認したうえで、Gitの読書記録を開くたびに取得する。

## 使用技術

- React 19 / TypeScript / Vite
- Tailwind CSS
- Firebase (Authentication / Firestore)

## 開発

```bash
npm install
npm run dev
```

## ビルド

```bash
npm run build
```

読書棚の接続先は `VITE_READING_SHELF_API_ORIGIN` で指定する。[APIの設定手順](server/README.md#gitの読書棚)を参照。

## デプロイ

`main` ブランチへのpushで GitHub Actions (`.github/workflows/deploy.yml`) が GitHub Pages へ自動デプロイする。

## Personal Commerce API

認証・購入履歴取得・商品状態の記録を行うサーバーを追加。[server/README.md](server/README.md)にローカル実行・匿名fixture・検証・デプロイ手順を記載。

