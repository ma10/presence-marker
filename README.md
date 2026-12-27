# presence-marker

[日本語](README.ja.md)

Keeps a marker file while you are using your Windows PC, so that Claude Code can tell you are at your desk and skip mobile push notifications for questions and permission prompts. It works with Claude Code running on a remote host (WSL or SSH) or on the PC itself.

It has two parts:

- A VS Code extension that runs on your PC, checks how long the keyboard and mouse have been idle, and refreshes the marker file while you are active. In a window connected to WSL or SSH the file goes on the remote host; in any other window it goes on your PC.
- A Claude Code plugin that removes the marker file once it is no longer being refreshed, so notifications come back even if the connection drops.

Claude Code itself decides whether to send a notification. It looks for the file named by the `CLAUDE_CLIENT_PRESENCE_FILE` environment variable.

**Status:** in development. There is nothing to install yet.

## License

[MIT](LICENSE)
