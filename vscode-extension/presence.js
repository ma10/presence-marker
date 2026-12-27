'use strict';

// vscode に依存しない判定。Vitest から直接確かめるために分ける

const DEFAULT_IDLE_MINUTES = 5;
const MIN_IDLE_MINUTES = 2;

/** プラグインのフックがマーカーを消すまでの時間（plugin/hooks/presence-expire.sh の max_age） */
const EXPIRE_MS = 60_000;

/** PowerShell の応答は、約 25 日ごとに折り返す 31 ビットの時刻の差 */
const TICK_RANGE_MS = 2 ** 31;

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
 * マーカーを更新するか。更新をやめてもフックの期限までは在席とみなされるので、
 * その分だけ早くやめて、最後の操作から idleMinutes 以内に不在になるようにする
 */
function shouldRefresh(idleMs, idleMinutes) {
  return idleMs < idleMinutes * 60_000 - EXPIRE_MS;
}

/** Windows の %NAME% を環境変数の値にする。無い変数はそのまま残す */
function expandEnv(text, env) {
  return text.replace(/%([^%]+)%/g, (whole, name) => env[name] ?? whole);
}

/**
 * マーカーの置き場所を決める。接続先のあるウィンドウでは接続先、無いウィンドウでは手元の PC に置く。
 *
 * - `{ kind: 'none' }`: 置かない（接続先でフォルダーを開いていない、localPath が空）
 * - `{ kind: 'invalid', setting, value }`: 設定の値が絶対パスでない
 * - `{ kind: 'remote', folderUri, path }`: folderUri の接続先の path に置く
 * - `{ kind: 'local', path }`: 手元の PC の path に置く
 */
function resolveTarget({ remoteName, folders, path, localPath, env }) {
  if (remoteName) {
    const folder = folders?.find(({ uri }) => uri.scheme === 'vscode-remote');
    if (!folder) return { kind: 'none' };
    if (typeof path !== 'string' || !path.startsWith('/')) {
      return { kind: 'invalid', setting: 'presenceMarker.path', value: path };
    }
    return { kind: 'remote', folderUri: folder.uri, path };
  }

  if (localPath === '') return { kind: 'none' };
  const expanded = typeof localPath === 'string' ? expandEnv(localPath, env) : '';
  if (!/^[A-Za-z]:[\\/]/.test(expanded)) {
    return { kind: 'invalid', setting: 'presenceMarker.localPath', value: localPath };
  }
  return { kind: 'local', path: expanded };
}

module.exports = { parseIdleMs, normalizeIdleMinutes, shouldRefresh, resolveTarget };
