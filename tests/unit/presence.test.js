import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  isClaudeInFront,
  parseIdleMs,
  normalizeIdleMinutes,
  shouldRefresh,
  resolveTarget,
} = require('../../vscode-extension/presence.js');

describe('isClaudeInFront', () => {
  it.each([
    [true, 'mainThreadWebview-claudeVSCodePanel', true],
    [true, 'claudeVSCodePanel', true],
    [false, 'mainThreadWebview-claudeVSCodePanel', false],
    [true, 'mainThreadWebview-claudePlanPreview', false],
    [true, 'mainThreadWebview-claudeVSCodePanel2', false],
    [true, '', false],
    [true, undefined, false],
  ])('ウィンドウの前面が %s、タブの種類が %j なら %s', (focused, viewType, expected) => {
    expect(isClaudeInFront({ focused, viewType })).toBe(expected);
  });
});

describe('parseIdleMs', () => {
  it.each([
    ['0', 0],
    ['1234', 1234],
    [' 1234\r', 1234],
  ])('%j を %d ミリ秒と読む', (line, expected) => {
    expect(parseIdleMs(line)).toBe(expected);
  });

  it('時刻が折り返して負になった差を、正しい値に直す', () => {
    // 折り返しの 500 ミリ秒前に操作し、1000 ミリ秒後に調べた
    const line = String(500 - (2 ** 31 - 500));

    expect(parseIdleMs(line)).toBe(1000);
  });

  it.each(['', 'error', '12.5', '1e3', '12 34', 'NaN'])('%j は null にする', (line) => {
    expect(parseIdleMs(line)).toBeNull();
  });
});

describe('normalizeIdleMinutes', () => {
  it.each([
    [5, 5],
    [2, 2],
    [2.5, 2.5],
    [1.9, 2],
    [0, 2],
    [-1, 2],
  ])('%d 分を %d 分にする', (value, expected) => {
    expect(normalizeIdleMinutes(value)).toBe(expected);
  });

  it.each([[undefined], [null], ['3'], [Number.NaN], [Number.POSITIVE_INFINITY]])('数値でない %j は 5 分にする', (value) => {
    expect(normalizeIdleMinutes(value)).toBe(5);
  });
});

describe('shouldRefresh', () => {
  it.each([
    [0, 5, true],
    [239_999, 5, true],
    [240_000, 5, false],
    [59_999, 2, true],
    [60_000, 2, false],
  ])('無操作 %d ミリ秒、設定 %d 分なら %s', (idleMs, idleMinutes, expected) => {
    expect(shouldRefresh(idleMs, idleMinutes)).toBe(expected);
  });
});

