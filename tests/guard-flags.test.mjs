// Eidolon 0.3 retired the guard pack, and --guards and --unwire with it. Hearth keeps no gate of its own: both flags reach
// the bundled installer, which refuses each by name and prints the steps that take an old wiring out, and the bundled
// installer refuses a folder that still runs the pack, whichever door asks. These tests run the real wrapper and picker
// against the bundle as it is, and the same files against a stand-in installer that records the options it was given.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { showPlan } from '../scripts/install.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = t => { const p = realpathSync(mkdtempSync(join(tmpdir(), 'hearth-guards-'))); t.after(() => rmSync(p, { recursive: true, force: true })); return p; };
const node = (args, options = {}) => spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 60000, ...options, env: { ...process.env, EIDOLON_UPDATE_CHECK: '0', ...options.env } });
const listing = dir => readdirSync(dir, { recursive: true }).map(String).sort();
// Every refusal names the pinned 0.2.0 command that can still unwire, and the migration note.
const STEPS = /npx -y eidolon-hearth@0\.2\.0 \. --unwire[\s\S]*migrating-from-the-guard-pack\.md/;
const WIRED = join(root, 'skills/eidolon/scripts/fixtures/wired');
// A project as the 0.2.0 installer left it after --guards: its settings run six hook files that 0.3 does not ship.
function wiredProject(t) {
  const project = tmp(t);
  mkdirSync(join(project, '.claude')); mkdirSync(join(project, '.eidolon'));
  cpSync(join(WIRED, 'v0.2.0-guards-settings.json'), join(project, '.claude/settings.json'));
  cpSync(join(WIRED, 'v0.2.0-guards-manifest.json'), join(project, '.eidolon/policy-manifest.json'));
  return project;
}

