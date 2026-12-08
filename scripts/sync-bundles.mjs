// Maintainer-only bundle regeneration from exact Git commits. Never used by installers.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync, readdirSync, lstatSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pins = { eidolon: '54aee11ff12996cf0a007b355c3545fe87253926', setup: '0230112bab8fd2900d68c4fb087dfd7925e8cfc1' };
// The source repos' own root .gitignore stays out: npm renames .gitignore to .npmignore inside a published package, so a locked copy could never match there.
// The last two paths are the ones Eidolon marks export-ignore (its review fixture and the tests that read it), which its own
// installer and git archive leave out too.
const skip = /^(?:\.git|\.github|\.claude|\.eidolon)(?:\/|$)|^\.gitignore$|^scripts\/fixtures\/seeded-defects\/|^scripts\/live-e2e\.test\.mjs$/;
const lock = { sources: pins, excluded: skip.source, files: {} };
// The pattern above is anchored at the root and is recorded in the lock, so it stays as it is. Below the root the same kind of
// name breaks installs: the bundled installer leaves these entries out at any depth (SKIP in skills/eidolon/scripts/install.mjs),
// and npm leaves .gitignore and .npmignore out of a package. A file locked here and absent there stops every install with
// "Locked source file is missing", so such a source is refused here, with the path and the reason.
const dropped = ['.git', '.github', '.claude', '.eidolon', '.venv', '__pycache__', 'node_modules', '.ci-evidence'];
function lost(path) {
  const parts = path.split('/'), part = parts.find(p => dropped.includes(p) || p.includes('.eidolon-stage-'));
  if (part) return path + ' (the bundled installer skips every entry named ' + part + ')';
  if (['.gitignore', '.npmignore'].includes(parts.at(-1))) return path + ' (npm leaves ' + parts.at(-1) + ' files out of a published package)';
}
function countFiles(dir) {
  return readdirSync(dir).reduce((sum, name) => { const path = join(dir, name), stat = lstatSync(path); if (stat.isSymbolicLink()) throw Error('Unexpected bundled symlink'); return sum + (stat.isDirectory() ? countFiles(path) : 1); }, 0);
}
// Both sources are read and judged before either bundle is written, so a refusal leaves skills/ and the lock as they were.
const bundles = ['eidolon', 'setup'].map(name => {
  const source = realpathSync(resolve(root, '.ci-source', name));
  const git = args => execFileSync('git', ['-C', source, ...args], { encoding: 'utf8' }).trim();
  if (git(['rev-parse', 'HEAD']) !== pins[name]) throw Error('Source commit does not match reviewed pin');
  const names = execFileSync('git', ['-C', source, 'ls-tree', '-rz', '--name-only', pins[name]], { encoding: 'utf8' }).split('\0').filter(n => n && !skip.test(n));
  const refused = names.map(lost).filter(Boolean);
  if (refused.length) throw Error('Source ' + name + ' cannot be bundled. These files would be listed in vendor-lock.json and then be missing at install, so every install would stop with "Locked source file is missing". Rename or move them in the source repository, then pin the new commit:\n  ' + refused.join('\n  '));
  const files = names.map(n => {
    if (n.startsWith('/') || n.split('/').includes('..')) throw Error('Unsafe source path');
    const bytes = execFileSync('git', ['-C', source, 'show', pins[name] + ':' + n], { maxBuffer: 32 * 1024 * 1024 });
    const mode = git(['ls-tree', pins[name], '--', n]).split(' ')[0];
    if (!['100644', '100755'].includes(mode)) throw Error('Only regular source files may be bundled');
    lock.files[name + '/' + n] = createHash('sha256').update(bytes).digest('hex');
    return { name: n, bytes, mode: mode === '100755' ? 0o755 : 0o644 };
  });
  return { name, files };
});
for (const { name, files } of bundles) {
  const dest = join(root, 'skills', name);
  if (process.argv.includes('--check')) {
    if (countFiles(dest) !== files.length) throw Error('Unexpected bundled file count');
    for (const file of files) {
      if (!existsSync(join(dest, file.name)) || !readFileSync(join(dest, file.name)).equals(file.bytes)) throw Error('Bundled file differs from its pin: ' + name + '/' + file.name);
      if (process.platform !== 'win32' && (lstatSync(join(dest,file.name)).mode & 0o111) !== (file.mode & 0o111)) throw Error('Bundled executable mode differs: '+name+'/'+file.name);
    }
  } else {
    // Tracked source regeneration on a review branch; Git retains the prior bundle.
    rmSync(dest, { recursive: true, force: true });
    for (const file of files) { const path = join(dest, file.name); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, file.bytes, { mode: file.mode }); }
  }
}
if (process.argv.includes('--check') && !isDeepStrictEqual(JSON.parse(readFileSync(join(root,'vendor-lock.json'),'utf8')),lock)) throw Error('Vendor lock differs from the exact source inventory');
if (!process.argv.includes('--check')) writeFileSync(join(root, 'vendor-lock.json'), JSON.stringify(lock, null, 2) + '\n');
console.log('Bundle pins and ' + Object.keys(lock.files).length + ' file hashes verified.');
