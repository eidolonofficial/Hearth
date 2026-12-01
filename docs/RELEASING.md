# Releasing Hearth

The maintainer's runbook. Run the commands from the repository root in Git Bash or another POSIX shell, one line at a
time: read the check of a step before you run a line that publishes. `X.Y.Z` is the new Hearth version. Merging and
publishing wait for the owner's instruction.

## Never by hand
- Never edit `skills/` or `vendor-lock.json`. Only `node scripts/sync-bundles.mjs` writes them, from the pinned
  commits. A hand edit fails `--check` in CI and the lock check of every install.
- Never zip the folder by hand. Only `node scripts/build-zip.mjs` builds the zip, from the tag. The zip tools of
  Windows store no executable bit for the macOS doors, and a folder can hold files that were never committed.
- Never move a published tag or replace a published zip or npm version. Fix forward with a new version. The zips
  published up to v0.1.2 predate the build script: its build of the tag v0.1.2 has another hash than the published zip.

## 1. Tag the sources
In `eidolon` and in `eidolon-setup`, each one that changed, on the reviewed commit:
```sh
node --test "hooks/*.test.mjs" "scripts/*.test.mjs" && node scripts/selfcheck.mjs && node scripts/eidolon-audit.mjs
node --test "tests/*.test.mjs"     # the line above is for eidolon, this one is for eidolon-setup
git tag -a vA.B.C -m "vA.B.C" && git push origin vA.B.C && git rev-parse "vA.B.C^{commit}"
```
Check: the tests end with `fail 0` (each repository's `CLAUDE.md` lists its full gates). The last command prints a
commit id of 40 digits: the new pin. A source that did not change keeps its pin. The first `## v` heading of Eidolon's
`CHANGELOG.md` must be the new tag, because the skill reads its own version from that heading.

## 2. Move the pins
Work on a branch named `release/vX.Y.Z`; CI runs on every push to `release/**` and to `main`. Each pin is a full
commit id, written in the places below. Check when you are done: `git diff --stat` lists the first three files only.
- `scripts/sync-bundles.mjs`: the `pins` line, both ids.
- `.github/workflows/compatibility.yml` and `.github/workflows/integration-verification.yml`: in each file, the
  `ref:` line under `repository: eidolonofficial/eidolon` and the one under `eidolonofficial/eidolon-setup`.
- `vendor-lock.json`, under `sources`: written by the sync in step 3, never by you.
- Outside this repository: `versions.json` of the website holds the short ids (step 10).
- Old pins in `CHANGELOG.md` and in `docs/decisions/` are history. Leave them.

## 3. Run the sync and its check
`.ci-source/eidolon` and `.ci-source/setup` are checkouts of the two sources, ignored by Git. Make each one once
(`git clone https://github.com/eidolonofficial/eidolon.git .ci-source/eidolon`, and `eidolon-setup` into
`.ci-source/setup`). Put each one at its own pin, then sync:
```sh
git -C .ci-source/eidolon fetch --tags origin && git -C .ci-source/eidolon checkout --detach EIDOLON_COMMIT_ID
git -C .ci-source/setup fetch --tags origin && git -C .ci-source/setup checkout --detach SETUP_COMMIT_ID
node scripts/sync-bundles.mjs
node scripts/sync-bundles.mjs --check && node --test tests/pins.test.mjs
```
Check: both sync runs print `Bundle pins and N file hashes verified.`, the pins test ends with `fail 0`, and
`git status --short` shows changes only under `skills/`, in `vendor-lock.json` and in the files of step 2.
`Source commit does not match reviewed pin`: a checkout is not at its pin. `Only regular source files may be bundled`
(a symlink or a submodule) and `Source NAME cannot be bundled` (files the installer or npm would drop, each one
named with its reason): change the source repository and start again at step 1. The sync repairs nothing.

## 4. Run the tests
```sh
node --test "tests/*.test.mjs"
node --test scripts/generator-regression.test.mjs
node --test "skills/eidolon/hooks/*.test.mjs" "skills/eidolon/scripts/*.test.mjs"
node --test "skills/setup/tests/*.test.mjs"
(cd skills/eidolon && node scripts/selfcheck.mjs && node scripts/eidolon-audit.mjs)
git grep -nI -e "$(printf '\342\200\223')" -e "$(printf '\342\200\224')" -- . ':(exclude)skills'
```
Check: every test run ends with `fail 0`, and the generator test ran and did not skip (it needs `.ci-source/`). The
selfcheck ends with `selfcheck: PASS` and the audit prints `PASS`. The last command looks for long dashes and prints
nothing. Write down the pass and skip counts for step 10.

## 5. Set the version and the changelog, then commit
- `package.json`: set `version` to `X.Y.Z`. All three doors read their version from this file.
- `CHANGELOG.md`: add `## vX.Y.Z (YYYY-MM-DD)` on top. Under `Bundles`, name the Eidolon and Setup versions with their
  short commit ids, as the earlier entries do.
- Choose `X.Y.Z` for the update check of the bundled skill (`skills/eidolon/scripts/check-updates.mjs`), which compares
  the first `## v` heading of Eidolon's changelog with the latest Hearth tag. `X.Y.Z` must be above the Eidolon version
  that the last Hearth release bundled, or the copies people have never see the update. It must not be above the
  Eidolon version bundled now, or the skill prints `UPDATE AVAILABLE` again after every update. The number of the new
  Eidolon meets both. When Eidolon did not change, only the second rule can hold; the doors report the new Hearth.
```sh
node scripts/welcome.mjs --version
git add -A && git diff --cached --stat
git commit -m "release: bundles at eidolon vA.B.C, package X.Y.Z" && git push origin release/vX.Y.Z
```
Check: the first command prints `X.Y.Z`. Before you commit, the staged list holds only files you meant to change, and
no secret. On GitHub, `Hearth compatibility` and `Reviewed ecosystem integration` pass on Linux, Windows and macOS.

## 6. Tag, then merge
Tag the commit that CI passed, as v0.1.1 and v0.1.2 were tagged. Then merge the branch with a merge commit.
```sh
git tag -a vX.Y.Z -m "vX.Y.Z" && git push origin vX.Y.Z
git checkout main && git merge --no-ff release/vX.Y.Z && git push origin main
```
Check: `git show vX.Y.Z:package.json` shows `"version": "X.Y.Z"`.

## 7. Build the zip and record its SHA-256
```sh
node scripts/build-zip.mjs
```
It packs the tag into `dist/Hearth-vX.Y.Z.zip` (Git ignores `dist/`), in the folder `Hearth-vX.Y.Z` that the install
commands on the website run from. It stops if the tag is missing or holds another `package.json` version.
`--ref HEAD` makes a trial build. `tests/`, `.github/`, `.gitattributes` and `.gitignore` stay out of the zip.
Check: the printed commit is the tagged one, and a second run prints the same `sha256:` line. Record that hash. Another
Git or zlib version can pack the same files into other bytes, so the hash that counts is that of the file you upload.

## 8. Publish the npm package
npm comes before the GitHub release. Once the release is the latest, the picker answers `yes` at `Update now?` by
running `npm exec eidolon-hearth@X.Y.Z`, and that fails until npm has the version.
```sh
git checkout vX.Y.Z && git status --short --ignored
npm publish && git checkout main
npm view eidolon-hearth version && (cd "$(mktemp -d)" && npx -y eidolon-hearth@X.Y.Z --version)
```
Check: before the `npm publish` line, every line of `git status` starts with `!!` (ignored) and none is under `skills/`
or `scripts/`. npm packs the files on disk, and a stray file under `skills/` makes the lock check refuse every install.
The last line prints `X.Y.Z` twice; npx runs in an empty folder so that it cannot answer from the repository's files.

## 9. Create the GitHub release with the zip
Put the changelog section and the line `SHA-256 of Hearth-vX.Y.Z.zip: HASH` into `dist/notes.md`.
```sh
gh release create vX.Y.Z dist/Hearth-vX.Y.Z.zip --verify-tag --title "Hearth vX.Y.Z" --notes-file dist/notes.md
curl -L -o dist/check.zip https://github.com/eidolonofficial/Hearth/releases/download/vX.Y.Z/Hearth-vX.Y.Z.zip
sha256sum dist/check.zip dist/Hearth-vX.Y.Z.zip
```
Check: the last command prints the hash of step 7 twice (`shasum -a 256` on macOS). The release is neither a draft nor
a pre-release: every door asks GitHub for the latest release, and from now on older copies offer the update.

## 10. Update the website
In the website repository (`eidolonofficial.github.io`), `versions.json` holds the release facts. Edit it and no page:
- `hearth`: `tag`, `commit` (`git rev-parse --short=7 "vX.Y.Z^{commit}"`), `date`, `zip`, `sha256` (step 7) and
  `tests` (the counts of step 4: the pass count first, no period inside).
- `eidolon` and `setup`, if they moved: `tag`, `commit`, `date` and `tests`. `npm`: `version` and `date`.
- `history`: an entry for every tag that is no longer current, in the form of the entries already there.
```sh
node release.mjs && node check.mjs
```
Check: `release.mjs` names a field it cannot use, and otherwise writes the pages. Each `NOTE` it prints is work for a
person, such as a ledger row to add on the page it names: do it, then run both again until `check.mjs` prints `PASS`.
Commit and push; the site is served from `main`. The live download button then fetches the zip with the hash of step 7.

## When the bundled Eidolon changes its defaults
Hearth's tests and sentences describe what the bundled installer does, so a re-sync can make them wrong without a
changed line in Hearth. Review these at every re-sync, and change a test and its sentence together. Line numbers are
those of commit 54b2796; if a file has moved, search it for `hook`, `settings.json` and `restart`.
- `tests/merge-acceptance.test.mjs`: a project install leaves `.claude/settings.json` (line 56) and `.eidolon/backups`
  (lines 67 and 72) and prints `restart Claude Code` (line 54); its plan holds a `CLAUDE.md` block (lines 23 to 31).
  `drive()` answers a fixed list of prompts, so a new picker question stalls it for 30 seconds and fails.
- `tests/install.test.mjs`: more than 100 files copied (line 19), the bundle files and phrases on lines 30 to 31 and
  36 to 39, the receipt shape (lines 52 to 54) and `planDigest` (line 62).
- `tests/update-notice.test.mjs` and `scripts/welcome.mjs` line 15 use the bundled `checkForUpdate`.
  `tests/package.test.mjs`: the npm pack has every locked file. `tests/novice-door.test.mjs`: no skill file has a CR.
- Sentences that promise hooks or name what a project install writes: `README.md` lines 40, 46 to 47 and 65 to 73;
  `scripts/welcome.mjs` lines 4, 82 and 83; `scripts/install.mjs` line 33; `Operator Setup.cmd` line 3;
  `macos/Operator Setup.command` line 2; `READ ME FIRST.txt` lines 32 to 34; `macos/READ ME FIRST.txt` lines 37 to
  39; `HEARTH-SPEC.md` lines 26 to 27 and 113 to 114; `CLAUDE.md` lines 9 to 10; the `description` in `package.json`.
  `docs/decisions/2026-10-13-two-doors.md` is a record: supersede it with a new one.
- Code that mirrors the bundled installer: the `dropped` list in `scripts/sync-bundles.mjs` and
  `tests/sync-refusal.test.mjs` repeat its `SKIP` names; `scripts/welcome.mjs` line 33 expects every preview to hold
  `files`, `diff` or `text`; `scripts/install.mjs` line 8 passes its options straight to `planInstall`.
