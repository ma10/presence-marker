# presence-marker

[English](README.md)

手元の Windows PC で、VS Code の Claude Code のチャットのタブを操作している間、マーカーファイルを置きます。Claude Code は、マーカーがある間、質問と承認要求のプッシュ通知を省きます。別のタブやウィンドウ、ほかのアプリに移ったときや、席を外したときは、今までどおり通知が来るので、Claude を待たせていることを忘れずに済みます。Claude Code は、接続先（WSL または SSH 接続された Linux）で動いていても、手元の PC で動いていても構いません。

次の 2 つで構成します。

- VS Code 拡張: 手元の PC で動きます。Claude Code のチャットのタブが前面にあり、キーボードかマウスを操作している間、マーカーを更新し続けます。WSL か SSH 接続された Linux のウィンドウでは接続先に、それ以外のウィンドウでは手元の PC に置きます。
- Claude Code のプラグイン: 更新が止まったマーカーを消します。接続が切れても、通知は止まったままになりません。

通知を送るかどうかを決めるのは Claude Code です。環境変数 `CLAUDE_CLIENT_PRESENCE_FILE` で指定したファイルがあるかどうかを見ます。

## 必要なもの

- Windows の PC と、VS Code 1.151 以降。ほかの OS の PC では、拡張は何もしません。
- Claude Code 2.1.295 以降。[VS Code の Claude Code 拡張](https://code.claude.com/docs/en/vs-code)と、ターミナルで使える `claude` コマンドの両方が要ります。拡張だけではこのコマンドは入らないので、[CLI](https://code.claude.com/docs/en/setup) も入れます。
- Claude Code を Windows で直接動かす場合は、[Git for Windows](https://git-scm.com/downloads/win) に入っている Git Bash。古いマーカーをプラグインが消すために要ります。Claude Code を WSL か、SSH 接続された Linux だけで動かすなら、要りません。
- Claude Code の[プッシュ通知](https://code.claude.com/docs/en/remote-control#mobile-push-notifications)の設定が済んでいること。

## 導入

### 1. 拡張を、手元の PC に入れる

[Releases](https://github.com/ma10/presence-marker/releases) から `.vsix` ファイルをダウンロードします。接続先の無い VS Code のウィンドウで、コマンドパレットの「拡張機能: VSIX からのインストール...」を実行し、そのファイルを選びます。

### 2. プラグインを、Claude Code が動くマシンのそれぞれに入れる

ターミナルで実行します。

```
claude plugin install presence-marker --marketplace "ma10/presence-marker#main"
```

### 3. マーカーの場所を、Claude Code が動くマシンのそれぞれで設定する

`~/.claude/settings.json` の `env` に `CLAUDE_CLIENT_PRESENCE_FILE` を足し、Claude Code のセッションを開き直します。

WSL か、SSH 接続された Linux:

```json
{
  "env": {
    "CLAUDE_CLIENT_PRESENCE_FILE": "/run/user/1000/claude-client-present"
  }
}
```

Windows（`<user>` は、自分のユーザーフォルダーの名前に置き換えます）:

```json
{
  "env": {
    "CLAUDE_CLIENT_PRESENCE_FILE": "C:\\Users\\<user>\\AppData\\Local\\claude-client-present"
  }
}
```

**接続先のユーザー ID が 1000 でないとき**（`id -u` で確かめられます）は、上のパスの数字をその ID にします。さらに、VS Code でその接続先につなぎ、コマンドパレットの「基本設定: リモート設定 (JSON) (<接続先の名前>) を開く」で、拡張にも同じパスを設定します。

```json
{
  "presenceMarker.path": "/run/user/1001/claude-client-present"
}
```

接続先に `/run/user/<ユーザー ID>` が無いときも、書き込める別のパスを同じように設定します。

**1 つの `settings.json` を Windows と接続先で共有しているとき**は、どちらかのパスしか書けません。`settings.json` には書かず、VS Code の設定に書きます。Windows の分はユーザー設定に、接続先の分はそれぞれの Remote 設定に書きます。サイドバーとエディターのタブで動く Claude Code に効き、ターミナルで動く Claude Code には効きません。

接続先の Remote 設定:

```json
{
  "claudeCode.environmentVariables": [
    { "name": "CLAUDE_CLIENT_PRESENCE_FILE", "value": "/run/user/1000/claude-client-present" }
  ]
}
```

Windows のユーザー設定:

```json
{
  "claudeCode.environmentVariables": [
    { "name": "CLAUDE_CLIENT_PRESENCE_FILE", "value": "C:\\Users\\<user>\\AppData\\Local\\claude-client-present" }
  ]
}
```

### 4. 動いているかを確かめる

次の 3 つを、すべて確かめます。

- **拡張**: VS Code でフォルダーを開き、コマンドパレットの「Claude Code: Open in New Tab」を実行して、開いたタブに何か入力します。次に、出力パネルで「Presence Marker」を選びます。20 秒以内に、最後の行が「マーカーを更新しています」になれば、動いています。ならなければ、理由が出ています。
- **プラグイン**: Claude Code が動くマシンで `claude plugin list` を実行します。`presence-marker@presence-marker` が `enabled` と出れば、入っています。プラグインが無いと、古いマーカーを消すものが無く、席を外しても通知が来なくなります。
- **マーカーの場所**: Claude Code に `echo "$CLAUDE_CLIENT_PRESENCE_FILE"` を実行させます。手順 3 のパスが出れば、設定できています。

通知は、Claude Code のタブを離れて約 1 分、または最後のキーボードかマウスの操作から約 5 分たった後に出る質問と承認要求から、また来ます。5 分のほうは、ユーザー設定の `presenceMarker.idleMinutes` で変えられます。

## 制限

- 省かれるのは、質問と承認要求の通知だけです。
- 対象は、エディターのタブで開いたチャットだけです。サイドバーやターミナルだけで Claude Code を使っているときは、通知が来ます。チャットのタブが前面なら、同じウィンドウのサイドバーやターミナルを操作していても、チャットを操作しているとみなします。
- 編集の許可を求める差分のタブが前面の間は、チャットを離れたとみなします。差分を 1 分以上見ていると、席にいても、質問や承認要求の通知が来ることがあります。
- 1 つのチャットを操作している間は、同じマシンのすべてのチャットの通知が省かれます。マーカーを共有しているためです。
- `claude remote-control` で始めたセッション（server mode）では、マーカーがあっても通知が来ます。
- 質問か承認要求が出た時点でマーカーが残っていると、その通知は、その後席を外したままでも来ないことがあります。Claude Code のタブを離れて約 1 分以内か、PC の操作をやめて約 5 分以内に出たものと、表示中に接続が切れたものが当たります。
- Git Bash の無い Windows で動く Claude Code には、対応していません。古いマーカーを消せず、席を外しても通知が来なくなることがあります。
- SSH 接続された Windows、Dev Container、Codespaces、macOS で動く Claude Code では、確かめていません。

細かい動作は [SPEC.md](SPEC.md) にあります。

## 更新

拡張は、新しい `.vsix` ファイルを、最初と同じ方法で入れます。プラグインは、次の 2 つを両方実行し、Claude Code のセッションを開き直します。

```
claude plugin marketplace update presence-marker
claude plugin update presence-marker@presence-marker
```

## ライセンス

[MIT](LICENSE)
