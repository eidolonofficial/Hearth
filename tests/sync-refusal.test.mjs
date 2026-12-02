// sync-bundles.mjs must refuse a source whose files an install would not find. A disposable copy of the script
// runs against two tiny made-up source repositories, with its pins moved to their commits, so this needs neither
// the real .ci-source checkouts nor the network, and it never touches the real skills/ or vendor-lock.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const script = readFileSync(join(root, 'scripts/sync-bundles.mjs'), 'utf8');
// Entry names the bundled installer leaves out at any depth, and file names npm leaves out of a package.
const SKIPPED = ['.claude', '.github', '.eidolon', '.venv', '__pycache__', 'node_modules', '.ci-evidence', 'build.eidolon-stage-1'];
const UNPACKED = ['.gitignore', '.npmignore'];

function temp(t) { const p = mkdtempSync(join(tmpdir(), 'hearth-sync-')); t.after(() => rmSync(p, { recursive: true, force: true })); return p; }
function put(dir, rel, text = 'fixture ' + rel + '\n') { mkdirSync(dirname(join(dir, rel)), { recursive: true }); writeFileSync(join(dir, rel), text); }
function git(cwd, ...args) {
  const r = spawnSync('git', ['-C', cwd, '-c', 'user.name=Hearth test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8', timeout: 60000 });
  assert.equal(r.status, 0, 'git ' + args.join(' ') + ': ' + r.stderr);
  return r.stdout.trim();
}
// -f: a global ignore file on the machine must not keep a fixture file out of the commit.
function commit(source) { git(source, 'add', '-A', '-f'); git(source, 'commit', '-q', '-m', 'fixture'); return git(source, 'rev-parse', 'HEAD'); }
function sync(dir, pins, ...args) {
  const moved = script.replace(/eidolon: '[0-9a-f]{40}', setup: '[0-9a-f]{40}'/, `eidolon: '${pins.eidolon}', setup: '${pins.setup}'`);
  assert.notEqual(moved, script, 'the pins line of scripts/sync-bundles.mjs has a new shape; move this pattern with it');
  put(dir, 'scripts/sync-bundles.mjs', moved);
  return spawnSync(process.execPath, [join(dir, 'scripts/sync-bundles.mjs'), ...args], { cwd: dir, encoding: 'utf8', timeout: 120000 });
}

// A copy of Hearth that holds nothing but two source repositories, each with one skill file.
function fixture(t) {
  const dir = temp(t), source = name => join(dir, '.ci-source', name);
  for (const name of ['eidolon', 'setup']) { put(source(name), 'SKILL.md'); git(source(name), 'init', '-q'); }
  return { dir, source };
}

test('sync refuses a source with files an install would not find, names each one, and writes nothing', t => {
  const { dir, source } = fixture(t);
  put(source('eidolon'), 'references/guide.md');
  // At the root these are left out by the recorded exclude pattern, as before. That is not a refusal.
  for (const rel of ['.claude/settings.json', '.github/workflows/ci.yml', '.eidolon/state.json', '.gitignore']) put(source('eidolon'), rel);
  const pins = { eidolon: commit(source('eidolon')), setup: commit(source('setup')) };
  let r = sync(dir, pins);
  assert.equal(r.status, 0, r.stderr);
  const lockFile = join(dir, 'vendor-lock.json'), good = readFileSync(lockFile);
  assert.deepEqual(Object.keys(JSON.parse(good).files), ['eidolon/SKILL.md', 'eidolon/references/guide.md', 'setup/SKILL.md']);
  assert.equal(sync(dir, pins, '--check').status, 0);

  // The same names below the root: the installer or npm would drop them after the lock had listed them.
  const bad = [...SKIPPED.map(name => 'references/templates/' + name + '/file.txt'), ...UNPACKED.map(name => 'references/templates/' + name)];
  for (const rel of bad) put(source('eidolon'), rel);
  pins.eidolon = commit(source('eidolon'));
  for (const args of [[], ['--check']]) {
    r = sync(dir, pins, ...args);
    assert.notEqual(r.status, 0, 'sync ' + args.join(' ') + ' accepted the source');
    assert.match(r.stderr, /Source eidolon cannot be bundled/);
    assert.match(r.stderr, /Locked source file is missing/);
    for (const rel of bad) assert.ok(r.stderr.includes('\n  ' + rel + ' ('), 'the refusal does not name ' + rel + ':\n' + r.stderr);
    assert.match(r.stderr, /templates\/\.claude\/file\.txt \(the bundled installer skips every entry named \.claude\)/);
    assert.match(r.stderr, /templates\/\.gitignore \(npm leaves \.gitignore files out of a published package\)/);
    assert.doesNotMatch(r.stderr, /guide\.md|SKILL\.md/, 'a file that installs fine was named');
  }
  // Refused before the first write: the lock and the bundle of the last good run are still there, unchanged.
  assert.ok(readFileSync(lockFile).equals(good));
  assert.ok(existsSync(join(dir, 'skills/eidolon/references/guide.md')));
  assert.equal(existsSync(join(dir, 'skills/eidolon/references/templates')), false);
});

test('a refusal in the second source leaves the bundle of the first as it was', t => {
  const { dir, source } = fixture(t);
  const pins = { eidolon: commit(source('eidolon')), setup: commit(source('setup')) };
  assert.equal(sync(dir, pins).status, 0);
  const lockFile = join(dir, 'vendor-lock.json'), good = readFileSync(lockFile), skill = join(dir, 'skills/eidolon/SKILL.md'), before = readFileSync(skill);
  // Eidolon moves to a new, sound commit. Setup moves to one that must be refused.
  put(source('eidolon'), 'SKILL.md', 'a newer skill\n');
  put(source('setup'), 'references/.claude/settings.json');
  Object.assign(pins, { eidolon: commit(source('eidolon')), setup: commit(source('setup')) });
  const r = sync(dir, pins);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /Source setup cannot be bundled/);
  assert.ok(readFileSync(skill).equals(before), 'the eidolon bundle was rewritten before the setup source was refused');
  assert.ok(readFileSync(lockFile).equals(good));
});

test('each folder name sync refuses is one the bundled installer leaves out of an install', async t => {
  const { inventory } = await import('../skills/eidolon/scripts/install.mjs');
  const dir = temp(t);
  put(dir, 'SKILL.md');
  for (const name of SKIPPED) put(dir, 'references/templates/' + name + '/file.txt');
  assert.deepEqual([...inventory(dir, true).keys()], ['SKILL.md'], 'the bundled installer now keeps one of these; move the list in scripts/sync-bundles.mjs with it');
});
