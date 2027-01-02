// Copyright (c) 2026 Masafumi NAKANE
// SPDX-License-Identifier: MIT

'use strict';

const vscode = require('vscode');
const { IdleQuery, powershellPath } = require('./idle-query.js');
const { isClaudeInFront, parseIdleMs, normalizeIdleMinutes, shouldRefresh, resolveTarget } = require('./presence.js');

const { t } = vscode.l10n;

/** フックがマーカーを消す期限（60 秒）に、1 回失敗しても間に合う間隔 */
const INTERVAL_MS = 20_000;

/** Claude Code のチャットのタブを前面にして操作している間、マーカーを更新し続ける。マーカーは消さない（消すのは Claude Code のプラグインのフック） */
class PresenceMarker {
  #output;
  #timer;
  #idleQuery = null;
  #busy = false;
  #disposed = false;
  #lastState = '';

  constructor(output) {
    this.#output = output;
    this.#timer = setInterval(() => this.#tick(), INTERVAL_MS);
    this.#tick();
  }

  dispose() {
    this.#disposed = true;
    clearInterval(this.#timer);
    this.#idleQuery?.dispose();
  }

  async #tick() {
    if (this.#busy) {
      this.#report('warn', t('The previous check has not finished yet. Skipping this one.'));
      return;
    }
    this.#busy = true;
    try {
      await this.#refresh();
    } catch (error) {
      // 通信の一時的な不調なら次の回で直るので、画面には表示しない
      this.#report('warn', t('Could not update the marker file: {0}', error.message));
    } finally {
      this.#busy = false;
    }
  }

  async #refresh() {
    const config = vscode.workspace.getConfiguration('presenceMarker');
    const target = resolveTarget({
      remoteName: vscode.env.remoteName,
      folders: vscode.workspace.workspaceFolders,
      path: config.get('path'),
      localPath: config.get('localPath'),
      env: process.env,
    });
    if (target.kind === 'none') return;
    if (target.kind === 'invalid') {
      this.#report('warn', invalidMessage(target));
      return;
    }

    const { state, tabGroups } = vscode.window;
    const viewType = tabGroups.activeTabGroup.activeTab?.input?.viewType;
    if (!isClaudeInFront({ focused: state.focused, viewType })) {
      this.#report('info', t('No Claude Code chat tab in front. Stopped updating the marker file.'));
      return;
    }

    const idleMs = await this.#askIdleMs();
    if (idleMs === null || this.#disposed) return;
    if (!shouldRefresh(idleMs, normalizeIdleMinutes(config.get('idleMinutes')))) {
      this.#report('info', t('No recent input. Stopped updating the marker file.'));
      return;
    }

    const uri = target.kind === 'remote' ? target.folderUri.with({ path: target.path }) : vscode.Uri.file(target.path);
    await vscode.workspace.fs.writeFile(uri, Buffer.from(new Date().toISOString()));
    this.#report('info', t('Updating the marker file: {0}', uri.toString(true)));
  }

  async #askIdleMs() {
    let line;
    try {
      this.#idleQuery ??= new IdleQuery(powershellPath(process.env));
      line = await this.#idleQuery.ask();
    } catch (error) {
      this.#report('error', t('PowerShell stopped. Reload the window to start it again: {0}', error.message));
      return null;
    }
    const idleMs = parseIdleMs(line);
    if (idleMs === null) this.#report('error', t('Unexpected response from PowerShell: {0}', line));
    return idleMs;
  }

  /** 20 秒ごとに同じ行が並ばないよう、状態が変わったときだけ記録する */
  #report(level, message) {
    if (this.#disposed || message === this.#lastState) return;
    this.#lastState = message;
    this.#output[level](message);
  }
}

function invalidMessage({ setting, value, missingEnv, unsupportedEnv, needsDrive }) {
  if (missingEnv !== undefined) {
    return t('{0} contains an unknown environment variable, {1}: {2}', setting, missingEnv, value);
  }
  if (unsupportedEnv !== undefined) {
    return t(
      'On a Windows remote host, {0} cannot contain environment variables ({1}). Set the actual path instead. Current value: {2}',
      setting,
      unsupportedEnv,
      value,
    );
  }
  if (needsDrive) {
    return t(
      'The remote host runs Windows. In its Remote settings, set {0} to a path that starts with a drive letter, such as {1}. Current value: {2}',
      setting,
      'C:\\Users\\<user>\\AppData\\Local\\claude-client-present',
      String(value),
    );
  }
  return t('{0} is not an absolute path: {1}', setting, String(value));
}

function activate(context) {
  // 無操作時間の調べ方を、Windows の分しか用意していない
  if (process.platform !== 'win32') return;
  const output = vscode.window.createOutputChannel('Presence Marker', { log: true });
  context.subscriptions.push(output, new PresenceMarker(output));
}

module.exports = { activate };
