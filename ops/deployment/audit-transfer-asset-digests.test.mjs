import assert from 'node:assert/strict';
import test from 'node:test';
import { compareSnapshots, runCli, verifyBaseline } from './audit-transfer-asset-digests.mjs';

const counts = { releaseCount: 3, assetCount: 3 };
const blocked = /必須項目/;
const different = /メタデータに差異/;

function asset(id, name) {
  return { id, name, size: 8, digest: 'sha256:' + 'a'.repeat(64) };
}

function sample(destination = false) {
  return {
    repo: {
      id: 1179212752,
      full_name: destination ? 'xpotato-site/xpotato-site' : 'Xpotato1024/xpotato-site',
      owner_id: destination ? 362107190 : 190472511,
      default_branch: 'main', visibility: 'public'
    },
    main: { sha: '1'.repeat(40), protected: true },
    releases: [
      { id: 11, tag_name: 'v1', assets: [asset(71, 'site.bin'), asset(72, 'notes.txt')] },
      { id: 12, tag_name: 'v2', assets: [asset(73, 'site.bin')] },
      { id: 13, tag_name: 'v3', assets: [] }
    ]
  };
}

test('移管元単独で件数を確認し、移管先との取り違えを拒む', () => {
  assert.deepEqual(verifyBaseline(sample()), counts);
  assert.throws(() => verifyBaseline(sample(true)), blocked);
  assert.throws(() => compareSnapshots(sample(), sample()), blocked);
  assert.throws(() => compareSnapshots(sample(true), sample()), blocked);
});

test('順序に依存せず、元の配列順を保持する', () => {
  const before = sample();
  const after = sample(true);
  after.releases[0].assets.reverse();
  after.releases.reverse();
  const original = structuredClone([before, after]);
  assert.deepEqual(compareSnapshots(before, after), counts);
  assert.deepEqual([before, after], original);
});

const differences = [
  ['同じサイズで digest が変化', s => { s.releases[0].assets[0].digest = 'sha256:' + 'b'.repeat(64); }],
  ['資産削除', s => s.releases[0].assets.pop()],
  ['資産追加', s => s.releases[2].assets.push(asset(74, 'new.bin'))],
  ['資産 ID 置換', s => { s.releases[0].assets[0].id = 74; }],
  ['資産の親変更', s => s.releases[1].assets.push(s.releases[0].assets.pop())],
  ['資産名変更', s => { s.releases[0].assets[0].name = 'Site.bin'; }],
  ['サイズ変更', s => { s.releases[0].assets[0].size = 0; }],
  ['空リリース削除', s => s.releases.pop()],
  ['リリース ID 置換', s => { s.releases[0].id = 14; }],
  ['タグ変更', s => { s.releases[0].tag_name = 'V1'; }],
  ['main の SHA 変更', s => { s.main.sha = '2'.repeat(40); }]
];
for (const [label, change] of differences) {
  test(label, () => {
    const after = sample(true);
    change(after);
    assert.throws(() => compareSnapshots(sample(), after), different);
  });
}

