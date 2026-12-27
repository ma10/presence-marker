# presence-marker テスト計画

## 1. テスト方針

### 1.1 フレームワークと実行方法

Vitest を使う。カバレッジ（v8）は `vscode-extension/` の JavaScript だけを測り、閾値は設けない。

```sh
mise install
mise exec -- npm ci
mise exec -- npx vitest run --coverage
mise exec -- shellcheck plugin/hooks/presence-expire.sh
claude plugin validate --strict .
claude plugin validate --strict plugin
mise exec -- npm run package
```

`npm run package` は `presence-marker-<版>.vsix` をルートに作る。入るファイルの一覧が出るので、テストなどの余分なものが無いことを見る。

### 1.2 テストの種類

| 種類 | ディレクトリ | 目的 |
| --- | --- | --- |
| 単体 | `tests/unit/` | `vscode` に依存しない判定を確かめる |
| 統合 | `tests/integration/` | フックと、無操作時間の問い合わせを、実際の子プロセスとファイルで確かめる |

### 1.3 環境によって skip するテスト

| テスト | 走る条件 |
| --- | --- |
| 「消せなくても、出力なしで成功する」 | root 以外で動かしたとき。root は権限によらず消せるので、失敗を再現できない |
| 「本物の PowerShell が無操作のミリ秒を返し、dispose で終わる」、「本物の PowerShell が準備に失敗すると、問い合わせが失敗する」 | `powershell.exe` を動かせるとき（Windows か WSL） |

### 1.4 ルール

- `vscode-extension/` は CommonJS なので、テストからは `createRequire` で読む

## 2. テストファイルと対象

テストの数は書かない。`npx vitest list --no-static-parse` で確かめる（付けないと、`it.each` は 1 行にまとまり、`it.skipIf` のテストは出ない）。

| ファイル | 対象と検証内容 |
| --- | --- |
| `tests/unit/presence.test.js` | `vscode-extension/presence.js`。Claude のチャットのタブが前面かどうか、応答の解釈（時刻の折り返しを含む）、`idleMinutes` の補正、更新するかどうかの境目、置き場所の決め方（接続先のあるウィンドウと無いウィンドウ、無効なパス） |
| `tests/integration/idle-query.test.js` | `vscode-extension/idle-query.js`。問い合わせと応答の対応、分かれて届いた 1 行、起動の失敗、途中の終了、本物の PowerShell の応答と終了、準備（`Add-Type`）の失敗 |
| `tests/integration/presence-expire.test.js` | `plugin/hooks/presence-expire.sh`。期限切れと未来の日時のマーカーを消すこと、期限内のマーカーを残すこと、空白・日本語・記号を含むパス、シンボリックリンク、ディレクトリー、環境変数やマーカーが無い場合。どの場合も、出力なしの終了コード 0 で終わること |

## 3. 既知のギャップ

| 対象 | テストしていない部分と理由 |
| --- | --- |
| `vscode-extension/extension.js` | 本物の VS Code が要るので、手で確かめる（下の「拡張の確かめ方」） |
| `plugin/hooks/hooks.json` の登録 | 本物の Claude Code が要るので、手で確かめる。`CLAUDE_CLIENT_PRESENCE_FILE=<マーカー> claude --plugin-dir plugin` で起動し、古いマーカーがツールの呼び出しの前に消えることを見る |
| 通知が来ること、省かれること | スマートフォンの Claude アプリとブラウザーでしか見えないので、手で確かめる |
| 呼び出しの後に古くなったマーカー | フックは呼び出しの前にしか動かず、残るのは仕様（`SPEC.md` の「プラグイン」節）。残ったマーカーで通知が省かれることは確かめていない |
| Windows の Git Bash | Windows の実機が要るので、手で確かめる。Windows の Claude Code を `--plugin-dir` で起動し、`CLAUDE_CLIENT_PRESENCE_FILE` に Windows の形式のパスを渡して、ツールの呼び出しで古いマーカーが消え、新しいマーカーが残ることを見る |
| Git Bash の無い Windows | 確かめられる環境が無い。フックが失敗しても、ツールの呼び出しが止まらないこと（`onFailure`）は、公式の文書だけが根拠 |
| 期限の境目（ちょうど 60 秒） | 実行の遅れで結果が変わるので、50 秒と 65 秒で確かめる |
| macOS | 確かめられる環境が無い |

### 拡張の確かめ方

普段の VS Code に入れずに、一時プロファイルのウィンドウで動かす。`--folder-uri` は最後に置く（後ろに引数があると、VS Code が起動しない）。

```sh
Code.exe --user-data-dir <一時フォルダー> --extensionDevelopmentPath=<vscode-extension の Windows での場所> \
  --disable-workspace-trust --new-window [--folder-uri "vscode-remote://wsl+<ディストリビューション><フォルダー>"]
```

出力チャンネル「Presence Marker」と、マーカーの更新日時で、次を見る。

- Claude のチャットのタブを前面にして操作している間は、20 秒ごとにマーカーが更新され、操作をやめると止まる（`idleMinutes` を大きくすれば、操作しなくても在席の動きを見られる）
- 同じウィンドウの別のタブ、VS Code の別のウィンドウ、ほかのアプリのどれに移っても更新が止まり、Claude のチャットのタブに戻ると 20 秒以内に再開する
- 分割した画面で、Claude のチャットを隣に表示したまま、別のグループのタブに移ると更新が止まる
- Claude のチャットのタブを前面にしたまま、パネル（出力・ターミナル）やサイドバー（エクスプローラー・Claude Code）を操作しても、更新が続く
- Claude のチャットのタブを別のウィンドウに切り離しても、そのウィンドウが前面なら更新が続く
- 許可モードを `manual` にして編集を頼むと、差分のタブが開いている間は更新が止まり、許可すると Claude のチャットに戻って再開する
- Claude のチャットのタブを一度も前面にしない間は、`powershell.exe` が起動しない
- 接続先のあるウィンドウでは、Remote 設定の `presenceMarker.path` が使われ、ユーザー設定とフォルダーの設定の値は使われない
- 接続先の無いウィンドウでは、`presenceMarker.localPath` に置かれる
- 置き場所が無効なとき、PowerShell を強制終了したとき（Claude のチャットのタブを一度前面にしてから行う）、記録が 1 回だけ残る
- VS Code の表示言語が日本語なら、記録も日本語になる
- Claude のチャットのタブを一度前面にしてからウィンドウを閉じると、`powershell.exe` が残らない
