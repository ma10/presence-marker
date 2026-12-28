import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const hook = path.join(root, 'plugin/hooks/presence-expire.sh');
const tmpRoot = path.join(root, 'tests/.tmp');

let dir;

beforeEach(() => {
  fs.mkdirSync(tmpRoot, { recursive: true });
  dir = fs.mkdtempSync(path.join(tmpRoot, 'expire-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

function runHook(marker) {
  // LC_ALL のロケールがマシンに無いと、bash 自身が stderr に警告を出すので固定する
  const env = { ...process.env, LC_ALL: 'C' };
  delete env.CLAUDE_CLIENT_PRESENCE_FILE;
  if (marker !== undefined) env.CLAUDE_CLIENT_PRESENCE_FILE = marker;
  const { status, stdout, stderr } = spawnSync('bash', [hook], { env, encoding: 'utf8', input: '{}' });
  return { status, stdout, stderr };
}

function setAge(file, seconds) {
  const mtime = Date.now() / 1000 - seconds;
  fs.utimesSync(file, mtime, mtime);
}

function createMarker(name, ageSeconds) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, 'marker');
  setAge(file, ageSeconds);
  return file;
}

// 出力があると、Claude Code に解釈されたり画面に表示されたりする
const silentSuccess = { status: 0, stdout: '', stderr: '' };

describe('presence-expire.sh', () => {
  describe('消すマーカー', () => {
    it.each([
      ['期限の 60 秒を過ぎた', 65],
      ['5 分前の', 300],
      ['時計が戻って未来の日時になった', -300],
    ])('%sマーカーを消す', (_label, age) => {
      const marker = createMarker('marker', age);

      const result = runHook(marker);

      expect(result).toEqual(silentSuccess);
      expect(fs.existsSync(marker)).toBe(false);
    });

    it.each(['在席 の マーカー', "it's $HOME [a]"])('パスが「%s」でも消す', (name) => {
      const marker = createMarker(name, 300);
      const neighbor = createMarker('neighbor', 300);

      const result = runHook(marker);

      expect(result).toEqual(silentSuccess);
      expect(fs.existsSync(marker)).toBe(false);
      expect(fs.existsSync(neighbor)).toBe(true);
    });

    it('シンボリックリンクは、リンク先の日時で判定してリンクだけを消す', () => {
      const target = createMarker('target', 300);
      const link = path.join(dir, 'link');
      fs.symlinkSync(target, link);

      const result = runHook(link);

      expect(result).toEqual(silentSuccess);
      expect(fs.readdirSync(dir)).toEqual(['target']);
    });
  });

  describe('残すマーカー', () => {
    it.each([
      ['書いたばかりの', 0],
      ['期限より前の', 50],
    ])('%sマーカーを残す', (_label, age) => {
      const marker = createMarker('marker', age);

      const result = runHook(marker);

      expect(result).toEqual(silentSuccess);
      expect(fs.readFileSync(marker, 'utf8')).toBe('marker');
    });
  });

  describe('何もしない場合', () => {
    it.each([
      ['環境変数が無い', undefined],
      ['環境変数が空', ''],
    ])('%sときは、出力なしで成功する', (_label, value) => {
      const result = runHook(value);

      expect(result).toEqual(silentSuccess);
    });

    it('マーカーが無いときは、出力なしで成功する', () => {
      const result = runHook(path.join(dir, 'missing'));

      expect(result).toEqual(silentSuccess);
    });

    it('マーカーがディレクトリーのときは消さない', () => {
      const marker = path.join(dir, 'marker');
      fs.mkdirSync(marker);
      setAge(marker, 300);

      const result = runHook(marker);

      expect(result).toEqual(silentSuccess);
      expect(fs.existsSync(marker)).toBe(true);
    });

    it('リンク切れのシンボリックリンクは消さない', () => {
      const link = path.join(dir, 'link');
      fs.symlinkSync(path.join(dir, 'missing'), link);

      const result = runHook(link);

      expect(result).toEqual(silentSuccess);
      expect(fs.readdirSync(dir)).toEqual(['link']);
    });
  });

  // root は権限によらず消せて、Windows は chmod で削除を止められないので、失敗を再現できない
  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('消せなくても、出力なしで成功する', () => {
    const locked = path.join(dir, 'locked');
    fs.mkdirSync(locked);
    const marker = createMarker('locked/marker', 300);
    fs.chmodSync(locked, 0o555);

    const result = runHook(marker);
    const remains = fs.existsSync(marker);
    fs.chmodSync(locked, 0o755);

    expect(result).toEqual(silentSuccess);
    expect(remains).toBe(true);
  });
});
