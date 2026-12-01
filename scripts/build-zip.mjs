// Maintainer-only: builds the release zip from committed content. Never used by installers.
//   node scripts/build-zip.mjs              the tag v<version in package.json>, written to dist/
//   node scripts/build-zip.mjs --ref HEAD   a trial build of another ref
//   --out DIR                               write the zip to DIR in place of dist/
// The zip is Hearth-v<version>.zip, and every file in it sits inside one folder, Hearth-v<version>/: the install
// commands on the website unpack the zip and then run Hearth-v<version>\welcome.ps1 and Hearth-v<version>/macos/Welcome.command.
// The name comes from package.json inside the ref, so the zip is named after what it holds.
// It prints the file count and the SHA-256. The same ref gives the same bytes on every run with the same Git.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// What ships is the commit as it stands, without the files that serve only the repository (HEARTH-SPEC.md, "What ships").
// The list is passed to git archive as paths. An export-ignore rule in .gitattributes would not do: git archive reads
// it from the commit it packs, so a new rule could never apply to a tag that was made before it.
const LEFT_OUT = ['tests', '.github', '.gitattributes', '.gitignore'];

function stop(message) { console.error('HEARTH BUILD: ' + message + ' Nothing was built.'); process.exit(1); }
// TZ: a zip stores local time, so without it the same commit would give other bytes in another time zone.
function git(args, problem = 'git ' + args[0] + ' failed') {
  try { return execFileSync('git', ['-C', root, ...args], { maxBuffer: Infinity, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, TZ: 'UTC0' } }); }
  catch (e) { stop(problem + ' (git: ' + (String(e.stderr ?? '').trim() || e.message) + ').'); }
}
// The count is read from the zip's own central directory, so it is a count of the bytes that were written.
// shortcut: reads the classic end record, which holds up to 65534 entries; read the zip64 record if a release ever nears that.
function fileCount(zip) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  let files = 0;
  for (let at = zip.readUInt32LE(end + 16), left = zip.readUInt16LE(end + 10); left--;) {
    const nameLength = zip.readUInt16LE(at + 28);
    if (zip[at + 45 + nameLength] !== 0x2f) files++; // a folder entry ends in a slash
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return files;
}

const options = {};
for (let args = process.argv.slice(2), i = 0; i < args.length; i += 2) {
  if (!['--ref', '--out'].includes(args[i])) stop('Unknown option: ' + args[i] + '. The options are --ref REF and --out DIR.');
  if (!args[i + 1] || args[i + 1].startsWith('--')) stop(args[i] + ' needs a value.');
  options[args[i].slice(2)] = args[i + 1];
}
const wanted = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const ref = options.ref ?? 'refs/tags/v' + wanted;
const commit = String(git(['rev-parse', '--verify', ref + '^{commit}'], options.ref
  ? 'The ref ' + ref + ' does not name a commit in this repository'
  : 'The tag v' + wanted + ' does not exist here. Tag the release first, or name another ref with --ref REF for a trial build')).trim();
const version = JSON.parse(git(['show', commit + ':package.json'], 'The ref ' + ref + ' holds no package.json')).version;
if (!options.ref && version !== wanted) stop('The tag v' + wanted + ' holds package.json version ' + version + '. Commit the version first, then tag that commit.');

const name = 'Hearth-v' + version, out = resolve(options.out ?? join(root, 'dist'));
const zip = git(['archive', '--format=zip', '--prefix=' + name + '/', commit, '--', '.', ...LEFT_OUT.map(path => ':(exclude)' + path)]);
mkdirSync(out, { recursive: true });
writeFileSync(join(out, name + '.zip'), zip);
console.log(name + '.zip, built from commit ' + commit + (options.ref ? ' (trial build of ' + options.ref + ')' : ' (tag v' + version + ')'));
console.log('files: ' + fileCount(zip));
console.log('sha256: ' + createHash('sha256').update(zip).digest('hex'));
console.log('written: ' + join(out, name + '.zip'));
