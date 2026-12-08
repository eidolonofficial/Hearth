# Changelog

## v0.3.1 (2026-12-08)

A fix of the picker's update offer on Windows, where Hearth 0.2.0 and 0.3.0 let a yes to
`Update now?` run an `npm.cmd` from the current folder.

Bundles

- Eidolon at v0.3.1 (54aee11). No behavior of the installer or of a build changes. Way 3 of
  `skills/eidolon/docs/migrating-from-the-guard-pack.md` takes the `deny` rules of each entry of
  `configurations`, less its `denyBefore` rules, out of the settings file at that entry's `path`;
  it had pointed at a `deny` list that does not exist. `scripts/live-e2e.mjs --claude PATH` runs the
  program at that path again. `references/current-platform-contract.md` records two host facts of a
  headless run, and `hooks/README.md` says which template hooks were seen in a live session. Setup
  stays at v0.3.0 (0230112).

Fixed

- The picker's update offer (`scripts/welcome.mjs`) starts npm without a shell. Started outside npm
  on Windows, it ran `npm.cmd` through cmd.exe, with two effects. cmd.exe looks in the current
  folder first, so a yes to `Update now?` in a folder that held its own `npm.cmd` ran that file. And
  the arguments reached cmd.exe unescaped: Node printed its DEP0190 warning, and a `&` in a folder
  name cut the command, so cmd.exe tried to run the rest of the name as a program. It now runs the
  `npm-cli.js` that `npm.cmd` runs, from the folder of `node.exe` or from an absolute folder on PATH
  (a relative entry such as `.` names the current folder, and is skipped), and every argument
  reaches npm as given; with no npm in either place it says that it cannot start, before it runs
  anything. Tests: `tests/update-notice.test.mjs`, each red before its change on Windows, and each
  checks that npm itself ran.

## v0.3.0 (2026-12-07)

Hearth's bundle moves to Eidolon 0.3, a small plugin: the guard pack is retired, no route wires
hooks, and the picker and the installer refuse a project that an older Eidolon wired until that
wiring is out.

Bundles

- Eidolon at v0.3.0 (12f1ba6): the guard pack, its shell parser and the installer options
  `--guards`, `--unwire` and `--work-type` are removed; the installer refuses a folder whose settings
  still run the pack's hook files and prints the commands of the 0.2.0 installer that take them out
  (`skills/eidolon/docs/migrating-from-the-guard-pack.md`). Autopilot mode and the `skill-scout`
  agent are gone, so the roster has 16 agent files. Eidolon's review fixture
  (`scripts/fixtures/seeded-defects/`) and `scripts/live-e2e.test.mjs`, which reads it, stay in the
  Eidolon repository: Eidolon marks both `export-ignore`, and the bundle leaves them out.
- Setup at v0.3.0 (0230112): the hook rule and the README no longer name the guard pack or
  `--guards`, its copy of the interview loses the autopilot questions with Eidolon's, and the
  first-run rule no longer says that the permission posture of an unattended run is always asked.

Changed

- `--guards` and `--unwire` reach the bundled installer, which refuses each by name, writes nothing
  and prints the unwire commands. Hearth's own gate for them (`assertGuardFlags`,
  `guardFlagsSupported`, `bundledEidolonVersion` in `scripts/install.mjs`) is removed, and the picker
  no longer lists them among its options.
- The README, `HEARTH-SPEC.md`, `CLAUDE.md`, the help line of `scripts/install.mjs`, the closing
  lines of the picker, both operator starters and the `package.json` description say what a 0.3
  install does. The README section on the example guard pack becomes "A project that Eidolon 0.1 or
  0.2 wired", and Uninstall names the pinned `npx -y eidolon-hearth@0.2.0 . --unwire` in place of
  `@latest`, which no longer unwires.
- After an install the picker names the migration note at its installed path, so a person with
  older wired projects learns the steps before an update there is refused.
- `.claude-plugin/plugin.json` lists 16 agents (`skill-scout.md` left with Eidolon 0.3).
- The skip pattern of `scripts/sync-bundles.mjs`, which `vendor-lock.json` records as `excluded`,
  also names the two paths that Eidolon marks `export-ignore`.
- `tests/guard-flags.test.mjs` is rewritten for the refusals: both flags through both doors, and a
  project wired by the 0.2.0 guard pack through both doors that plan (`scripts/install.mjs` and the
  picker), with and without `--yes`, with nothing written. `tests/install.test.mjs` checks that the
  bundle carries the starter guard and the migration note, and none of the pack's hook files, the
  review fixture or the tests that read it.

Added

