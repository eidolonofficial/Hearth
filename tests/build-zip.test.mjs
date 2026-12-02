// The release zip is built by scripts/build-zip.mjs from committed content. These tests build it from HEAD into a
// temp folder and read it with a zip reader of their own, so what is checked is the file a person would download.
// HEARTH-SPEC.md and vendor-lock.json are read from inside the zip: the zip must agree with its own documents.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const out = mkdtempSync(join(tmpdir(), 'hearth-zip-'));
after(() => rmSync(out, { recursive: true, force: true }));
const build = (dir, args, env = process.env) => spawnSync(process.execPath, [join(root, 'scripts/build-zip.mjs'), '--out', dir, ...args], { encoding: 'utf8', timeout: 120000, env });

// The central directory of a zip: every entry by name, with its Unix mode and a reader for its bytes.
function unzip(zip) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])), entries = new Map();
  for (let at = zip.readUInt32LE(end + 16), left = zip.readUInt16LE(end + 10); left--;) {
    const method = zip.readUInt16LE(at + 10), packed = zip.readUInt32LE(at + 20), nameLength = zip.readUInt16LE(at + 28), local = zip.readUInt32LE(at + 42);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    entries.set(zip.toString('utf8', at + 46, at + 46 + nameLength), {
      mode: zip.readUInt32LE(at + 38) >>> 16,
      bytes: () => method === 8 ? inflateRawSync(zip.subarray(start, start + packed)) : zip.subarray(start, start + packed),
    });
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return entries;
}
// One trial build of HEAD, shared by the tests below. Paths are given without the zip's top folder.
let shared;
function built() {
  if (shared) return shared;
  const run = build(join(out, 'first'), ['--ref', 'HEAD']);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const [file] = readdirSync(join(out, 'first')), zip = readFileSync(join(out, 'first', file)), entries = unzip(zip);
  const top = file.replace(/\.zip$/, '') + '/';
  for (const name of entries.keys()) assert.ok(name.startsWith(top), name + ' is outside the folder ' + top);
  const files = new Map([...entries].filter(([name]) => !name.endsWith('/')).map(([name, entry]) => [name.slice(top.length), entry]));
  const text = path => { assert.ok(files.has(path), 'the zip holds no ' + path); return files.get(path).bytes().toString('utf8'); };
  return shared = { run, file, zip, files, text };
}

