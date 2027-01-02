# presence-marker

[English](README.md)

手元のWindows PCで、VS CodeのClaude Codeのチャットのタブを操作している間、Claude Codeが質問と承認要求のプッシュ通知を送信しないようにします。これを実現するために、チャットを使っていることを示すファイル（マーカー）を作ります。Claude Codeは、マーカーがある間、これらの通知を送信しません。別のタブやウィンドウ、ほかのアプリに移ったときや、離席したときは、通常どおり通知が送信されるので、Claudeが返答を待っていることを忘れずに済みます。Claude Codeは、接続先（WSL、またはSSH接続されたLinuxかWindows）で動いていても、手元のPCで動いていても構いません。

presence-markerは、以下の2つから構成されています。

- VS Code拡張: Claude Codeのチャットのタブが前面にあり、キーボードかマウスを操作している間、マーカーを更新し続けます。拡張そのものは手元のPCで動きますが、マーカーはClaude Codeが動くマシンに置かれます。マーカーが置かれるのは、接続先のあるウィンドウではその接続先、接続先の無いウィンドウでは手元のPCです。
- Claude Codeのプラグイン: 更新が止まったマーカーを消します。接続が切れても、通知は止まったままになりません。

通知を送信するかどうかを決めるのはClaude Codeです。環境変数`CLAUDE_CLIENT_PRESENCE_FILE`で指定されたファイルがあるかどうかを確認します。

## 必要なもの

