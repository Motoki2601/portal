<!-- Codex と Claude Code の共通ルールの正本。CLAUDE.md はこのファイルを読み込む。 -->

個人用ポータル。画面の構成と表示する内容は [README.md](README.md)、APIは [server/README.md](server/README.md) にある。

## 先に知っておくこと

- **このリポジトリは公開**。予定、支出、読書記録などの個人データ、認証情報、本人の記録から写した文を、コード、テスト、コミット、PRに書かない。テストには架空のデータを使う。
- **`main` に入れた変更は本番に出る**。画面はGitHub Pages、`server/` はCloud Runへ自動で反映される。作業ブランチで変更してPRを出し、マージは本人の指示を待つ。
- `firestore.rules` は自動では反映されない。変えたときは、別途反映が要ることをPRに書く。
- 画面は表示だけに使う。データの正本は非公開の life（`Personal-OS-Life`）にあり、追加や変更は life 側で行う。
- Personal Commerce の開発は凍結中。本人の指示なしに再開しない。

## 確認

画面を変えたとき（リポジトリ直下、Node.js 24）:

```bash
npm ci
npm run build
npx eslint src
npm test
```

`server/` を変えたとき:

```bash
cd server
npm ci
npm test
```

認証、Firestore、`firestore.rules` に関わる変更では、`server/` で `npm run test:emulator` も動かす（Java 21以上が必要）。動かせない環境では、その旨をPRに書き、CIの結果で確かめる。

このテストは `scripts/personal_commerce/__pycache__/` のファイルを書き換えることがある。コミットせず、`git checkout -- scripts/personal_commerce/__pycache__` で戻す。

- 本人は主にスマホで見る。画面の変更は狭い幅で確かめる。
- ビルド・テスト、画面の確認、本番の確認を分けて報告する。していない確認を「できた」と書かない。

## CodexとClaude Codeの引き継ぎ

- 区切りごとに作業ブランチへコミットしてpushする。続きが残るときは、済んだこと、次にすること、決めたことと理由、未確認の点をPRに書く。
- 引き継ぐ側は、`git status`、`git log`、PRを読んでから続ける。途中の変更を消さない。メモと実際のファイルが違えば、ファイルを正しいとする。
- 2つを同時に動かすときは、ブランチを分ける。