test('install.mjs: --guards and --unwire reach the bundled installer, which refuses each by name with the unwire steps; nothing is written', t => {
  const project = tmp(t);
  for (const flag of ['--guards', '--unwire']) for (const extra of [[], ['--yes', '--expect-plan', 'any']]) {
    const r = node([join(root, 'scripts/install.mjs'), '--project', project, flag, ...extra]);
    const what = [flag, ...extra].join(' ');
    assert.equal(r.status, 1, what + ': ' + r.stdout + r.stderr);
    assert.match(r.stderr, new RegExp('^HEARTH INSTALL: ' + flag + ' was removed in 0\\.3'), what);
    assert.match(r.stderr, STEPS, what);
    assert.equal(r.stdout, '', what);
  }
  assert.deepEqual(readdirSync(project), [], 'nothing was written');
});
test('welcome.mjs: --guards and --unwire reach the bundled installer, which refuses each by name with the unwire steps; nothing is written', t => {
  const project = tmp(t), home = tmp(t);
  for (const flag of ['--guards', '--unwire']) for (const args of [[project], [project, '--yes'], ['--home', home, '--yes']]) {
    const r = node([join(root, 'scripts/welcome.mjs'), ...args, flag]);
    const what = [...args, flag].join(' ');
    assert.equal(r.status, 1, what + ': ' + r.stdout + r.stderr);
    assert.match(r.stderr, new RegExp('^' + flag + ' was removed in 0\\.3', 'm'), what);
    assert.match(r.stderr, STEPS, what);
    assert.doesNotMatch(r.stdout, /Proposed locations|Type yes/, what);
  }
  assert.deepEqual(readdirSync(project), [], 'nothing was written in the project');
  assert.deepEqual(readdirSync(home), [], 'nor in the home folder');
});
test('a project wired by the 0.2.0 guard pack is refused through both doors that plan, with and without --yes, and nothing is written', t => {
  const project = wiredProject(t), before = listing(project);
  const settings = readFileSync(join(project, '.claude/settings.json'), 'utf8');
  const doors = [
    ['install.mjs', '--project', project],
    ['install.mjs', '--project', project, '--yes', '--expect-plan', 'any'],
    ['install.mjs', '--project', project, '--replace'],
    ['install.mjs', '--home', project],
    ['welcome.mjs', project],
    ['welcome.mjs', project, '--yes'],
    ['welcome.mjs', '--home', project, '--yes'],
  ];
  for (const [script, ...args] of doors) {
    const r = node([join(root, 'scripts', script), ...args]);
    const what = [script, ...args].join(' ');
    assert.equal(r.status, 1, what + ': ' + r.stdout + r.stderr);
    assert.match(r.stderr, /is still wired to Eidolon hook files that this version does not ship, so nothing was installed/, what);
    assert.match(r.stderr, /guard-bash\.mjs/, what + ': the refusal names what it found');
    assert.match(r.stderr, STEPS, what);
  }
  assert.deepEqual(listing(project), before, 'no file was added or removed');
  assert.equal(readFileSync(join(project, '.claude/settings.json'), 'utf8'), settings, 'the settings are as they were');
});
test('after an install the picker names the migration note, at a path that exists', t => {
  const home = tmp(t);
  const r = node([join(root, 'scripts/welcome.mjs'), '--home', home, '--yes']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const said = /Hooks that Eidolon 0\.1 or 0\.2 wired into a project stay until you take them out\. The steps: (.+)$/m.exec(r.stdout);
  assert.ok(said, r.stdout);
  assert.ok(existsSync(said[1].trim()), 'the note is installed where the picker says: ' + said[1]);
});
test('welcome.mjs refuses an option it does not know, names it, and installs nothing', t => {
  const home = tmp(t);
  for (const bad of ['--frobnicate', '--help', '-x', '--guard', '--work-type']) {
    const r = node([join(root, 'scripts/welcome.mjs'), '--home', home, '--yes', bad]);
    assert.equal(r.status, 1, bad + ': ' + r.stdout + r.stderr);
    assert.match(r.stderr, new RegExp('^Unknown option: ' + bad + '\\. The options are --yes, --home PATH and --version\\. Nothing was installed\\.'));
  }
  assert.deepEqual(readdirSync(home), []);
  assert.equal(node([join(root, 'scripts/welcome.mjs'), '--version']).status, 0, 'a known option still works');
});
test('showPlan prints a preview that has neither diff nor text: a file list, a note, or nothing', () => {
  const lines = [], plan = { items: ['files', 'note', 'bare', 'text', 'diff'].map(path => ({ path })) };
  assert.doesNotThrow(() => showPlan(plan, [
    { path: 'files', files: { added: ['a.md'], changed: [], removed: ['b.md', 'c.md'] } },
    { path: 'note', note: 'NOTE: kept as it is' },
    { path: 'bare' },
    { path: 'text', text: 'one\ntwo\n' },
    { path: 'diff', diff: '+x\n', note: 'NOTE: settings' },
    { path: 'unlisted' },
  ], line => lines.push(line)));
  assert.deepEqual(lines, ['  files', '      added (1): a.md', '      removed (2): b.md, c.md', '  note', '      NOTE: kept as it is', '  bare', '  text', '      one\n      two', '  diff', '      +x', '      NOTE: settings']);
});

// The same wrapper and picker, next to a stand-in installer that records the options it was given and returns notes.
function fixture(t, { items = true } = {}) {
  const dir = tmp(t), log = join(dir, 'options.json');
  mkdirSync(join(dir, 'scripts'));
  for (const name of ['welcome.mjs', 'install.mjs']) cpSync(join(root, 'scripts', name), join(dir, 'scripts', name));
  mkdirSync(join(dir, 'skills/eidolon/scripts'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '9.9.9' }));
  writeFileSync(join(dir, 'skills/eidolon/scripts/check-updates.mjs'), 'export async function checkForUpdate() { return {}; }\n');
  writeFileSync(join(dir, 'skills/eidolon/scripts/install.mjs'), `import { writeFileSync } from 'node:fs';
export function planInstall(options) {
  const { sources, lock, ...seen } = options; writeFileSync(${JSON.stringify(log)}, JSON.stringify(seen));
  return { root: options.project, items: ${items} ? [{ path: options.project + '/CLAUDE.md' }] : [], digest: 'digest', notes: ['plan note'] };
}
export function applyPlan(plan, { dryRun }) {
  return dryRun ? { dryRun: true, paths: [], previews: [{ path: plan.items[0]?.path, note: 'NOTE: preview note' }], planDigest: 'digest', notes: plan.notes } : { dryRun: false, backups: null, notes: plan.notes };
}
`);
  return { dir, project: join(dir, 'project'), seen: () => JSON.parse(readFileSync(log, 'utf8')), run: (script, ...args) => node([join(dir, 'scripts', script), ...args]) };
}
test('with a stand-in installer the picker passes its options through, the retired flags included, and prints every note', t => {
  const f = fixture(t);
  let r = f.run('welcome.mjs', f.project, '--yes');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(f.seen(), { project: f.project, replace: true });
  assert.match(r.stdout, /Proposed locations:\n {2}.*CLAUDE\.md\n {6}NOTE: preview note\nNOTE: plan note\n/);
  assert.match(r.stdout, /Verified skill files: 0\nBackup receipt: none.*\nNOTE: plan note\n.*A project install wires no hooks\./);
  // The bundled installer is the one that refuses them, so the picker hands them on and never drops them.
  for (const [flag, key] of [['--guards', 'wireHooks'], ['--unwire', 'unwire']]) {
    f.run('welcome.mjs', f.project, '--yes', flag);
    assert.deepEqual(f.seen(), { project: f.project, replace: true, [key]: true }, flag);
  }
});
test('with a stand-in installer a plan with nothing to change prints its notes and asks nothing', t => {
  const f = fixture(t, { items: false });
  const r = f.run('welcome.mjs', f.project);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /NOTE: plan note\nNothing to change in .*project; nothing was written\./);
  assert.doesNotMatch(r.stdout, /Type yes|Proposed locations/);
  // As Eidolon's own installer does: a plan with nothing to change applies nothing, so any digest is accepted.
  const applied = f.run('install.mjs', '--project', f.project, '--yes', '--expect-plan', 'not-the-digest');
  assert.equal(applied.status, 0, applied.stdout + applied.stderr);
  assert.equal(JSON.parse(applied.stdout).dryRun, false);
  assert.equal(existsSync(f.project), false);
});
test('with a stand-in installer install.mjs passes its options through, the retired flags included, and prints the notes beside the JSON', t => {
  const f = fixture(t);
  for (const [flag, key] of [[null, null], ['--guards', 'wireHooks'], ['--unwire', 'unwire']]) {
    const r = f.run('install.mjs', '--project', f.project, ...(flag ? [flag] : []));
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(f.seen(), { dryRun: true, project: f.project, ...(key && { [key]: true }) }, String(flag));
    assert.deepEqual(JSON.parse(r.stdout).notes, ['plan note']);
    assert.equal(r.stderr, 'NOTE: plan note\n');
  }
  assert.equal(existsSync(f.project), false);
});