- `docs/decisions/2026-12-07-v0.3-no-guard-flags.md`, which supersedes
  `2026-12-01-plugin-first-no-default-hooks.md` in part.

## v0.2.0 (2026-12-01)

Hearth becomes a Claude Code plugin marketplace, and its bundle moves to Eidolon 0.2: a project
install wires no hooks, and `--guards` and `--unwire` reach the bundled installer.

Bundles

- Eidolon at v0.2.0 (52797b0): the guard pack becomes an opt-in example, frozen at this release,
  Eidolon generates a project's own safety rules, and the build pipeline gets an executor
  (`skills/eidolon/workflows/`) and a roster of 17 agents (`skills/eidolon/agents/`), both named in
  the plugin manifest. It carries the fixes for the 95 findings of a Claude Security scan.
- Setup at v0.2.0 (d1f7a31): the first-run flow matches a project install that wires no hooks,
  and the install line is the two-line plugin route.

Added

- A Claude Code plugin, the first route in. `.claude-plugin/plugin.json` (`eidolon`) and
  `.claude-plugin/marketplace.json` (`hearth`) make this repository installable with
  `/plugin marketplace add eidolonofficial/Hearth` and `/plugin install eidolon@hearth` inside
  Claude Code, or `claude plugin install eidolon --marketplace eidolonofficial/Hearth` in a
  terminal (Claude Code 2.1.292 or later). The skills are `eidolon:eidolon` and
  `eidolon:setup`. The plugin has no hooks key and the repository has no `hooks/hooks.json`.
  `tests/plugin.test.mjs` checks both manifests, that the plugin version equals `package.json`,
  that no hooks are declared, and that the `agents` list and `workflows` key match
  `skills/eidolon/`.
- `--guards` and `--unwire` in `scripts/install.mjs` and `scripts/welcome.mjs`. They reach the bundled
  Eidolon installer as `wireHooks` and `unwire`, and only when the bundle's first `## vX.Y.Z`
  heading is 0.2.0 or later. With an older bundle they are refused before anything is planned, with
  a message that names the bundled version and says the flags arrive with Eidolon 0.2.
  `tests/guard-flags.test.mjs` covers the version gate, the refusal for an older bundle, the option
  mapping against a stand-in installer, and a real `--guards` then `--unwire` round trip through the
  bundled installer, by `scripts/install.mjs` and by the picker.
- The picker and the installer CLI print every note a plan result carries. A plan with nothing
  to change (an unwire that finds nothing wired) prints its notes and asks nothing.
- `Operator Setup.cmd` and `macos/Operator Setup.command` pass their arguments on to the picker.
- `docs/decisions/2026-12-01-plugin-first-no-default-hooks.md`, which supersedes
  `2026-10-13-two-doors.md`.

Changed

- The picker refuses an option it does not know, by name, where it used to drop it without a word.
- The picker no longer treats every error that mentions `--replace` as an existing skill.
- The picker's plan listing no longer throws on a preview that holds neither a diff nor text, only a file
  list or a note (it moved to `showPlan` in `scripts/install.mjs`).
- The sentences that promised hooks now say what a project install does with Eidolon 0.2: it
  writes the skill, a `CLAUDE.md` block, a `.gitignore` block and a stub manifest, and wires no
  hooks. `--guards` adds the example guard pack and `--unwire` takes it out. This covers the
  README, both READ ME FIRST files, HEARTH-SPEC.md, CLAUDE.md, the help line of
  `scripts/install.mjs`, the picker, and the `package.json` description. On hooks they hold with
  the bundle at Eidolon 0.1.3 too: `prepareHearth` passes `wireHooks: false` unless `--guards` is
  given, so the bundled installer, which wired hooks on every project install before 0.2, wires
  none. `tests/merge-acceptance.test.mjs` checks that a project install writes no
  `.claude/settings.json`, and that it writes the stub `.claude/eidolon-manifest.yaml`.
- The installer CLI names an option it does not know (`Unknown option: --frobnicate`), as the
  picker does.
- README, Uninstall: take wired hooks out first with `npx eidolon-hearth@latest . --unwire`, which
  also removes the hooks an earlier Hearth wired; say which settings keys 0.1.x set and stay.
- README: the routes in order (plugin, zip, npm and git), how to update and how to uninstall, and a
  "Check it" that does not send a zip user to tests the zip does not carry.
- HEARTH-SPEC.md "What ships" lists what the zip holds, `.claude-plugin/`, `package.json`,
  `scripts/build-zip.mjs` and `docs/RELEASING.md` included.
- `docs/RELEASING.md`: the source tags wait until the bundled suites and CI pass; the zip checks run
  after the release commit; the version rule says what to do when it cannot be met; npm is
  checked from the packed tarball before it is published and from what npm serves after; the tag
  and the release are checked before they are public (a draft release first); the hash on the
  website is compared with the uploaded zip; plugin steps; the 0.2 flip list.