const invalid = [
  ['digest 欠落', s => { delete s.releases[0].assets[0].digest; }],
  ['digest 不明', s => { s.releases[0].assets[0].digest = null; }],
  ['digest 大文字', s => { s.releases[0].assets[0].digest = 'sha256:' + 'A'.repeat(64); }],
  ['digest 桁不足', s => { s.releases[0].assets[0].digest = 'sha256:1234'; }],
  ['リリース ID 重複', s => { s.releases[1].id = 11; }],
  ['タグ重複', s => { s.releases[1].tag_name = 'v1'; }],
  ['別リリースで資産 ID 重複', s => { s.releases[1].assets[0].id = 71; }],
  ['同一リリースで名前重複', s => { s.releases[0].assets[0].name = 'notes.txt'; }],
  ['不正な資産 ID', s => { s.releases[0].assets[0].id = Number.MAX_SAFE_INTEGER + 1; }],
  ['文字列のリリース ID', s => { s.releases[0].id = '11'; }],
  ['空タグ', s => { s.releases[0].tag_name = ''; }],
  ['空白の名前', s => { s.releases[0].assets[0].name = ' '; }],
  ['過長な名前', s => { s.releases[0].assets[0].name = 'x'.repeat(1025); }],
  ['負のサイズ', s => { s.releases[0].assets[0].size = -1; }],
  ['小数サイズ', s => { s.releases[0].assets[0].size = 0.5; }],
  ['過大なサイズ', s => { s.releases[0].assets[0].size = 2 ** 53; }],
  ['サイズ欠落', s => { delete s.releases[0].assets[0].size; }],
  ['repo ID 不一致', s => { s.repo.id++; }],
  ['owner ID 不一致', s => { s.repo.owner_id = 1; }],
  ['slug 大小文字不一致', s => { s.repo.full_name = s.repo.full_name.toUpperCase(); }],
  ['既定ブランチ不一致', s => { s.repo.default_branch = 'next'; }],
  ['公開状態不一致', s => { s.repo.visibility = 'private'; }],
  ['保護が false', s => { s.main.protected = false; }],
  ['保護が文字列', s => { s.main.protected = 'true'; }],
  ['SHA 形式不正', s => { s.main.sha = 'A'.repeat(40); }],
  ['releases 欠落', s => { delete s.releases; }],
  ['releases が空', s => { s.releases = []; }],
  ['全リリースの資産が空', s => { for (const r of s.releases) r.assets = []; }],
  ['一部の資産一覧が不明', s => { s.releases[2].assets = null; }],
  ['リリース数超過', s => { s.releases = Array(4097).fill(s.releases[0]); }],
  ['資産数超過', s => { s.releases[0].assets = Array(16385).fill(asset(80, 'x')); }],
  ['未知フィールド', s => { s.releases[0].assets[0].extra = '非表示'; }]
];
for (const [label, change] of invalid) {
  test(label, () => {
    const before = sample();
    const after = sample(true);
    change(before);
    change(after);
    assert.throws(() => verifyBaseline(before), blocked);
    assert.throws(() => compareSnapshots(sample(), after), blocked);
  });
}

test('サイズの上下限を含む', () => {
  const s = sample();
  s.releases[0].assets[0].size = 0;
  s.releases[0].assets[1].size = Number.MAX_SAFE_INTEGER;
  assert.deepEqual(verifyBaseline(s), counts);
});

test('CLI は指定された入力だけを使い、単独確認と比較を区別する', () => {
  const reads = [];
  const load = file => {
    reads.push(file);
    return Buffer.from(JSON.stringify(sample(file === 'after.json')));
  };
  const baseline = runCli(['baseline', 'before.json'], load);
  assert.equal(baseline.code, 0);
  assert.match(baseline.message, /リリース 3 件、資産 3 件/);
  assert.match(baseline.message, /移管結果は未判定/);
  assert.deepEqual(reads, ['before.json']);
  const comparison = runCli(['compare', 'before.json', 'after.json'], load);
  assert.equal(comparison.code, 0);
  assert.match(comparison.message, /メタデータが一致/);
  assert.deepEqual(reads, ['before.json', 'before.json', 'after.json']);
});

test('CLI は取得不能、不正な入力、差異を安全に報告する', () => {
  const args = ['baseline', '非表示.json'];
  for (const bytes of [Buffer.alloc(0), Buffer.from('{非表示'), Buffer.from([0xff]), Buffer.from('null'), Buffer.from('[]'), Buffer.alloc(2 * 1024 * 1024 + 1)]) {
    const result = runCli(args, () => bytes);
    assert.equal(result.code, 1);
    assert.match(result.message, blocked);
    assert.doesNotMatch(result.message, /非表示/);
  }
  const failed = runCli(args, () => { throw new Error('非表示'); });
  assert.equal(failed.code, 1);
  assert.doesNotMatch(failed.message, /非表示/);
  const after = sample(true);
  after.main.sha = '3'.repeat(40);
  const compare = () => runCli(['compare', 'a.json', 'b.json'], f => Buffer.from(JSON.stringify(f === 'a.json' ? sample() : after)));
  assert.equal(compare().code, 1);
  assert.match(compare().message, different);
  delete after.releases[0].assets[0].digest;
  assert.match(compare().message, blocked);
});

test('引数の誤りは終了値 2 と両方の用法を返し、入力を開かない', () => {
  for (const args of [[], ['other'], ['baseline'], ['baseline', 'a', 'b'], ['compare', 'a']]) {
    const result = runCli(args, () => assert.fail('入力の読み取り'));
    assert.equal(result.code, 2);
    assert.match(result.message, /baseline <before\.json>/);
    assert.match(result.message, /compare <before\.json> <after\.json>/);
  }
});
