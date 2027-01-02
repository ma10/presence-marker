# presence-markerのテスト計画

## 1. テスト方針

### 1.1 フレームワークと実行方法

Vitestを使う。カバレッジ（v8）は`vscode-extension/`のJavaScriptだけを測り、閾値は設けない。

```sh
mise install
mise exec -- npm ci
mise exec -- npx vitest run --coverage
mise exec -- shellcheck plugin/hooks/presence-expire.sh
claude plugin validate --strict .
claude plugin validate --strict plugin
mise exec -- npm run package
```

`npm run package`は`presence-marker-<版>.vsix`をルートに作る。入るファイルの一覧が表示されるので、テストなどの余分なものが無いことを確認する。

`main`・`develop`へのpushとPRのたびに、CI（`.github/workflows/ci.yml`）が動く。Linuxでは`claude plugin validate`以外のすべてを、macOSとWindowsでは`npx vitest run`を実行する（WindowsではGit Bashから）。`claude plugin validate`はClaude Codeのインストールが必要なので、手元で実行する。

### 1.2 テストの種類

| 種類 | ディレクトリー | 目的 |
| --- | --- | --- |
| 単体 | `tests/unit/` | `vscode`に依存しない判定を確認する |
| 統合 | `tests/integration/` | フックと、無操作時間の問い合わせを、実際の子プロセスとファイルで確認する |

### 1.3 環境によってskipするテスト

| テスト | 走る条件 | CIで走る環境 |
| --- | --- | --- |
| 「消せなくても、出力なしで成功する」 | Windows以外で、root以外で動かしたとき。rootは権限によらず消せて、Windowsは`chmod`で削除を止められないので、失敗を再現できない | Linux、macOS |
| 「本物の PowerShell が無操作のミリ秒を返し、dispose で終わる」、「本物の PowerShell が準備に失敗すると、問い合わせが失敗する」 | `powershell.exe`を動かせるとき（WindowsかWSL） | Windows |

### 1.4 ルール

- `vscode-extension/`はCommonJSなので、テストからは`createRequire`で読む

## 2. テストファイルと対象

テストの数は書かない。`npx vitest list --no-static-parse`で確認する（`--no-static-parse`を付けないと、`it.each`は1行にまとまり、`it.skipIf`のテストは表示されない）。

| ファイル | 対象と検証内容 |
| --- | --- |
| `tests/unit/presence.test.js` | `vscode-extension/presence.js`。Claude Codeのチャットのタブが前面かどうか、応答の解釈（時刻の折り返しを含む）、`idleMinutes`の補正、更新するかどうかの境目、置き場所の決め方（接続先のあるウィンドウと無いウィンドウ、接続先がWindowsかどうか、無効なパス） |
| `tests/integration/idle-query.test.js` | `vscode-extension/idle-query.js`。問い合わせと応答の対応、分かれて届いた1行、起動の失敗、途中の終了、本物のPowerShellの応答と終了、準備（`Add-Type`）の失敗 |
| `tests/integration/presence-expire.test.js` | `plugin/hooks/presence-expire.sh`。期限切れと未来の日時のマーカーを消すこと、期限内のマーカーを残すこと、空白・日本語・記号を含むパス、シンボリックリンク、ディレクトリー、環境変数やマーカーが無い場合。どの場合も、出力なしの終了コード0で終わること |

## 3. 既知のギャップ

