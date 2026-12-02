// --guards and --unwire reach the bundled Eidolon installer only when that installer knows them (0.2.0 or later):
// an older planInstall ignores keys it does not know, so unwire:true would install instead of unwire. These tests run
// the real wrapper and picker against the bundle as it is, and the same files against a fixture that bundles a 0.2 installer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { assertGuardFlags, bundledEidolonVersion, guardFlagsSupported, showPlan } from '../scripts/install.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = t => { const p = realpathSync(mkdtempSync(join(tmpdir(), 'hearth-guards-'))); t.after(() => rmSync(p, { recursive: true, force: true })); return p; };
const node = (args, options = {}) => spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 60000, ...options, env: { ...process.env, EIDOLON_UPDATE_CHECK: '0', ...options.env } });
const PLANNED = ['.claude/settings.json', '.eidolon/policy-manifest.json', '.claude/eidolon-manifest.yaml'];
const hooksIn = project => Object.keys(JSON.parse(readFileSync(join(project, '.claude/settings.json'), 'utf8')).hooks ?? {});

test('the version gate: 0.2.0 or later supports the flags, 0.1.3 does not, a missing or odd heading does not', () => {
  const gate = changelog => guardFlagsSupported(bundledEidolonVersion(changelog));
  assert.equal(gate('# Changelog\n\n## v0.2.0 (2026-12-01)\n\n## v0.1.3 (2026-10-14)\n'), true);
  assert.equal(gate('## v0.2.4\n'), true);
  assert.equal(gate('## v0.10.0\n'), true);
  assert.equal(gate('## v1.0.0\n'), true);
  assert.equal(gate('## Unreleased\n\n## v0.2.0 (2026-12-01)\n'), true, 'the first version heading counts, not the first heading');
  assert.equal(gate('## v0.1.3 (2026-10-14)\n\n## v0.2.0 (2026-12-01)\n'), false, 'the first version heading counts, not the highest');
  assert.equal(gate('## v0.1.3\n'), false);
  for (const odd of ['', '# Changelog\n', '## Unreleased\n', '## v0.2\n', '## vnext\n', '0.2.0\n']) assert.equal(gate(odd), false, JSON.stringify(odd));
  assert.equal(guardFlagsSupported(null), false);
  assert.match(bundledEidolonVersion(), /^\d+\.\d+\.\d+$/, 'the bundled CHANGELOG.md has a version heading');
});
test('assertGuardFlags refuses either flag on an old bundle, names the version, and lets everything else through', () => {
  assert.throws(() => assertGuardFlags({ unwire: true }, '0.1.3'), /--unwire cannot be used yet: this Hearth bundles Eidolon 0\.1\.3/);
  assert.throws(() => assertGuardFlags({ wireHooks: true, unwire: true }, '0.1.3'), /--guards and --unwire cannot be used yet/);
  assert.throws(() => assertGuardFlags({ wireHooks: true }, null), /an Eidolon whose version could not be read/);
  assert.doesNotThrow(() => assertGuardFlags({ project: 'x', replace: true }, '0.1.3'));
  assert.doesNotThrow(() => assertGuardFlags({ wireHooks: true, unwire: true }, '0.2.0'));
});
// With Eidolon 0.2 bundled the flags reach the real installer (docs/RELEASING.md, "When the bundled Eidolon changes its
// defaults"): --guards wires the example pack into the settings and the policy manifest, --unwire takes it out again,
// and the notes print.
test('install.mjs with the bundled installer: --guards previews and wires the pack, --unwire previews, notes and takes it out', t => {
  assert.equal(guardFlagsSupported(), true, 'the bundled Eidolon is ' + bundledEidolonVersion());
  const project = tmp(t);
  const run = (...args) => node([join(root, 'scripts/install.mjs'), '--project', project, ...args]);
  let r = run('--guards');
  assert.equal(r.status, 0, r.stderr);
  let plan = JSON.parse(r.stdout);
  assert.equal(plan.dryRun, true);
  // by suffix: a temp folder can be spelled with an 8.3 short name while the plan gives the long one
  for (const path of PLANNED) assert.ok(plan.paths.some(p => p.replaceAll('\\', '/').endsWith('/' + path)), path);
  assert.deepEqual(readdirSync(project), [], 'a preview writes nothing');
  r = run('--guards', '--yes', '--expect-plan', plan.planDigest);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(hooksIn(project).length > 0, 'the example pack is wired');
  r = run('--unwire');
  assert.equal(r.status, 0, r.stderr);
  plan = JSON.parse(r.stdout);
  assert.ok(plan.notes.length > 0, 'the unwire preview carries its notes');
  assert.match(r.stderr, /^NOTE: /m, 'and prints them beside the JSON');
  assert.ok(hooksIn(project).length > 0, 'a preview changes nothing');
  r = run('--unwire', '--yes', '--expect-plan', plan.planDigest);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(hooksIn(project), [], 'the pack is out of the settings');
  assert.deepEqual(JSON.parse(readFileSync(join(project, '.eidolon/policy-manifest.json'), 'utf8')).configurations, [], 'and out of the policy manifest');
  assert.ok(existsSync(join(project, '.claude/eidolon-manifest.yaml')) && existsSync(join(project, '.claude/skills/eidolon/SKILL.md')), 'the skills and the manifest stub stay');
});
test('welcome.mjs with the bundled installer: --guards wires the pack, --unwire takes it out and prints its notes', t => {
  const project = tmp(t);
  let r = node([join(root, 'scripts/welcome.mjs'), project, '--yes', '--guards']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /example guard pack is wired/);
  assert.ok(hooksIn(project).length > 0);
  r = node([join(root, 'scripts/welcome.mjs'), project, '--yes', '--unwire']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /NOTE: /);
  assert.match(r.stdout, /example guard pack is out; the skills and the two blocks stay/);
  assert.deepEqual(hooksIn(project), []);
  assert.ok(existsSync(join(project, '.claude/skills/eidolon/SKILL.md')));
});
test('welcome.mjs refuses an option it does not know, names it, and installs nothing', t => {
  const home = tmp(t);
  for (const bad of ['--frobnicate', '--help', '-x', '--guard']) {
    const r = node([join(root, 'scripts/welcome.mjs'), '--home', home, '--yes', bad]);
    assert.equal(r.status, 1, bad + ': ' + r.stdout + r.stderr);
    assert.match(r.stderr, new RegExp('^Unknown option: ' + bad + '\\. The options are .*--guards, --unwire.* Nothing was installed\\.'));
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

// The same wrapper and picker, next to a stand-in for the 0.2 installer that records the options it was given and returns notes.
function fixture(t, { items = true, version = '0.2.0' } = {}) {
  const dir = tmp(t), log = join(dir, 'options.json');
  mkdirSync(join(dir, 'scripts'));
  for (const name of ['welcome.mjs', 'install.mjs']) cpSync(join(root, 'scripts', name), join(dir, 'scripts', name));
  mkdirSync(join(dir, 'skills/eidolon/scripts'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '9.9.9' }));
  writeFileSync(join(dir, 'skills/eidolon/CHANGELOG.md'), '# Changelog\n\n## v' + version + ' (2026-12-01)\n');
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
test('with a 0.2 bundle the picker passes --guards as wireHooks and --unwire as unwire, never replace with --unwire, and prints every note', t => {
  const f = fixture(t);
  let r = f.run('welcome.mjs', f.project, '--yes', '--guards');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(f.seen(), { project: f.project, replace: true, wireHooks: true });
  assert.match(r.stdout, /Proposed locations:\n {2}.*CLAUDE\.md\n {6}NOTE: preview note\nNOTE: plan note\n/);
  assert.match(r.stdout, /Verified skill files: 0\nBackup receipt: none.*\nNOTE: plan note\n.*example guard pack is wired/);
  r = f.run('welcome.mjs', f.project, '--yes', '--unwire');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(f.seen(), { project: f.project, replace: false, unwire: true, wireHooks: false }, '--unwire may not carry replace: the installer refuses the pair');
  assert.match(r.stdout, /example guard pack is out; the skills and the two blocks stay/);
  r = f.run('welcome.mjs', f.project, '--yes');
  assert.deepEqual(f.seen(), { project: f.project, replace: true, wireHooks: false }, 'no flag: wireHooks false, said outright, because the bundled installer before Eidolon 0.2 wired hooks by default');
  assert.match(r.stdout, /A project install wires no hooks; run this again with --guards/);
});
test('with a 0.2 bundle an unwire that finds nothing prints its notes and asks nothing', t => {
  const f = fixture(t, { items: false });
  const r = f.run('welcome.mjs', f.project, '--unwire');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /NOTE: plan note\nNothing to change in .*project; nothing was written\./);
  assert.doesNotMatch(r.stdout, /Type yes|Proposed locations/);
  // As Eidolon 0.2's own installer does: a plan with nothing to change applies nothing, so any digest is accepted.
  const applied = f.run('install.mjs', '--project', f.project, '--unwire', '--yes', '--expect-plan', 'not-the-digest');
  assert.equal(applied.status, 0, applied.stdout + applied.stderr);
  assert.equal(JSON.parse(applied.stdout).dryRun, false);
  assert.equal(existsSync(f.project), false);
});
test('with a 0.2 bundle install.mjs maps --guards and --unwire to wireHooks and unwire and prints the notes beside the JSON', t => {
  const f = fixture(t);
  for (const [flag, key] of [['--guards', 'wireHooks'], ['--unwire', 'unwire']]) {
    const r = f.run('install.mjs', '--project', f.project, flag);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(f.seen(), { dryRun: true, project: f.project, wireHooks: false, [key]: true });
    assert.deepEqual(JSON.parse(r.stdout).notes, ['plan note']);
    assert.equal(r.stderr, 'NOTE: plan note\n');
  }
  assert.equal(existsSync(f.project), false);
});
