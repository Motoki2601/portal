# ポータルのシステム構成図

![ポータルのシステム構成図](architecture/portal.png)

図にない「ニュース」は、定期タスクが記事のHTMLを非公開の life に書き、ほかの記録と同じように受付サーバーがそれを読む。

図は表示の流れだけを表す。欲しいものリストだけは画面からも変えられ、受付サーバーが書き込み用の鍵で life に保存する（`specs/010-wishlist-edit/`）。

## 変更が本番に出るまで

![変更が本番に出るまでの図](architecture/release.png)

## 図の直し方

1枚目は `architecture/generate.py`、2枚目は `architecture/release.py` を直し（共通の部品は `architecture/common.py`）、リポジトリ直下で次を実行する。図の下の表も `generate.py` にある。

```bash
npm install --no-save playwright @fontsource/noto-sans-jp
python3 docs/architecture/generate.py
python3 docs/architecture/release.py
node docs/architecture/render.cjs
```

## アイコンの出どころ

各アイコンの商標は、それぞれの会社のもの。

| # | ファイル | 出どころ |
|---|---|---|
| 1 | `architecture/icons/cloud-run.svg` | Google Cloud の公式アイコン（npm `gcp-icons` 1.0.6 から取得） |
| 2 | `architecture/icons/firebase.svg`、`architecture/icons/google-calendar.svg`、`architecture/icons/github-actions.svg`、`architecture/icons/openai.svg`、`architecture/icons/github.svg` | SVG Logos（npm `@iconify-json/logos` から取得） |