- WindowsのPCと、VS Code 1.151以降。ほかのOSのPCでは、拡張は何もしません。
- Claude Code 2.1.295以降。[VS CodeのClaude Code拡張](https://code.claude.com/docs/en/vs-code)と、ターミナルで使う`claude`コマンドの両方が必要です。Claude Code拡張をインストールしただけでは`claude`コマンドはインストールされないので、[CLI](https://code.claude.com/docs/en/setup)もインストールします。
- Claude CodeをWindows（手元のPCか、SSHの接続先）で直接動かす場合は、[Git for Windows](https://git-scm.com/downloads/win)に同梱されているGit Bash。古いマーカーをプラグインが消すために必要です。Claude CodeをWSLか、SSH接続されたLinuxだけで動かすなら、不要です。
- Claude Codeの[プッシュ通知](https://code.claude.com/docs/en/remote-control#mobile-push-notifications)の設定が済んでいること。

## 導入

### 1. 拡張を、手元のPCにインストールする

[Releases](https://github.com/ma10/presence-marker/releases)から`.vsix`ファイルをダウンロードします。接続先の無いVS Codeのウィンドウで、コマンドパレットの「拡張機能: VSIX からのインストール...」を実行し、ダウンロードしたファイルを選びます。

### 2. Claude Codeを実行するすべてのマシンにプラグインをインストールする

各マシンのターミナルで以下を実行します。

```
claude plugin install presence-marker --marketplace "ma10/presence-marker#main"
```

### 3. Claude Codeを実行するすべてのマシンでマーカーの場所を設定する

`~/.claude/settings.json`の`env`に`CLAUDE_CLIENT_PRESENCE_FILE`を足し、Claude Codeのセッションを開き直します。

WSLか、SSH接続されたLinux:

```json
{
  "env": {
    "CLAUDE_CLIENT_PRESENCE_FILE": "/run/user/1000/claude-client-present"
  }
}
```

Windows（`<user>`は、自分のユーザーフォルダーの名前に置き換えます）:

```json
{
  "env": {
    "CLAUDE_CLIENT_PRESENCE_FILE": "C:\\Users\\<user>\\AppData\\Local\\claude-client-present"
  }
}
```

**接続先のユーザーIDが1000でないとき**（`id -u`で確認できます）は、上のパスの数字をそのIDにします。さらに、VS Codeでその接続先につなぎ、コマンドパレットの「基本設定: リモート設定 (JSON) (<接続先の名前>) を開く」で、拡張にも同じパスを設定します。

```json
{
  "presenceMarker.path": "/run/user/1001/claude-client-present"
}
```

接続先に`/run/user/<ユーザーID>`が無いときも、書き込める別のパスを選び、同じように両方に設定します。

**SSHの接続先がWindowsのとき**は、その接続先のRemote設定に、次の両方を書きます。`presenceMarker.path`が無いと、拡張はマーカーを作りません。

```json
{
  "claudeCode.environmentVariables": [
    { "name": "CLAUDE_CLIENT_PRESENCE_FILE", "value": "C:\\Users\\<user>\\AppData\\Local\\claude-client-present" }
  ],
  "presenceMarker.path": "C:\\Users\\<user>\\AppData\\Local\\claude-client-present"
}
```

**1つの`settings.json`をWindowsと接続先で共有しているとき**は、どちらかのパスしか書けません。このような場合は、`settings.json`ではなく、VS Codeの設定に書きます。Windowsの分はユーザー設定に、接続先の分はそれぞれのRemote設定に書きます。VS Codeの設定は、サイドバーとエディターのタブで動くClaude Codeには有効ですが、ターミナルで動くClaude Codeには反映されません。

接続先のRemote設定:

```json
{
  "claudeCode.environmentVariables": [
    { "name": "CLAUDE_CLIENT_PRESENCE_FILE", "value": "/run/user/1000/claude-client-present" }
  ]
}
```

Windowsのユーザー設定:

```json
{
  "claudeCode.environmentVariables": [
    { "name": "CLAUDE_CLIENT_PRESENCE_FILE", "value": "C:\\Users\\<user>\\AppData\\Local\\claude-client-present" }
  ]
}
```

### 4. 動作を確認する

次の3点をすべて確認します。

- **拡張**: VS Codeでフォルダーを開き、コマンドパレットの「Claude Code: Open in New Tab」を実行して、開いたタブに何か入力します。次に、出力パネルで「Presence Marker」を選びます。20秒以内に、最後の行が「マーカーを更新しています」になれば、正常に動作しています。別の内容なら、マーカーを更新していない理由がその行に表示されています。
- **プラグイン**: Claude Codeが動くマシンで`claude plugin list`を実行します。`presence-marker@presence-marker`が`enabled`と表示されれば、インストールされています。プラグインがインストールされていないと、古いマーカーが消えず、離席しても通知が送信されるようになりません。
- **マーカーの場所**: Claude Codeに`echo "$CLAUDE_CLIENT_PRESENCE_FILE"`を実行させます。手順3のパスが表示されれば、正しく設定できています。

通知は、Claude Codeのタブを離れて約1分、または最後のキーボードかマウスの操作から約5分たった後に発生した質問と承認要求から、再び送信されます。この5分という時間は、ユーザー設定の`presenceMarker.idleMinutes`で変更できます。

## 制限

- 送信が抑制されるのは、質問と承認要求の通知だけです。
- チャットを使っていると判断できるのは、チャットをエディターのタブで開いているときだけです。サイドバーやターミナルだけでClaude Codeを使っているときは、通知が送信されます。チャットのタブが前面なら、同じウィンドウのサイドバーやターミナルを操作していても、チャットを操作しているとみなされます。
- 編集の許可を求める差分のタブが前面の間は、チャットを離れたとみなされます。差分を約1分以上見ていると、席にいても、質問や承認要求の通知が送信されることがあります。
- 1つのチャットを操作している間は、同じマシンのすべてのチャットの通知の送信が抑制されます。マーカーを共有しているためです。
- `claude remote-control`で始めたセッション（server mode）では、マーカーがあっても通知が送信されます。
- 質問か承認要求が発生した時点でマーカーが残っていると、その通知は、その後離席したままでも送信されないことがあります。Claude Codeのタブを離れて約1分以内に発生した場合、PCの操作をやめて約5分以内に発生した場合、表示中に接続が切れた場合に起こります。
- Git BashがインストールされていないWindowsで動くClaude Codeには、対応していません。古いマーカーを消せず、離席しても通知の送信が抑制されることがあります。
- Dev Container、Codespaces、macOSで動くClaude Codeでは、動作確認していません。

細かい動作は[SPEC.md](SPEC.md)を参照してください。

## 更新

VS Code拡張を更新する場合は、新しい`.vsix`ファイルを、最初と同じ方法でインストールします。Claude Codeプラグインは、次の2つを両方実行し、Claude Codeのセッションを開き直します。

```
claude plugin marketplace update presence-marker
claude plugin update presence-marker@presence-marker
```

## ライセンス

[MIT](LICENSE) © 2026 Masafumi NAKANE
