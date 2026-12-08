# Releasing Hearth

The maintainer's runbook. Run the commands from the repository root in Git Bash or another POSIX shell, one line at a
time: read the check of a step before you run a line that publishes. `X.Y.Z` is the new Hearth version. Merging and
publishing wait for the owner's instruction.

Nothing becomes public until its own check has passed: a source tag waits for the bundled suites and CI (step 7), the
Hearth tag and the zip are checked before the tag is pushed (steps 7 and 8), the npm package is checked from its tarball
before it is published (step 10), and the GitHub release is a draft until its zip has been downloaded and compared
(step 11).

## Never by hand
- Never edit `skills/` or `vendor-lock.json`. Only `node scripts/sync-bundles.mjs` writes them, from the pinned
  commits. A hand edit fails `--check` in CI and the lock check of every install.
- Never zip the folder by hand. Only `node scripts/build-zip.mjs` builds the zip, from the tag. The zip tools of
  Windows store no executable bit for the macOS doors, and a folder can hold files that were never committed.
- Never move a published tag or replace a published zip or npm version. Fix forward with a new version. The zips
  published up to v0.1.2 predate the build script: its build of the tag v0.1.2 has another hash than the published zip.
- Never add a `hooks` key to `.claude-plugin/plugin.json` or a `hooks/hooks.json` at the root. Claude Code loads a
  plugin's hooks for everyone who installs it, which would wire hooks without the opt-in. `tests/plugin.test.mjs`
  fails on both.

