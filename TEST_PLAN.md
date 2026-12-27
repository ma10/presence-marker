# presence-marker テスト計画

## 1. テスト方針

### 1.1 フレームワークと実行方法

Vitest を使う。カバレッジは測らない（今のテストの対象はシェルスクリプトだけのため）。

```sh
mise install
mise exec -- npm ci
mise exec -- npx vitest run
mise exec -- shellcheck plugin/hooks/presence-expire.sh
claude plugin validate --strict .
claude plugin validate --strict plugin
```

### 1.2 テストの種類

| 種類 | ディレクトリ | 目的 |
| --- | --- | --- |
| 統合 | `tests/integration/` | フックを子プロセスとして起動し、実際のファイルが消えるか残るかを確かめる |

### 1.3 環境によって skip するテスト

| テスト | 走る条件 |
| --- | --- |
| 「消せなくても、出力なしで成功する」 | root 以外で動かしたとき。root は権限によらず消せるので、失敗を再現できない |

## 2. テストファイルと対象

テストの数は書かない。`npx vitest list` で確かめる。

| ファイル | 対象と検証内容 |
| --- | --- |
| `tests/integration/presence-expire.test.js` | `plugin/hooks/presence-expire.sh`。期限切れと未来の日時のマーカーを消すこと、期限内のマーカーを残すこと、空白・日本語・記号を含むパス、シンボリックリンク、ディレクトリー、環境変数やマーカーが無い場合。どの場合も、出力なしの終了コード 0 で終わること |

## 3. 既知のギャップ

| 対象 | テストしていない部分と理由 |
| --- | --- |
| `plugin/hooks/hooks.json` の登録 | 本物の Claude Code が要るので、手で確かめる。`CLAUDE_CLIENT_PRESENCE_FILE=<マーカー> claude --plugin-dir plugin` で起動し、古いマーカーがツールの呼び出しの前に消えることを見る |
| 通知が来ること、省かれること | スマホの Claude アプリでしか見えないので、手で確かめる |
| 呼び出しの後に古くなったマーカー | フックは呼び出しの前にしか動かず、残るのは仕様（`SPEC.md` の「プラグイン」節）。残ったマーカーで通知が省かれることは確かめていない |
| Windows の Git Bash | Windows の実機が要るので、手で確かめる。Windows の Claude Code を `--plugin-dir` で起動し、`CLAUDE_CLIENT_PRESENCE_FILE` に Windows の形式のパスを渡して、ツールの呼び出しで古いマーカーが消え、新しいマーカーが残ることを見る |
| Git Bash の無い Windows | 確かめられる環境が無い。フックが失敗しても、ツールの呼び出しが止まらないこと（`onFailure`）は、公式の文書だけが根拠 |
| 期限の境目（ちょうど 60 秒） | 実行の遅れで結果が変わるので、50 秒と 65 秒で確かめる |
| macOS | 確かめられる環境が無い |
