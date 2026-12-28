// Copyright (c) 2026 Masafumi NAKANE
// SPDX-License-Identifier: MIT

'use strict';

const { spawn } = require('node:child_process');
const path = require('node:path');
const readline = require('node:readline');

// 標準入力の 1 行ごとに、最後のキーボードかマウスの操作からのミリ秒を 1 行返す。
// 標準入力が閉じると終了するので、VS Code が異常終了してもプロセスは残らない。
// Add-Type に失敗したまま応答を待たせないよう、エラーが出たら終わる
const SCRIPT = `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Add-Type -Namespace P -Name I -MemberDefinition '[StructLayout(LayoutKind.Sequential)] public struct L { public uint s; public uint t; } [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref L l);'
while ($null -ne [Console]::In.ReadLine()) {
  $l = New-Object P.I+L
  $l.s = 8
  if ([P.I]::GetLastInputInfo([ref]$l)) {
    [Console]::Out.WriteLine([int64](([uint32]([Environment]::TickCount -band 0x7fffffff)) - ($l.t -band 0x7fffffff)))
  } else {
    [Console]::Out.WriteLine('error')
  }
}
`;

const POWERSHELL_ARGS = [
  '-NoProfile',
  '-NonInteractive',
  '-EncodedCommand',
  Buffer.from(SCRIPT, 'utf16le').toString('base64'),
];

/** PATH や作業ディレクトリーにある別の powershell.exe を起動しないよう、絶対パスで指す */
function powershellPath(env) {
  return path.win32.join(env.SystemRoot ?? 'C:\\Windows', 'System32\\WindowsPowerShell\\v1.0\\powershell.exe');
}

/** 1 行書くと 1 行返す常駐のプロセス。終わったら起動し直さず、以後の問い合わせは失敗にする */
class IdleQuery {
  #child;
  #pending = null;
  #failure = null;

  constructor(command, args = POWERSHELL_ARGS) {
    this.#child = spawn(command, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    /** プロセスが終わるか、起動に失敗すると解決する */
    this.closed = new Promise((resolve) => {
      this.#child.once('error', (error) => resolve(this.#fail(error)));
      this.#child.once('close', (code) => resolve(this.#fail(new Error(`exit code ${code}`))));
    });
    // 書き込みの失敗はプロセスの終了でも分かるので、ここでは未処理の例外になるのを防ぐだけ
    this.#child.stdin.on('error', () => {});
    readline.createInterface({ input: this.#child.stdout }).on('line', (line) => {
      this.#pending?.resolve(line);
      this.#pending = null;
    });
  }

  /** 応答の 1 行を返す。前の応答が届くまで、次を呼ばないこと */
  ask() {
    if (this.#failure) return Promise.reject(this.#failure);
    return new Promise((resolve, reject) => {
      this.#pending = { resolve, reject };
      this.#child.stdin.write('\n');
    });
  }

  dispose() {
    this.#child.stdin.end();
  }

  #fail(error) {
    this.#failure ??= error;
    this.#pending?.reject(this.#failure);
    this.#pending = null;
  }
}

module.exports = { IdleQuery, powershellPath };