## 1. Choose the source commits (no tag yet)
In `eidolon` and in `eidolon-setup`, each one that changed, on the reviewed commit, pushed to a branch:
```sh
node --test "hooks/*.test.mjs" "scripts/*.test.mjs" && node scripts/selfcheck.mjs && node scripts/eidolon-audit.mjs
node --test "tests/*.test.mjs"     # the line above is for eidolon, this one is for eidolon-setup
git push origin BRANCH && git rev-parse HEAD
```
Check: the tests end with `fail 0` (each repository's `CLAUDE.md` lists its full gates). The last command prints a
commit id of 40 digits: the new pin. A source that did not change keeps its pin. The first `## v` heading of Eidolon's
`CHANGELOG.md` must be the version you will tag in step 7, because the skill reads its own version from that heading.
Do not tag yet. Pins are commit ids, so Hearth can bundle the commit without a tag, and a tag pushed now would name a
commit that Hearth has not yet bundled or tested.

## 2. Move the pins
Work on a branch named `release/vX.Y.Z`; CI runs on every push to `release/**` and to `main`. Each pin is a full
commit id, written in the places below. Check when you are done: `git diff --stat` lists the first three files only.
- `scripts/sync-bundles.mjs`: the `pins` line, both ids.
- `.github/workflows/compatibility.yml` and `.github/workflows/integration-verification.yml`: in each file, the
  `ref:` line under `repository: eidolonofficial/eidolon` and the one under `eidolonofficial/eidolon-setup`.
- `vendor-lock.json`, under `sources`: written by the sync in step 3, never by you.
- Outside this repository: `versions.json` of the website holds the short ids (step 12).
- Old pins in `CHANGELOG.md` and in `docs/decisions/` are history. Leave them.

## 3. Run the sync and its check, then update the plugin manifest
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

Then make `.claude-plugin/plugin.json` match what the sync brought. Claude Code does not look in `skills/eidolon/` for
agents or workflows, so the manifest names them:
- `agents`: a list with one path for each `.md` file under `skills/eidolon/agents/`, written `./skills/eidolon/agents/NAME.md`.
  A folder is rejected (`must end with ".md"`). `ls skills/eidolon/agents/*.md` lists them. Leave the key out while the
  folder does not exist.
- `workflows`: `"./skills/eidolon/workflows/"`, only while `skills/eidolon/workflows/` exists.
- No `hooks` key, whatever the new Eidolon ships.

Check: `node --test tests/plugin.test.mjs` ends with `fail 0`. It fails until the list and the key match the folders.
`git status --short` now also lists `.claude-plugin/plugin.json`.

## 4. Run the tests
The zip test (`tests/build-zip.test.mjs`) packs HEAD, which is still the previous commit here, so it says nothing about this
release. It is left out below and run in step 6.
```sh
node --test $(ls tests/*.test.mjs | grep -v build-zip)
node --test scripts/generator-regression.test.mjs
node --test "skills/eidolon/hooks/*.test.mjs" "skills/eidolon/scripts/*.test.mjs"
node --test "skills/setup/tests/*.test.mjs"
(cd skills/eidolon && node scripts/selfcheck.mjs && node scripts/eidolon-audit.mjs)
git grep -nI -e "$(printf '\342\200\223')" -e "$(printf '\342\200\224')" -- . ':(exclude)skills'
```
Check: every test run ends with `fail 0`, and the generator test ran and did not skip (it needs `.ci-source/`). The
selfcheck ends with `selfcheck: PASS` and the audit prints `PASS`. The last command looks for long dashes and prints
nothing. Write down the pass and skip counts for step 12.

## 5. Set the versions and the changelog, then commit
- `package.json`: set `version` to `X.Y.Z`. All three doors read their version from this file.
- `.claude-plugin/plugin.json`: set `version` to the same `X.Y.Z`. `tests/plugin.test.mjs` fails when the two differ,
  so a changed plugin never carries the version of the release before it.
- `CHANGELOG.md`: turn `## Unreleased` into `## vX.Y.Z (YYYY-MM-DD)`, on top. Under `Bundles`, name the Eidolon and Setup
  versions with their short commit ids, as the earlier entries do.
- Choose `X.Y.Z` for the update check of the bundled skill (`skills/eidolon/scripts/check-updates.mjs`), which compares
  the first `## v` heading of Eidolon's changelog with the latest Hearth tag. `X.Y.Z` must be above the Eidolon version
  that the last Hearth release bundled, or the copies people have never see the update. It must not be above the
  Eidolon version bundled now, or the skill prints `UPDATE AVAILABLE` again after every update. The number of the new
  Eidolon meets both.
- When the rule cannot be met, do not bend it quietly and do not move a pin to make it fit:
  - Eidolon did not change, so nothing is above the old version and not above it at once. The first rule cannot hold.
    Take the smallest `X.Y.Z` above the last Hearth tag that is not above Eidolon's version. Copies of the skill
    will not print the update line; the picker and the novice doors still name the new Hearth. Say so in the changelog.
  - No `X.Y.Z` fits even the second rule, because the last Hearth tag is already at or above the Eidolon version
    bundled now. Stop and ask the owner. Recommended: a docs-only Eidolon release with a higher version, through
    steps 1 to 5, which makes both rules hold and keeps the update line true. The other way is to ship Hearth above
    Eidolon and write in the changelog and the release notes that the skill's `UPDATE AVAILABLE` line shows after each
    update until Eidolon's next release.
```sh
node scripts/welcome.mjs --version
git add -A && git diff --cached --stat
git commit -m "release: bundles at eidolon vA.B.C, package X.Y.Z" && git push origin release/vX.Y.Z
```
Check: the first command prints `X.Y.Z`. Before you commit, the staged list holds only files you meant to change, and
no secret. On GitHub, `Hearth compatibility` and `Reviewed ecosystem integration` pass on Linux, Windows and macOS.

## 6. After the release commit: the zip and the plugin
These checks need the release commit to exist, because the zip is built from committed content.
```sh
node --test tests/build-zip.test.mjs
node scripts/build-zip.mjs --ref HEAD --out "$(mktemp -d)"
claude plugin validate .
claude plugin validate .claude-plugin/plugin.json
```
Check: the zip tests end with `fail 0`. They build HEAD and read `HEARTH-SPEC.md` from inside the zip, so the "What
ships" list is checked against what the zip really holds. The trial build prints the commit of this release, and a
file count and a `sha256:` line. Both validate lines end in `Validation passed`. Warnings about a missing icon or a
`CLAUDE.md` at the plugin root are accepted; an error is not. Run them with the newest Claude Code you have, and with the
one on your PATH if it is older: an older one checks only the marketplace file when it is given the folder, and the second
line checks the plugin and its skills. On Claude Code 2.1.206 the second line failed for Eidolon 0.1.3, whose `SKILL.md`
description holds a `: ` that a strict YAML parser rejects ("loads with empty metadata"), and passed for the 0.2 `SKILL.md`.
Eidolon fixes that in its source; Hearth never edits `skills/`. A failure here means a new commit on the release branch and
a new CI pass before step 7.

## 7. Tag the sources, then tag Hearth (nothing pushed for Hearth yet)
Only now, with the bundled suites and CI passed, tag each source that changed, on the commit that Hearth pins. Check the
tag before you push it:
```sh
git tag -a vA.B.C EIDOLON_COMMIT_ID -m "vA.B.C" && test "$(git rev-parse "vA.B.C^{commit}")" = EIDOLON_COMMIT_ID && git push origin vA.B.C
```
Run that in `eidolon`, and the same with the Setup id in `eidolon-setup`. Then tag Hearth locally, on the commit that CI
passed, as v0.1.1 and v0.1.2 were tagged:
```sh
git tag -a vX.Y.Z -m "vX.Y.Z"
git show vX.Y.Z:package.json | grep '"version"'
git show vX.Y.Z:.claude-plugin/plugin.json | grep '"version"'
git rev-parse "vX.Y.Z^{commit}" HEAD
```
Check: both version lines say `X.Y.Z`, and the two ids are the same: the commit CI passed. The Hearth tag is only local.
If a check fails, delete the local tag with `git tag -d vX.Y.Z`, fix, and tag again.

## 8. Build the zip and record its SHA-256
```sh
node scripts/build-zip.mjs
```
It packs the local tag into `dist/Hearth-vX.Y.Z.zip` (Git ignores `dist/`), in the folder `Hearth-vX.Y.Z` that the install
commands on the website run from. It stops if the tag is missing or holds another `package.json` version.
`--ref HEAD` makes a trial build. `tests/`, `.github/`, `.gitattributes` and `.gitignore` stay out of the zip.
Check: the printed commit is the tagged one, and a second run prints the same `sha256:` line. Record that hash. Another
Git or zlib version can pack the same files into other bytes, so the hash that counts is that of the file you upload.

## 9. Push the Hearth tag and merge
Steps 7 and 8 passed, so the tag may become public. Then merge the branch with a merge commit.
```sh
git push origin vX.Y.Z
git checkout main && git merge --no-ff release/vX.Y.Z && git push origin main
```
Check: `git ls-remote origin "refs/tags/vX.Y.Z*"` lists the tag, and `git rev-parse main^2 "vX.Y.Z^{commit}"` prints the
same id twice: `main` is a merge commit whose second parent is the tagged commit.

## 10. Publish the npm package
npm comes before the GitHub release. Once the release is the latest, the picker answers `yes` at `Update now?` by
running `npm exec eidolon-hearth@X.Y.Z`, and that fails until npm has the version. Publish what you have just
installed from the tarball, not what you hope the folder holds.
```sh
git checkout vX.Y.Z && git status --short --ignored
PACK="$(mktemp -d)" && npm pack --pack-destination "$PACK"
npm install --prefix "$PACK/try" "$PACK/eidolon-hearth-X.Y.Z.tgz"
node "$PACK/try/node_modules/eidolon-hearth/scripts/welcome.mjs" --version
node "$PACK/try/node_modules/eidolon-hearth/scripts/install.mjs" --home "$(mktemp -d)"
npm publish && git checkout main
D="$(mktemp -d)" && npm install --prefix "$D" eidolon-hearth@X.Y.Z
node "$D/node_modules/eidolon-hearth/scripts/install.mjs" --home "$(mktemp -d)"
npm view eidolon-hearth version && (cd "$(mktemp -d)" && npx -y eidolon-hearth@X.Y.Z --version)
```
Check: before the `npm pack` line, every line of `git status` starts with `!!` (ignored) and none is under `skills/`
or `scripts/`. npm packs the files on disk, and a stray file under `skills/` makes the lock check refuse every install.
From the tarball, `--version` prints `X.Y.Z` and the install line prints a preview with `"dryRun": true`: that line runs
the lock check on the packed bytes. `Locked source file is missing` or `Bundled file differs` means the pack and the
lock disagree: do not publish. `npm publish` can ask for a sign-in in the browser; if its link expires before it is
approved, npm fails with `E404` on `/-/v1/done` and publishes nothing, so run `npm publish && git checkout main` again.
After the publish, the same install line runs the lock check against what npm serves, and must print the same preview.
If it does not, the version is already public and cannot be replaced: run
`npm deprecate eidolon-hearth@X.Y.Z "do not use"`, and fix forward with a new version. An install that finds no such
version is not that failure. For a few minutes after `+ eidolon-hearth@X.Y.Z`, npm says that the package is being
processed; `npm install`, `npx` and `npm view` of `X.Y.Z` answer `ETARGET` or `404`, and
`npm view eidolon-hearth version` still prints the version before. Wait, then run the last three lines again, and judge
only an install that ran. The last line prints `X.Y.Z` twice; npx runs in an empty folder so that it cannot answer from
the repository's files.

## 11. Create the GitHub release with the zip
Put the changelog section and the line `SHA-256 of Hearth-vX.Y.Z.zip: HASH` into `dist/notes.md`. The release starts as a
draft, so that nobody is offered the update before its zip has been downloaded and compared.
```sh
gh release create vX.Y.Z dist/Hearth-vX.Y.Z.zip --draft --verify-tag --title "Hearth vX.Y.Z" --notes-file dist/notes.md
gh release download vX.Y.Z --pattern "Hearth-vX.Y.Z.zip" --dir dist/check
sha256sum dist/check/Hearth-vX.Y.Z.zip dist/Hearth-vX.Y.Z.zip
```
Check: the last command prints the hash of step 8 twice (`shasum -a 256` on macOS). If `gh` cannot find the draft by its
tag, `gh release list` shows it, and its page offers the asset to a signed-in person. Only then publish it:
```sh
gh release edit vX.Y.Z --draft=false --latest
curl -L -o dist/check.zip https://github.com/eidolonofficial/Hearth/releases/download/vX.Y.Z/Hearth-vX.Y.Z.zip
sha256sum dist/check.zip
```
Check: the public download has the same hash again. The release is neither a draft nor a pre-release: every door asks
GitHub for the latest release, and from now on older copies offer the update.

## 12. Update the website
In the website repository (`eidolonofficial.github.io`), `versions.json` holds the release facts. Edit it and no page:
- `hearth`: `tag`, `commit` (`git rev-parse --short=7 "vX.Y.Z^{commit}"`), `date`, `zip`, `sha256` (step 8) and
  `tests` (the counts of step 4: the pass count first, no period inside).
- `eidolon` and `setup`, if they moved: `tag`, `commit`, `date` and `tests`. `npm`: `version` and `date`.
- `history`: an entry for every tag that is no longer current, in the form of the entries already there.
```sh
node release.mjs && node check.mjs
SITE="$(node -p "JSON.parse(require('fs').readFileSync('versions.json','utf8')).hearth.sha256")"
LIVE="$(curl -sL https://github.com/eidolonofficial/Hearth/releases/download/vX.Y.Z/Hearth-vX.Y.Z.zip | sha256sum | cut -d' ' -f1)"
[ "$SITE" = "$LIVE" ] && echo "MATCH $LIVE" || echo "DIFFERENT: site $SITE, release $LIVE"
```
Check: `release.mjs` names a field it cannot use, and otherwise writes the pages. Each `NOTE` it prints is work for a
person, such as a ledger row to add on the page it names: do it, then run both again until `check.mjs` prints `PASS`.
The last line must print `MATCH`: the hash typed into `versions.json` is the hash of the zip that people download
(`shasum -a 256` in place of `sha256sum` on macOS). On `DIFFERENT`, correct `versions.json` to the release's hash and run
the lines again; never the other way round. Commit and push; the site is served from `main`. The live download button then
fetches the zip with the hash of step 8.

## When the bundled Eidolon changes its defaults
Hearth's tests and sentences describe what the bundled installer does, so a re-sync can make them wrong without a
changed line in Hearth. Review these at every re-sync, and change a test and its sentence together. Line numbers are
approximate; if a file has moved, search it for `hook`, `settings.json` and `restart`.

When Eidolon 0.2 is bundled (a project install wires no hooks; `--guards` and `--unwire` exist), flip these (done in
Hearth v0.2.0; kept as the pattern for the next change of defaults):
- `tests/merge-acceptance.test.mjs`, near line 56: it already checks that a plain project install does not create
  `.claude/settings.json` (`prepareHearth` passes `wireHooks: false` unless `--guards`, whatever the bundle); add a check
  that it wrote the stub `.claude/eidolon-manifest.yaml`, which 0.1.3 does not write. Line 54 (`restart Claude Code`) and
  the `CLAUDE.md` block (lines 23 to 31) stay.
- `tests/guard-flags.test.mjs`: the two refusal tests (`install.mjs` and `welcome.mjs` with the old bundle) call
  `oldBundle()` and fail when the bundle supports the flags, on purpose. Replace them with tests that a `--guards` preview
  plans `.claude/settings.json` and `.eidolon/policy-manifest.json`, that `--unwire` after a `--guards` install removes
  them, and that the notes print. The version-gate test and the tests that use the stand-in installer stay.
- The sentences that describe a project install, written for 0.2 and untrue until it is bundled: the README sections "What a
  project install writes" and "The example guard pack", the closing lines of `scripts/welcome.mjs`, the help line of
  `scripts/install.mjs`, both READ ME FIRST files, `HEARTH-SPEC.md` (the operator door flow and section 12),
  `CLAUDE.md` (the routes) and the `package.json` description. Preview a project install and a `--guards` install of
  a fresh folder, read what the plan lists, and make each sentence say exactly that. The README also names the marked
  sections (`eidolon:begin` and `eidolon:end`).
- `skills/eidolon/agents/` and `skills/eidolon/workflows/` now exist: update `agents` and `workflows` in
  `.claude-plugin/plugin.json` (step 3; `tests/plugin.test.mjs` fails until you do). The novice door and the picker copy these
  folders into the skill folder as files. Confirm how the new Eidolon puts its agents where Claude Code reads them, and make
  the README say so.
- `tests/install.test.mjs` line 19 (more than 100 files copied) and the bundle phrases on lines 30 to 31 and 36 to 39 still
  have to hold; read them against the new bundle.

When Eidolon 0.3 is bundled (no guard pack; `--guards`, `--unwire` and `--work-type` refused by name; a folder that
still runs the pack refused), these changed (done in Hearth v0.3.0):
- `scripts/install.mjs` lost `assertGuardFlags`, `guardFlagsSupported` and `bundledEidolonVersion`. Both doors hand the two
  flags to the bundled installer, which refuses them by name.
- `tests/guard-flags.test.mjs` was rewritten for the refusals, with a project built from the bundled
  `skills/eidolon/scripts/fixtures/wired/`. `tests/install.test.mjs` names the 0.3 files and checks that the pack's hook
  files are gone.
- The `agents` list of `.claude-plugin/plugin.json` lost `skill-scout.md`.
- The README (the section "A project that Eidolon 0.1 or 0.2 wired" and Uninstall), the help line of `scripts/install.mjs`,
  the closing lines of the picker, both operator starters, `HEARTH-SPEC.md`, `CLAUDE.md` and the `package.json`
  description were read against a preview of a project install and against the refusals.
- The refusal text links to `docs/migrating-from-the-guard-pack.md` on the `main` branch of `eidolonofficial/eidolon`.
  The link works once that release is merged into Eidolon's `main`; ask the owner for that merge before step 10.
- Eidolon marks its review fixture `scripts/fixtures/seeded-defects/` and `scripts/live-e2e.test.mjs` `export-ignore`,
  so its installer and `git archive` leave them out. The `skip` pattern of `scripts/sync-bundles.mjs` names both, and
  `tests/install.test.mjs` checks that neither is bundled.

At every re-sync:
- `git -C .ci-source/eidolon ls-files -- ':(attr:export-ignore)'` lists what Eidolon keeps out of its installs; every
  path it prints belongs in the `skip` pattern of `scripts/sync-bundles.mjs`, or the bundle ships it.
- `tests/merge-acceptance.test.mjs`: a project install leaves `.eidolon/backups` (lines 67 and 72) and prints
  `restart Claude Code` (line 54); its plan holds a `CLAUDE.md` block (lines 23 to 31). `drive()` answers a fixed list of
  prompts, so a new picker question stalls it for 30 seconds and fails.
- `tests/install.test.mjs`: the bundle files and phrases, the receipt shape (lines 52 to 54) and `planDigest` (line 62).
- `tests/update-notice.test.mjs` and `scripts/welcome.mjs` use the bundled `checkForUpdate`.
  `tests/package.test.mjs`: the npm pack has every locked file. `tests/novice-door.test.mjs`: no skill file has a CR.
- `tests/guard-flags.test.mjs` builds a wired project from the bundled `skills/eidolon/scripts/fixtures/wired/` and matches
  the bundled refusal text: the pinned 0.2.0 unwire command and the migration note.
- Code that mirrors the bundled installer: the `dropped` list in `scripts/sync-bundles.mjs` and
  `tests/sync-refusal.test.mjs` repeat its `SKIP` names; `showPlan` in `scripts/install.mjs` prints a preview that holds
  `files`, `diff`, `text` or only a `note`, and one with none of them; `scripts/install.mjs` passes its options straight to
  `planInstall` (a key the bundled installer does not know is ignored without a word; 0.3 still names `wireHooks`, `unwire`
  and `workType`, only to refuse them). A plan result may carry `notes`; the picker and the CLI print them.
- `docs/decisions/2026-10-13-two-doors.md` and `docs/decisions/2026-12-01-plugin-first-no-default-hooks.md` are records:
  supersede them with a new one, never edit them.