Not done

- No icon: the logo in `assets/` is not square.

## v0.1.2 (2026-10-14)

Bundles

- Eidolon at v0.1.3 (40bee9b). Setup stays at v0.1.0. Nothing in Hearth's own doors or picker changed.

## v0.1.1 (2026-10-14)

Bundles

- Eidolon at v0.1.2 (6a416f0): hook review rounds 5 and 6, the update check, the house persona's
  problem-solving method, the token economy reference. Setup stays at v0.1.0 (2733f2e). The lock
  lists 164 files.

Added

- The npm package `eidolon-hearth`: `npx eidolon-hearth` runs the operator picker from npm, and
  `npx eidolon-hearth .` installs into the current project with its hooks. The package ships the
  picker, the installer, the two bundles and the lock; `tests/package.test.mjs` checks the pack
  against the lock.
- An update check in every door. Each door asks GitHub once for the latest Hearth release
  (three seconds at most, silent on failure, `EIDOLON_UPDATE_CHECK=0` turns it off) and asks
  before it acts: the novice doors open the download page on `yes`, the picker runs the newer
  version through `npm exec` with the same arguments. The Eidolon skill runs the same check at
  its start (`scripts/check-updates.mjs`, cached for a day) and asks before updating.
  `tests/update-notice.test.mjs` drives all three doors against a local release server.
- Picker flags `--yes` (apply without typed answers; replaces with a backup), `--home <path>`
  and `--version`.

Changed

- Bundles leave out each source repository's root `.gitignore`, because npm renames that file
  inside a published package.

## v0.1.0 (2026-10-13)

Removed

- The three graphical installers: the Windows WPF window (`gui/`), the macOS app
  (`macos/Hearth.app`), and the browser installer (`installer/`, `scripts/hearth-ui.mjs`,
  `scripts/graphical-installer.mjs`). Their legacy copy cores, launchers and tests went with them.
- Support for a second host. Hearth installs for Claude Code only.
- The optional tool cards and the dependency offers that went with them.
- `scripts/prepare-legacy.mjs`, `.ci/`, and the `apply-native-ui`, `ui-snapshot` and
  `regenerate-bundles` workflows.
- `AGENTS.md`. Claude Code reads `CLAUDE.md`, which carries the maintenance rules itself.

Added

- The novice door: `Start Here.cmd` with `welcome.ps1` (PowerShell 5.1) and
  `macos/Welcome.command` (bash). No Node, no hooks, no third-party tools. They ask
  `replace` or `skip` for an existing skill and back up the old folder to
  `.claude/skills/.hearth-backups/<yyyyMMdd-HHmmss>/<name>`.
- The operator door: `Operator Setup.cmd` and `macos/Operator Setup.command` check for
  Node 22 or newer, then run the Claude-only picker `scripts/welcome.mjs`.
- `tests/novice-door.test.mjs`: the novice scripts contain no `node` token, the
  PowerShell parser reports 0 errors, `bash -n` passes, and a real copy into a temp
  folder matches `skills/` byte for byte, then backs up on replace.
- `docs/decisions/2026-10-13-two-doors.md`.

Changed

- `scripts/install.mjs` is Claude-only. The `--host` option is gone. It passes `vendor-lock.json`
  to the bundled installer, so every bundled file is verified before a plan exists, and `--yes`
  needs `--expect-plan` with the digest the preview printed.
- `scripts/welcome.mjs` no longer asks for a host. It prints the proposed text, the settings
  diff and the replace lists (added, changed, removed) under their paths, and needs the literal `yes`.
- CI runs the Hearth tests, the bundled Eidolon and Setup suites, selfcheck and audit on
  Linux, Windows and macOS, and fails if the novice scripts mention Node.
- README, READ ME FIRST files, HEARTH-SPEC.md, CLAUDE.md and CREDITS.md describe what ships.
- `skills/` and `vendor-lock.json` regenerated with `node scripts/sync-bundles.mjs` from eidolon 067434664e3630b52ef1f1d4460bafd2c5c9274a and eidolon-setup 2733f2e9c5d09c26040c2348ad082b2adf93513d; CI checks out those commits.
- `tests/novice-door.test.mjs` also runs the bash door and the operator wrapper for real
  wherever bash exists, so the Linux and macOS CI runners exercise the macOS door (copy,
  skip, replace with backup, option refusals, picker handoff).

Not done

- The macOS doors have run on GitHub's macOS runner and under WSL Ubuntu, not yet on a
  user's own Mac.
