# presence-marker

[日本語](README.ja.md)

Keeps a marker file while you are using a Claude Code chat tab in VS Code on your Windows PC, so that Claude Code can skip push notifications for questions and permission prompts. When you move to another tab, window, or app, or leave your desk, notifications come as usual, so you do not forget that Claude is waiting for you. It works with Claude Code running on a remote host (WSL or a Linux host connected over SSH) or on the PC itself.

It has two parts:

- A VS Code extension that runs on your PC. It refreshes the marker file while a Claude Code chat tab is in front and you are using the keyboard or mouse. In a window connected to WSL or a Linux SSH host the file goes on the remote host; in any other window it goes on your PC.
- A Claude Code plugin that removes the marker file once it is no longer being refreshed, so notifications come back even if the connection drops.

Claude Code itself decides whether to send a notification. It looks for the file named by the `CLAUDE_CLIENT_PRESENCE_FILE` environment variable.

## Requirements

- A Windows PC with VS Code 1.151 or later. On other systems the extension does nothing.
- Claude Code 2.1.295 or later. You need both the [Claude Code extension for VS Code](https://code.claude.com/docs/en/vs-code) and the `claude` command in your terminal. The extension does not add that command, so [install the CLI](https://code.claude.com/docs/en/setup) too.
- Git Bash, which comes with [Git for Windows](https://git-scm.com/downloads/win), if you run Claude Code directly on Windows. The plugin uses it to remove old marker files. You do not need it if you run Claude Code only on WSL or a Linux SSH host.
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

Do the same with any other path you can write to if the host has no `/run/user/<user ID>` directory.

**If you share one `settings.json` between Windows and a remote host**, it can hold only one of the two paths. Leave the variable out of it and set it in VS Code instead, in the user settings for Windows and in the Remote settings for each host. This reaches Claude Code in the side bar and in editor tabs, but not in the terminal.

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

- **Extension**: open a folder in VS Code, run **Claude Code: Open in New Tab** from the Command Palette, and type something in that tab. Then open the Output panel and choose **Presence Marker**. Within 20 seconds, the last line should say `Updating the marker file`. If it does not, it tells you why.
- **Plugin**: run `claude plugin list` on the machine where Claude Code runs. It should show `presence-marker@presence-marker` as `enabled`. Without the plugin, nothing removes an old marker file, and notifications stop coming even when you are away.
- **Marker file path**: ask Claude Code to run `echo "$CLAUDE_CLIENT_PRESENCE_FILE"`. It should print the path from step 3.

You get notifications again for questions and permission prompts that appear more than about a minute after you leave the Claude Code tab, or more than about 5 minutes after your last keyboard or mouse input. To change the 5 minutes, set `presenceMarker.idleMinutes` in your user settings.

## Limitations

- Only notifications for questions and permission prompts are skipped.
- Only chats in editor tabs count. If you use Claude Code only in the side bar or in a terminal, notifications come as usual. While a chat tab is in front, using the side bar or the terminal of the same window counts as using the chat.
- While the diff tab that Claude Code opens to ask about an edit is in front, you count as away from the chat. If you look at it for more than about a minute, you may get notifications even though you are at your desk.
- While you use one chat, notifications are skipped for all chats on the same machine, because they share one marker file.
- Sessions started with `claude remote-control` (server mode) send notifications even while the marker file exists.
- If the marker file is still there when a question or permission prompt appears, you may never get a notification for that one, however long you stay away. This applies to anything that appears within about a minute after you leave the Claude Code tab or within about 5 minutes after you stop using your PC, and to anything already on screen when the connection drops.
- Claude Code on Windows without Git Bash is not supported. The plugin cannot remove an old marker file there, so notifications may stop coming even when you are away.
- Not tested: Windows SSH hosts, Dev Containers, Codespaces, and Claude Code on macOS.

[SPEC.md](SPEC.md) (in Japanese) describes the behavior in detail.

## Update

Install the new `.vsix` file the same way as the first one. For the plugin, run both commands, then restart your Claude Code sessions:

```
claude plugin marketplace update presence-marker
claude plugin update presence-marker@presence-marker
```

## License

[MIT](LICENSE)
