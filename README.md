# presence-marker

[日本語](README.ja.md)

presence-marker stops Claude Code from sending push notifications for questions and permission prompts while you are using a Claude Code chat tab in VS Code on your Windows PC. To do this, it creates and keeps a marker file, which shows that you are at the chat. Claude Code does not send these notifications while the marker file exists. When you move to another tab, window, or app, or leave your desk, notifications come as usual, so you do not forget that Claude is waiting for you. Claude Code can run either on a remote host (WSL, or a Linux or Windows host connected over SSH) or on the PC itself.

presence-marker has two parts:

- A VS Code extension that refreshes the marker file while a Claude Code chat tab is in front and you are using the keyboard or mouse. The extension itself runs on your PC, but it puts the marker file on the machine where Claude Code runs. That is the remote host if the window is connected to one, and your PC otherwise.
- A Claude Code plugin that removes the marker file once it is no longer being refreshed, so notifications come back even if the connection drops.

Claude Code itself decides whether to send a notification. It looks for the file named by the `CLAUDE_CLIENT_PRESENCE_FILE` environment variable.

## Requirements

- A Windows PC with VS Code 1.151 or later. On other systems the extension does nothing.
- Claude Code 2.1.295 or later. You need both the [Claude Code extension for VS Code](https://code.claude.com/docs/en/vs-code) and the `claude` command in your terminal. The extension does not add that command, so [install the CLI](https://code.claude.com/docs/en/setup) too.
- Git Bash, which comes with [Git for Windows](https://git-scm.com/downloads/win), if Claude Code runs directly on Windows, either on your PC or on an SSH host. The plugin uses it to remove old marker files. You do not need it if you run Claude Code only on WSL or a Linux SSH host.
- [Push notifications](https://code.claude.com/docs/en/remote-control#mobile-push-notifications) already set up in Claude Code.

## Install

### 1. Extension, on your PC

Download the `.vsix` file from [Releases](https://github.com/ma10/presence-marker/releases). In a VS Code window that is not connected to a remote host, run **Extensions: Install from VSIX...** from the Command Palette and choose the file.

### 2. Plugin, on each machine where Claude Code runs

Run this in a terminal:

```
claude plugin install presence-marker --marketplace "ma10/presence-marker#main"
```

### 3. Marker file path, on each machine where Claude Code runs

Add `CLAUDE_CLIENT_PRESENCE_FILE` to `env` in `~/.claude/settings.json`, then restart your Claude Code sessions.

On WSL or a Linux SSH host:

```json
{
  "env": {
    "CLAUDE_CLIENT_PRESENCE_FILE": "/run/user/1000/claude-client-present"
  }
}
```

On Windows, replacing `<user>` with your user folder:

```json
{
  "env": {
    "CLAUDE_CLIENT_PRESENCE_FILE": "C:\\Users\\<user>\\AppData\\Local\\claude-client-present"
  }
}
```

**If your user ID on the remote host is not 1000** (check with `id -u`), use that number in the path above. Then connect VS Code to the host, run **Preferences: Open Remote Settings (JSON) (&lt;host&gt;)**, and give the extension the same path:

```json
{
  "presenceMarker.path": "/run/user/1001/claude-client-present"
}
```

If the host has no `/run/user/<user ID>` directory, choose another path that you can write to, and set it in both places in the same way.

**If the SSH host runs Windows**, put both of these in the Remote settings of that host. Without `presenceMarker.path`, the extension does not create the marker file.

```json
{
  "claudeCode.environmentVariables": [
    { "name": "CLAUDE_CLIENT_PRESENCE_FILE", "value": "C:\\Users\\<user>\\AppData\\Local\\claude-client-present" }
  ],
  "presenceMarker.path": "C:\\Users\\<user>\\AppData\\Local\\claude-client-present"
}
```

**If you share one `settings.json` between Windows and a remote host**, the file can hold only one of the two paths. In that case, do not set the variable in `settings.json`. Set it in VS Code instead: in the user settings for Windows, and in the Remote settings for each host. The VS Code settings apply to Claude Code in the side bar and in editor tabs, but not to Claude Code in the terminal.

In the Remote settings of a host:

```json
{
  "claudeCode.environmentVariables": [
    { "name": "CLAUDE_CLIENT_PRESENCE_FILE", "value": "/run/user/1000/claude-client-present" }
  ]
}
```

In the user settings on Windows:

```json
{
  "claudeCode.environmentVariables": [
    { "name": "CLAUDE_CLIENT_PRESENCE_FILE", "value": "C:\\Users\\<user>\\AppData\\Local\\claude-client-present" }
  ]
}
```

### 4. Check that it works

Check all three parts:

- **Extension**: open a folder in VS Code, run **Claude Code: Open in New Tab** from the Command Palette, and type something in that tab. Then open the Output panel and choose **Presence Marker**. Within 20 seconds, the last line should say `Updating the marker file`. If it says something else, that line tells you why the marker file is not being updated.
- **Plugin**: run `claude plugin list` on the machine where Claude Code runs. It should show `presence-marker@presence-marker` as `enabled`. Without the plugin, nothing removes an old marker file, and notifications stop coming even when you are away.
- **Marker file path**: ask Claude Code to run `echo "$CLAUDE_CLIENT_PRESENCE_FILE"`. It should print the path from step 3.

You get notifications again for questions and permission prompts that appear more than about a minute after you leave the Claude Code tab, or more than about 5 minutes after your last keyboard or mouse input. To change the 5 minutes, set `presenceMarker.idleMinutes` in your user settings.

## Limitations

- Only notifications for questions and permission prompts are skipped.
- The extension can tell that you are at a chat only when the chat is open in an editor tab. If you use Claude Code only in the side bar or in a terminal, notifications come as usual. While a chat tab is in front, using the side bar or the terminal of the same window counts as using the chat.
- While the diff tab that Claude Code opens to ask about an edit is in front, you count as away from the chat. If you look at it for more than about a minute, you may get notifications even though you are at your desk.
- While you use one chat, notifications are skipped for all chats on the same machine, because they share one marker file.
- Sessions started with `claude remote-control` (server mode) send notifications even while the marker file exists.
- If a question or permission prompt appears while the marker file still exists, you may never get a notification for that question or prompt, however long you stay away. This can happen when it appears within about a minute after you leave the Claude Code tab, when it appears within about 5 minutes after you stop using your PC, or when the connection drops while it is on screen.
- Claude Code on Windows without Git Bash is not supported. The plugin cannot remove an old marker file there, so notifications may stop coming even when you are away.
- Not tested: Dev Containers, Codespaces, and Claude Code on macOS.

[SPEC.md](SPEC.md) (in Japanese) describes the behavior in detail.

## Update

Install the new `.vsix` file the same way as the first one. For the plugin, run both commands, then restart your Claude Code sessions:

```
claude plugin marketplace update presence-marker
claude plugin update presence-marker@presence-marker
```

## License

[MIT](LICENSE) © 2026 Masafumi NAKANE
