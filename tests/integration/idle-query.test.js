import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { IdleQuery, powershellPath } = require('../../vscode-extension/idle-query.js');

// Windows か、Windows のプログラムを動かせる WSL だけにある
const hasPowerShell = spawnSync('powershell.exe', ['-NoProfile', '-Command', 'exit 0']).status === 0;

const open = [];

function createQuery(...args) {
  const query = new IdleQuery(...args);
  open.push(query);
  return query;
}

/** PowerShell の代わりに、node で script を動かす */
const createNodeQuery = (script) => createQuery(process.execPath, ['-e', script]);

afterEach(async () => {
  vi.unstubAllEnvs();
  for (const query of open.splice(0)) {
    query.dispose();
    await query.closed;
  }
});

describe('IdleQuery', () => {
  it('問い合わせのたびに、応答を 1 行ずつ返す', async () => {
    const query = createNodeQuery('let n = 0; process.stdin.on("data", () => console.log(++n))');

    const answers = [await query.ask(), await query.ask()];

    expect(answers).toEqual(['1', '2']);
  });

  it('1 行が分かれて届いても、つないで返す', async () => {
    const query = createNodeQuery(
      'process.stdin.once("data", () => { process.stdout.write("12"); setTimeout(() => process.stdout.write("34\\r\\n"), 50); })',
    );

    expect(await query.ask()).toBe('1234');
  });

  it('起動できなければ、問い合わせが失敗する', async () => {
    const query = createQuery('presence-marker-missing-command', []);

    await expect(query.ask()).rejects.toThrow('ENOENT');
    await expect(query.ask()).rejects.toThrow('ENOENT');
  });

  it('応答の前に終わると、待っている問い合わせも次の問い合わせも失敗する', async () => {
    const query = createNodeQuery('process.stdin.once("data", () => process.exit(3))');

    await expect(query.ask()).rejects.toThrow('exit code 3');
    await expect(query.ask()).rejects.toThrow('exit code 3');
  });

  it.skipIf(!hasPowerShell)('本物の PowerShell が無操作のミリ秒を返し、dispose で終わる', async () => {
    const query = createQuery('powershell.exe');

    const answers = [await query.ask(), await query.ask()];
    query.dispose();
    await query.closed;

    expect(answers).toEqual([expect.stringMatching(/^-?\d+$/), expect.stringMatching(/^-?\d+$/)]);
    await expect(query.ask()).rejects.toThrow('exit code 0');
  }, 20_000);

  it.skipIf(!hasPowerShell)('本物の PowerShell が準備に失敗すると、問い合わせが失敗する', async () => {
    // Add-Type は、一時フォルダーに書けないと失敗する。WSLENV は、WSL から Windows に渡す変数の一覧
    vi.stubEnv('TEMP', 'Q:\\none');
    vi.stubEnv('TMP', 'Q:\\none');
    vi.stubEnv('WSLENV', 'TEMP:TMP');
    const query = createQuery('powershell.exe');

    await expect(query.ask()).rejects.toThrow('exit code 1');
  }, 20_000);
});

describe('powershellPath', () => {
  it.each([
    [{ SystemRoot: 'D:\\Win' }, 'D:\\Win\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'],
    [{}, 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'],
  ])('%j では %s を指す', (env, expected) => {
    expect(powershellPath(env)).toBe(expected);
  });
});