test('the build names the zip after the version inside it and prints its file count and SHA-256', () => {
  const { run, file, zip, files, text } = built();
  // The website's install commands run Hearth-v<version>\welcome.ps1 after unpacking, so the top folder is the zip's own name.
  assert.equal(file, 'Hearth-v' + JSON.parse(text('package.json')).version + '.zip');
  assert.equal(/^sha256: ([0-9a-f]{64})$/m.exec(run.stdout)?.[1], sha256(zip));
  assert.equal(Number(/^files: (\d+)$/m.exec(run.stdout)?.[1]), files.size);
});
test('every file HEARTH-SPEC.md says ships is in the zip, and nothing from tests/, .github/ or .ci-source/', () => {
  const { files, text } = built();
  const names = [...files.keys()];
  const tree = /^## .*What ships\s*```\n([\s\S]*?)\n```/m.exec(text('HEARTH-SPEC.md'));
  assert.ok(tree, 'HEARTH-SPEC.md has no "What ships" block');
  // Each line is a name, then two or more spaces, then what it is. One line holds several names and no description.
  let folder = '', listed = 0;
  for (const line of tree[1].split('\n').filter(l => l.trim())) {
    const cells = line.trim().split(/\s{2,}/), nested = line.startsWith(' ');
    for (const name of cells.every(cell => !cell.includes(' ')) ? cells : [cells[0]]) {
      const path = (nested ? folder : '') + name;
      if (!nested) folder = name.endsWith('/') ? name : '';
      // The spec lists the whole repository. Its tests and its CI files stay in the repository.
      if (/^(tests|\.github)\//.test(path)) continue;
      listed++;
      assert.ok(path.endsWith('/') ? names.some(n => n.startsWith(path)) : files.has(path), 'HEARTH-SPEC.md says ' + path + ' ships, and the zip does not hold it');
    }
  }
  assert.ok(listed > 15, 'only ' + listed + ' names were read from the "What ships" block');
  // All three doors read their version from package.json, and the picker stops without it.
  assert.ok(files.has('package.json'));
  for (const name of names) assert.doesNotMatch(name, /^(tests|\.github|\.ci-source)\//, 'the zip holds ' + name);
});
test('skills/ in the zip is exactly what vendor-lock.json lists, byte for byte', () => {
  const { files, text } = built();
  const lock = JSON.parse(text('vendor-lock.json'));
  const skills = [...files.keys()].filter(n => n.startsWith('skills/')).map(n => n.slice('skills/'.length));
  assert.deepEqual(skills.sort(), Object.keys(lock.files).sort());
  // The operator door checks these hashes before it plans, so a changed line ending here would stop every install.
  for (const key of skills) assert.equal(sha256(files.get('skills/' + key).bytes()), lock.files[key], key);
});
test('the macOS doors keep their executable bit and their LF line ends in the zip', () => {
  const { files } = built();
  for (const door of ['macos/Welcome.command', 'macos/Operator Setup.command']) {
    assert.equal(files.get(door).mode & 0o111, 0o111, door);
    // git archive converts line ends as a checkout would. A carriage return here stops bash at the first line on a Mac.
    assert.ok(!files.get(door).bytes().includes(13), door + ' holds a carriage return');
  }
});
test('a second build of the same ref has the same SHA-256, in another time zone too', () => {
  const { run, file, zip } = built();
  // A zip stores local time. The build sets its own zone, so the zone of the machine must not show in the bytes.
  const again = build(join(out, 'second'), ['--ref', 'HEAD'], { ...process.env, TZ: 'PST8PDT' });
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.equal(/^sha256: .+$/m.exec(again.stdout)[0], /^sha256: .+$/m.exec(run.stdout)[0]);
  assert.ok(readFileSync(join(out, 'second', file)).equals(zip));
});
test('a ref that does not exist is refused and nothing is written', () => {
  const run = build(join(out, 'none'), ['--ref', 'no-such-ref-for-the-hearth-zip-test']);
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /The ref no-such-ref-for-the-hearth-zip-test does not name a commit in this repository/);
  assert.match(run.stderr, /Nothing was built/);
  assert.equal(existsSync(join(out, 'none')), false);
});
test('without --ref the build packs the tag of the version in package.json, and refuses a missing or mislabeled tag', () => {
  // The release path, in a made-up repository that holds a copy of the script: the real one has no tag in a CI checkout.
  const repo = join(out, 'repo');
  const git = (...args) => { const r = spawnSync('git', ['-C', repo, '-c', 'user.name=Hearth test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgSign=false', ...args], { encoding: 'utf8', timeout: 60000 }); assert.equal(r.status, 0, 'git ' + args.join(' ') + ': ' + r.stderr); };
  const commit = version => { writeFileSync(join(repo, 'package.json'), JSON.stringify({ version })); git('add', '-A'); git('commit', '-q', '-m', 'version ' + version); };
  const run = () => spawnSync(process.execPath, [join(repo, 'scripts/build-zip.mjs')], { encoding: 'utf8', timeout: 120000 });
  mkdirSync(join(repo, 'scripts'), { recursive: true });
  cpSync(join(root, 'scripts/build-zip.mjs'), join(repo, 'scripts/build-zip.mjs'));
  git('init', '-q');
  commit('1.2.3');
  let r = run();
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /The tag v1\.2\.3 does not exist here\. Tag the release first/);
  git('tag', 'v1.2.3');
  r = run();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /\(tag v1\.2\.3\)/);
  assert.ok(unzip(readFileSync(join(repo, 'dist/Hearth-v1.2.3.zip'))).has('Hearth-v1.2.3/package.json'));
  // A tag cut before the version was committed: the working tree says 1.2.5, the tagged commit still says 1.2.4.
  commit('1.2.4');
  git('tag', 'v1.2.5');
  writeFileSync(join(repo, 'package.json'), JSON.stringify({ version: '1.2.5' }));
  r = run();
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /The tag v1\.2\.5 holds package\.json version 1\.2\.4/);
  assert.equal(existsSync(join(repo, 'dist/Hearth-v1.2.5.zip')), false);
});
