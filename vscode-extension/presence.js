// Copyright (c) 2026 Masafumi NAKANE
// SPDX-License-Identifier: MIT

'use strict';

// vscode に依存しない判定。Vitest から直接確認するために分ける

const DEFAULT_IDLE_MINUTES = 5;
const MIN_IDLE_MINUTES = 2;

/** プラグインのフックがマーカーを消すまでの時間（plugin/hooks/presence-expire.sh の max_age） */
const EXPIRE_MS = 60_000;

/** PowerShell の応答は、約 25 日ごとに折り返す 31 ビットの時刻の差 */
const TICK_RANGE_MS = 2 ** 31;

/** Claude Code 拡張が、チャットのタブに付ける種類の名前。VS Code は、この前に mainThreadWebview- を付けて返す */
const CLAUDE_TAB_TYPE = 'claudeVSCodePanel';

/**
 * Claude Code のチャットのタブを見ているか。
 * 名前は公開された約束ではないので、変われば false になり、通知が送信される側に倒れる
 */
function isClaudeInFront({ focused, viewType }) {
  return focused && typeof viewType === 'string' && viewType.endsWith(CLAUDE_TAB_TYPE);
}

/** PowerShell の応答の 1 行を、無操作のミリ秒にする。数値でなければ null */
function parseIdleMs(line) {
  const text = line.trim();
  if (!/^-?\d+$/.test(text)) return null;
  const ms = Number(text);
  return ms < 0 ? ms + TICK_RANGE_MS : ms;
}

function normalizeIdleMinutes(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_IDLE_MINUTES;
  return Math.max(value, MIN_IDLE_MINUTES);
}

/**
 * マーカーを更新するか。更新をやめてもフックの期限までは在席中とみなされるので、
 * その分だけ早くやめて、最後の操作から idleMinutes 以内に離席中になるようにする
 */
function shouldRefresh(idleMs, idleMinutes) {
  return idleMs < idleMinutes * 60_000 - EXPIRE_MS;
}

/** Windows の絶対パス。ドライブ文字の無いパスは、ドライブの直下からと解釈されるので含めない */
const DRIVE_PATH = /^[A-Za-z]:[\\/]/;

/** 接続先が Windows か。開いているフォルダーの URI のパスが、/c:/... か //server/share/... になる */
function isWindowsFolder(uri) {
  return /^\/([A-Za-z]:)?\//.test(uri.path);
}

/** Windows の環境変数（%NAME%） */
const ENV_VAR = /%([^%]+)%/g;

/** Windows の %NAME% を環境変数の値にする。無い変数があれば、最初の名前を missingEnv に入れる */
function expandEnv(text, env) {
  let missingEnv;
  const expanded = text.replace(ENV_VAR, (whole, name) => {
    if (env[name] === undefined) missingEnv ??= name;
    return env[name] ?? whole;
  });
  return { expanded, missingEnv };
}

/**
 * マーカーの置き場所を決める。接続先のあるウィンドウでは接続先、無いウィンドウでは手元の PC に置く。
 *
 * - `{ kind: 'none' }`: 置かない（接続先でフォルダーを開いていない、localPath が空）
 * - `{ kind: 'invalid', setting, value, missingEnv, unsupportedEnv, needsDrive }`: 設定の値が使えない。
 *   無い環境変数を含むときは、missingEnv にその名前が入る。
 *   接続先が Windows で、環境変数を含むときは unsupportedEnv に %NAME% の形で入り、
 *   ドライブ文字で始まらないときは needsDrive が true になる
 * - `{ kind: 'remote', folderUri, path }`: folderUri の接続先の path（URI のパスの形）に置く
 * - `{ kind: 'local', path }`: 手元の PC の path に置く
 */
function resolveTarget({ remoteName, folders, path, localPath, env }) {
  if (remoteName) {
    const folder = folders?.find(({ uri }) => uri.scheme === 'vscode-remote');
    if (!folder) return { kind: 'none' };
    const invalid = { kind: 'invalid', setting: 'presenceMarker.path', value: path };
    if (isWindowsFolder(folder.uri)) {
      if (typeof path !== 'string') return { ...invalid, needsDrive: true };
      // 接続先の環境変数は読めず、そのまま書くと %NAME% という名前のフォルダーができる
      const unsupportedEnv = path.match(ENV_VAR)?.[0];
      if (unsupportedEnv !== undefined) return { ...invalid, unsupportedEnv };
      // URI のパスの形（/C:/...）で書かれていても受け付ける
      const drivePath = path.replace(/^\//, '');
      if (!DRIVE_PATH.test(drivePath)) return { ...invalid, needsDrive: true };
      return { kind: 'remote', folderUri: folder.uri, path: `/${drivePath.replaceAll('\\', '/')}` };
    }
    if (typeof path !== 'string' || !path.startsWith('/')) return invalid;
    return { kind: 'remote', folderUri: folder.uri, path };
  }

  if (localPath === '') return { kind: 'none' };
  const invalid = { kind: 'invalid', setting: 'presenceMarker.localPath', value: localPath };
  if (typeof localPath !== 'string') return invalid;
  const { expanded, missingEnv } = expandEnv(localPath, env);
  if (missingEnv !== undefined) return { ...invalid, missingEnv };
  if (!DRIVE_PATH.test(expanded)) return invalid;
  return { kind: 'local', path: expanded };
}

module.exports = { isClaudeInFront, parseIdleMs, normalizeIdleMinutes, shouldRefresh, resolveTarget };
