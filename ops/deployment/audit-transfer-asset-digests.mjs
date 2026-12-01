import { closeSync, constants, fstatSync, openSync, readSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const SOURCE = ['Xpotato1024/xpotato-site', 190472511];
const DESTINATION = ['xpotato-site/xpotato-site', 362107190];
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_RELEASES = 4096;
const MAX_ASSETS = 16384;
const BLOCKED = '確認保留。入力の読み取り、必須項目、形式、または対象条件を確認できません。';
const DIFFERENT = '確認保留。採取されたメタデータに差異があります。';
const USAGE = '使い方\n  node ops/deployment/audit-transfer-asset-digests.mjs baseline <before.json>\n  node ops/deployment/audit-transfer-asset-digests.mjs compare <before.json> <after.json>';

class Difference extends Error {}

function requireEvidence(condition) {
  if (!condition) throw new Error(BLOCKED);
}

function requireMatch(condition) {
  if (!condition) throw new Difference(DIFFERENT);
}

function fields(value, keys) {
  requireEvidence(value !== null && typeof value === 'object' && !Array.isArray(value));
  requireEvidence(Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)));
}

function validId(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function validLabel(value) {
  return typeof value === 'string' && value.length <= 1024 && value.trim().length > 0 && !/[\u0000-\u001f\u007f]/.test(value);
}

function inspect(snapshot, [slug, ownerId]) {
  fields(snapshot, ['repo', 'main', 'releases']);
  const { repo, main, releases } = snapshot;
  fields(repo, ['id', 'full_name', 'owner_id', 'default_branch', 'visibility']);
  requireEvidence(repo.id === 1179212752 && repo.full_name === slug && repo.owner_id === ownerId);
  requireEvidence(repo.default_branch === 'main' && repo.visibility === 'public');
  fields(main, ['sha', 'protected']);
  requireEvidence(main.protected === true && typeof main.sha === 'string' && main.sha.length === 40 && /^[0-9a-f]+$/.test(main.sha));
  requireEvidence(Array.isArray(releases) && releases.length > 0 && releases.length <= MAX_RELEASES);

  const releaseTags = new Map();
  const tags = new Set();
  const assets = new Map();
  for (const release of releases) {
    fields(release, ['id', 'tag_name', 'assets']);
    requireEvidence(validId(release.id) && !releaseTags.has(release.id));
    requireEvidence(validLabel(release.tag_name) && !tags.has(release.tag_name));
    requireEvidence(Array.isArray(release.assets) && release.assets.length <= MAX_ASSETS - assets.size);
    releaseTags.set(release.id, release.tag_name);
    tags.add(release.tag_name);
    const names = new Set();
    for (const asset of release.assets) {
      fields(asset, ['id', 'name', 'size', 'digest']);
      requireEvidence(validId(asset.id) && !assets.has(asset.id));
      requireEvidence(validLabel(asset.name) && !names.has(asset.name));
      requireEvidence(Number.isSafeInteger(asset.size) && asset.size >= 0);
      requireEvidence(typeof asset.digest === 'string' && asset.digest.length === 71 && /^sha256:[0-9a-f]{64}$/.test(asset.digest));
      names.add(asset.name);
      assets.set(asset.id, { parent: release.id, name: asset.name, size: asset.size, digest: asset.digest });
    }
  }
  requireEvidence(assets.size > 0);
  return { sha: main.sha, releaseTags, assets };
}

function counts(record) {
  return { releaseCount: record.releaseTags.size, assetCount: record.assets.size };
}

export function verifyBaseline(snapshot) {
  return counts(inspect(snapshot, SOURCE));
}

export function compareSnapshots(before, after) {
  const a = inspect(before, SOURCE);
  const b = inspect(after, DESTINATION);
  requireMatch(a.sha === b.sha && a.releaseTags.size === b.releaseTags.size && a.assets.size === b.assets.size);
  for (const [id, tag] of a.releaseTags) {
    requireMatch(b.releaseTags.get(id) === tag);
  }
  for (const [id, old] of a.assets) {
    const next = b.assets.get(id);
    requireMatch(next && next.parent === old.parent && next.name === old.name && next.size === old.size && next.digest === old.digest);
  }
  return counts(a);
}

function readLocalBytes(file) {
  const path = resolve(file);
  requireEvidence(extname(path).toLowerCase() === '.json' && !file.includes('://'));
  requireEvidence(!/^[\\/]{2}/.test(file) && !/^[\\/]{2}/.test(path));
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    requireEvidence(stat.isFile() && stat.size > 0 && stat.size <= MAX_BYTES);
    const buffer = Buffer.alloc(stat.size + 1);
    let used = 0;
    while (used < buffer.length) {
      const n = readSync(fd, buffer, used, buffer.length - used, null);
      if (n === 0) break;
      used += n;
    }
    requireEvidence(used === stat.size);
    return buffer.subarray(0, used);
  } finally {
    closeSync(fd);
  }
}

export function runCli(args, readBytes = readLocalBytes) {
  const [mode, ...files] = args;
  const expected = mode === 'baseline' ? 1 : mode === 'compare' ? 2 : 0;
  if (!expected || files.length !== expected) return { code: 2, message: USAGE };
  try {
    const snapshots = files.map(file => {
      const bytes = readBytes(file);
      requireEvidence(bytes.length > 0 && bytes.length <= MAX_BYTES);
      return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    });
    const result = mode === 'baseline' ? verifyBaseline(snapshots[0]) : compareSnapshots(...snapshots);
    const summary = `リリース ${result.releaseCount} 件、資産 ${result.assetCount} 件`;
    const message = mode === 'baseline'
      ? `移管元の記録を確認しました（${summary}）。移管結果は未判定です。`
      : `採取記録の範囲で main の SHA とリリース・資産のメタデータが一致しました（${summary}）。`;
    return { code: 0, message };
  } catch (error) {
    return { code: 1, message: error instanceof Difference ? DIFFERENT : BLOCKED };
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { code, message } = runCli(process.argv.slice(2));
  (code === 0 ? process.stdout : process.stderr).write(message + '\n');
  process.exitCode = code;
}