| 対象 | テストしていない部分と理由 |
| --- | --- |
| `vscode-extension/extension.js` | 本物のVS Codeが必要なので、手動で確認する（下の「拡張の確認方法」） |
| `plugin/hooks/hooks.json`の登録 | 本物のClaude Codeが必要なので、手動で確認する。`CLAUDE_CLIENT_PRESENCE_FILE=<マーカー> claude --plugin-dir plugin`で起動し、古いマーカーがツールの呼び出しの前に消えることを確認する |
| 通知が送信されること、送信が抑制されること | スマートフォンのClaudeアプリとブラウザーでしか確認できないので、手動で確認する |
| 呼び出しの後に古くなったマーカー | フックは呼び出しの前にしか動かず、残るのは仕様（`SPEC.md`の「プラグイン」節）。残ったマーカーで通知の送信が抑制されることは確認していない |
| WindowsのClaude Codeからのフックの起動 | CIがGit Bashで確認するのは、フックのスクリプトだけ。Claude Codeからの起動は、Windowsの実機で手動で確認する。WindowsのClaude Codeを`--plugin-dir`で起動し、`CLAUDE_CLIENT_PRESENCE_FILE`にWindowsの形式のパスを渡して、ツールの呼び出しで古いマーカーが消え、新しいマーカーが残ることを確認する |
| Git BashがインストールされていないWindows | 確認できる環境が無い。フックが失敗しても、ツールの呼び出しが止まらないこと（`onFailure`）は、公式の文書だけが根拠 |
| 期限の境目（ちょうど60秒） | 実行の遅れで結果が変わるので、50秒と65秒で確認する |
| macOSのClaude Codeからのフックの起動 | 確認できる環境が無い。CIがmacOSで確認するのは、フックのスクリプト（BSDの`stat`を使う処理を含む）だけ |
| SSH接続されたWindowsで、ネットワーク上のフォルダー（`\\server\share`）を開いた場合 | 単体テストで、URIのパスが`//server/share/...`になると仮定して確認している。実際のURIの形は確認していない |
| Dev Container、Codespaces | 確認できる環境が無い |

### 拡張の確認方法

普段のVS Codeにインストールせずに、一時プロファイルのウィンドウで動かす。`--folder-uri`は最後に置く（後ろに引数があると、VS Codeが起動しない）。

```sh
Code.exe --user-data-dir <一時フォルダー> --extensionDevelopmentPath=<vscode-extensionのWindowsでの場所> \
  --disable-workspace-trust --new-window [--folder-uri "vscode-remote://wsl+<ディストリビューション><フォルダー>"]
```

出力チャンネル「Presence Marker」と、マーカーの更新日時で、次を確認する。

- Claude Codeのチャットのタブを前面にして操作している間は、20秒ごとにマーカーが更新され、操作をやめると止まる（`idleMinutes`を大きくすれば、操作しなくても在席中の動きを確認できる）
- 同じウィンドウの別のタブ、VS Codeの別のウィンドウ、ほかのアプリのどれに移っても更新が止まり、Claude Codeのチャットのタブに戻ると20秒以内に再開する
- 分割した画面で、Claude Codeのチャットを隣に表示したまま、別のグループのタブに移ると更新が止まる
- Claude Codeのチャットのタブを前面にしたまま、パネル（出力・ターミナル）やサイドバー（エクスプローラー・Claude Code）を操作しても、更新が続く
- Claude Codeのチャットのタブを別のウィンドウに切り離しても、そのウィンドウが前面なら更新が続く
- 許可モードを`manual`にして編集を頼むと、差分のタブが前面の間は更新が止まり、Claude Codeのチャットのタブが前面に戻ると再開する
- Claude Codeのチャットのタブを一度も前面にしない間は、`powershell.exe`が起動しない
- 接続先のあるウィンドウでは、Remote設定の`presenceMarker.path`が使われ、ユーザー設定とフォルダーの設定の値は使われない
- 接続先の無いウィンドウでは、`presenceMarker.localPath`に置かれる
- 接続先がWindowsのウィンドウでは、`presenceMarker.path`が既定値のままだと、フォルダーもファイルも作られず、設定のしかたが記録される。`C:\...`の形で設定すると、その場所に置かれる
- 置き場所が無効なとき、PowerShellを強制終了したとき（Claude Codeのチャットのタブを一度前面にしてから行う）、記録が1回だけ残る
- VS Codeの表示言語が日本語なら、記録も日本語になる
- Claude Codeのチャットのタブを一度前面にしてからウィンドウを閉じると、`powershell.exe`が残らない