describe('resolveTarget', () => {
  const remote = { uri: { scheme: 'vscode-remote', authority: 'wsl+example', path: '/home/example/project' } };
  const file = { uri: { scheme: 'file' } };
  const base = {
    remoteName: undefined,
    folders: undefined,
    path: '/run/user/1000/marker',
    localPath: '%LOCALAPPDATA%\\marker',
    env: { LOCALAPPDATA: 'C:\\Users\\example\\AppData\\Local' },
  };

  describe('接続先のあるウィンドウ', () => {
    it('最初の接続先のフォルダーを使う', () => {
      const target = resolveTarget({ ...base, remoteName: 'wsl', folders: [file, remote] });

      expect(target).toEqual({ kind: 'remote', folderUri: remote.uri, path: '/run/user/1000/marker' });
    });

    it.each([
      ['フォルダーを開いていない', undefined],
      ['フォルダーが 0 件の', []],
      ['接続先のフォルダーが無い', [file]],
    ])('%sときは置かない', (_label, folders) => {
      expect(resolveTarget({ ...base, remoteName: 'wsl', folders })).toEqual({ kind: 'none' });
    });

    it.each([[''], ['~/marker'], ['run/marker'], ['C:\\marker'], [null], [['/run/marker']]])('path が %j なら無効にする', (path) => {
      const target = resolveTarget({ ...base, remoteName: 'ssh-remote', folders: [remote], path });

      expect(target).toEqual({ kind: 'invalid', setting: 'presenceMarker.path', value: path });
    });

    describe('接続先が Windows', () => {
      const windows = { uri: { scheme: 'vscode-remote', authority: 'ssh-remote+example', path: '/c:/Users/example/project' } };
      const windowsBase = { ...base, remoteName: 'ssh-remote', folders: [windows] };

      it.each([
        ['C:\\Users\\example\\在席 の マーカー', '/C:/Users/example/在席 の マーカー'],
        ['d:/marker', '/d:/marker'],
        ['/C:/marker', '/C:/marker'],
        ['C:\\100%\\marker', '/C:/100%/marker'],
      ])('path が %j なら %j に置く', (path, expected) => {
        const target = resolveTarget({ ...windowsBase, path });

        expect(target).toEqual({ kind: 'remote', folderUri: windows.uri, path: expected });
      });

      it.each([
        ['/run/user/1000/claude-client-present'],
        ['\\marker'],
        ['C:marker'],
        ['\\\\server\\share\\marker'],
        [''],
        [null],
        [['C:\\marker']],
      ])('path が %j なら、ドライブ文字が要ることを添えて無効にする', (path) => {
        const target = resolveTarget({ ...windowsBase, path });

        expect(target).toEqual({ kind: 'invalid', setting: 'presenceMarker.path', value: path, needsDrive: true });
      });

      it.each([
        ['C:\\Users\\%USERNAME%\\marker', '%USERNAME%'],
        ['/C:/Users/%USERNAME%/marker', '%USERNAME%'],
        ['%LOCALAPPDATA%\\marker', '%LOCALAPPDATA%'],
        ['%SystemDrive%\\%USERNAME%\\marker', '%SystemDrive%'],
      ])('path が %j なら、使えない環境変数 %j を添えて無効にする', (path, unsupportedEnv) => {
        const target = resolveTarget({ ...windowsBase, path });

        expect(target).toEqual({ kind: 'invalid', setting: 'presenceMarker.path', value: path, unsupportedEnv });
      });

      it.each(['/D:/project', '/c:/', '//server/share/project'])('開いているフォルダーが %j でも、Windows とみなす', (path) => {
        const folders = [{ uri: { ...windows.uri, path } }];

        expect(resolveTarget({ ...windowsBase, folders })).toMatchObject({ kind: 'invalid', needsDrive: true });
      });
    });

    it.each(['/c/project', '/cd:/project', '/home/c:/project'])('開いているフォルダーが %j なら、Windows とみなさない', (path) => {
      const folders = [{ uri: { ...remote.uri, path } }];

      expect(resolveTarget({ ...base, remoteName: 'ssh-remote', folders })).toMatchObject({ kind: 'remote', path: base.path });
    });
  });

  describe('接続先の無いウィンドウ', () => {
    it('フォルダーを開いていなくても、手元の PC に置く', () => {
      expect(resolveTarget(base)).toEqual({ kind: 'local', path: 'C:\\Users\\example\\AppData\\Local\\marker' });
    });

    it.each(['D:\\在席 の マーカー', 'd:/marker'])('localPath が %j ならそのまま使う', (localPath) => {
      expect(resolveTarget({ ...base, localPath })).toEqual({ kind: 'local', path: localPath });
    });

    it('localPath が空なら置かない', () => {
      expect(resolveTarget({ ...base, localPath: '' })).toEqual({ kind: 'none' });
    });

    it.each([['marker'], ['\\marker'], ['C:marker'], ['\\\\server\\share\\marker'], ['/run/marker'], [null], [['C:\\marker']], [['C:\\a', 'b']]])(
      'localPath が %j なら無効にする',
      (localPath) => {
        const target = resolveTarget({ ...base, localPath });

        expect(target).toEqual({ kind: 'invalid', setting: 'presenceMarker.localPath', value: localPath });
      },
    );

    it.each(['%MISSING%\\marker', 'C:\\%MISSING%\\marker', '%LOCALAPPDATA%\\%MISSING%\\%OTHER%'])(
      'localPath が %j なら、無い環境変数の名前を添えて無効にする',
      (localPath) => {
        const target = resolveTarget({ ...base, localPath });

        expect(target).toEqual({
          kind: 'invalid',
          setting: 'presenceMarker.localPath',
          value: localPath,
          missingEnv: 'MISSING',
        });
      },
    );
  });
});
