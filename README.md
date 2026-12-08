# Hearth

Hearth installs two skills for Claude Code: Setup and Eidolon.

Setup asks a few short questions at the start of a session and keeps notes for
you. Eidolon reads a project and writes the files Claude Code needs to work well
in it. In Claude Code you start them with `/setup` and `/eidolon`. Installed as
a plugin, the same two skills are named `/eidolon:setup` and `/eidolon:eidolon`.

Hearth works with Claude Code only. Pick one of the ways in below. They are listed in
the order to try them. Use one, not several: a plugin next to a copy from the zip gives you
two copies of each skill.

## 1. The plugin

Use this if you already have Claude Code. Type these two lines inside Claude Code, one at a time:

```
/plugin marketplace add eidolonofficial/Hearth
/plugin install eidolon@hearth
```

Or, in a terminal, one line does both (Claude Code 2.1.292 or later):

```
claude plugin install eidolon --marketplace eidolonofficial/Hearth
```

Claude Code fetches the plugin from this repository and keeps a copy. It adds the two skills,
the specialist agents and the build workflow that Eidolon ships (the agents are named like
`eidolon:verifier`), and nothing else: the plugin has no hooks and changes no settings.
Claude Code does the copying, so Hearth's own preview, lock check and backups (routes 2 and 3)
do not apply here. The plugin writes nothing into your projects; Eidolon does that when you ask it to.

## 2. The zip, with its two starters

Download `Hearth-vX.Y.Z.zip` from the
[latest release](https://github.com/eidolonofficial/Hearth/releases/latest) and unpack it.
It holds two starters, a novice door and an operator door. Use one.

### The novice door

Use this if you want the skills and nothing else. Installing needs no Node, no Git and no extra tools;
Eidolon itself then needs Node 22 and Git when it runs.

- Windows: double-click `Start Here.cmd`. It runs `welcome.ps1` in Windows PowerShell 5.1.
- macOS: open `macos/Welcome.command`. It is a plain bash script. Status: run on GitHub's macOS
  runner on 2026-10-13 (the test copies, skips and replaces there) and under WSL Ubuntu; not yet
  on a user's own Mac.

It copies the `skills/` folder into `.claude/skills` in your user folder, so you end up
with `.claude/skills/eidolon` and `.claude/skills/setup`. It writes nothing else.
It adds no hooks and installs no other tool.

If a skill is already there, it asks `replace` or `skip`. Skip is the default. On
replace, your old folder moves to `.claude/skills/.hearth-backups/<yyyyMMdd-HHmmss>/<name>`
before the new one is copied. Each file is printed as it lands.

Both scripts accept test flags: `-Yes -Home <path>` on Windows and
`--yes --home <path>` on macOS. `-Yes` replaces without asking. `-Home` swaps your user
folder for another one.

Before it copies, each door asks GitHub once for the latest Hearth release (one request to
`api.github.com`, three seconds at most, nothing sent but a fixed user agent). If a newer
release exists it says so and asks; `yes` opens the download page and stops, Enter continues
with the copy you have. No answer from GitHub means no notice. Set `EIDOLON_UPDATE_CHECK=0`
to turn the check off.

### The operator door

Use this if you want the skills in one project. It needs Node 22 or newer.

- Windows: double-click `Operator Setup.cmd`.
- macOS: open `macos/Operator Setup.command`. Status: run on GitHub's macOS runner on 2026-10-13;
  not yet on a user's own Mac.
- Any terminal: `node scripts/welcome.mjs`.

From a terminal, both starters pass their arguments on, for example
`"Operator Setup.cmd" C:\work\app` in Command Prompt, or
`& ".\Operator Setup.cmd" C:\work\app` in PowerShell. The macOS starter runs from the Hearth folder, so give
it a project as a full path: a dot there means the Hearth folder.

The picker is described under route 3.

## 3. npm and git

These run the same picker as the operator door. They need Node 22 or newer.

- npm: `npx eidolon-hearth` for user skills, or `npx eidolon-hearth .` inside a project.
- Git: clone this repository, check out a release tag, and run `node scripts/welcome.mjs`.

It checks your Node version first. If Node is missing or too old, the starters point you to
https://nodejs.org and stop. The picker then asks GitHub once for the latest Hearth release (cached
for a day; `EIDOLON_UPDATE_CHECK=0` turns it off). If a newer one exists it asks `Update now?`;
`yes` runs the newer version in place of this one through `npm exec`, with the same arguments,
and Enter continues with this copy. Then it asks for a project folder. Blank means user skills
only. Flags: `--yes` applies without the typed answers (an existing copy is replaced, with a
backup, and the update question is skipped), `--home <path>` swaps your user folder (tests),
`--version` prints the version. Any other option is refused by name before anything is planned.
`--guards` and `--unwire` left with the guard pack in Eidolon 0.3: the bundled installer refuses
each by name and prints the steps under "A project that Eidolon 0.1 or 0.2 wired". Inside a Claude Code session, the Eidolon skill
runs the same check at its start and asks you before it runs `npx -y eidolon-hearth@latest --yes`.

Before it plans, it checks every bundled file against `vendor-lock.json` and stops on a
mismatch. It shows every path it will write under "Proposed locations:", with the text it
will add or the files a replacement adds, changes and removes, and
every note the installer has. It writes only after you type `yes`. Then it prints the
verified file count, the path of the backup receipt, and the next step.

### What a project install writes

A project install writes these inside the project, and no hooks, no permission rules and no
change to `.claude/settings.json`:

- `.claude/skills/eidolon` and `.claude/skills/setup`
- marked sections in `CLAUDE.md` and `.gitignore`, between `eidolon:begin` and `eidolon:end` lines
- a stub `.claude/eidolon-manifest.yaml`

Restart Claude Code in the project to pick up the skills. A skill that is already installed
and identical to the bundled one is left as it is and needs no `replace`.

### A project that Eidolon 0.1 or 0.2 wired

Eidolon 0.3 no longer ships the example guard pack, and `--guards` and `--unwire` left with it.
A project install of Eidolon 0.1, and one of Eidolon 0.2 made with `--guards`, still runs the
pack's hook files from `.claude/settings.json`. Replacing the skill there would remove those files,
and a hook entry written with `"onFailure": "block"` then blocks every shell, write and agent call
it matches. So the picker and `scripts/install.mjs`, the two doors that replace a project's skill,
refuse such a project, and a folder given to `--home` that is wired the same way: they name the
entries they found, print the commands that take the wiring out, and write nothing. The novice door
and the plugin replace no project's skill. The 0.2.0 installer is the last one that can unwire, and its npm package does not change.
From a terminal at the project root:

```
EIDOLON_UPDATE_CHECK=0 npx -y eidolon-hearth@0.2.0 . --unwire
```

In PowerShell, `$env:EIDOLON_UPDATE_CHECK = '0'; npx -y eidolon-hearth@0.2.0 . --unwire`. The
variable stops the 0.2.0 picker from offering a newer version, which has no `--unwire`. Then run
this install again. Every step, and the recovery for a project that is already blocked, is in the
bundled `skills/eidolon/docs/migrating-from-the-guard-pack.md`.

For rules of your own, the bundled `skills/eidolon/references/hook-generation.md` shows a
permission rule, a hookify rule and a copy of `hooks/starter-guard.mjs`. For isolation, use
Claude Code's sandbox mode or a container, permission deny rules and git.

If a skill already exists and differs, you must type `replace` to review a replacement plan.
Old files are kept under `.eidolon/backups/<id>/` in the target folder, with a
`receipt.json`. Nothing is deleted. A plan that changed after you reviewed it is
refused, and a failed install is never reported as a success.

For scripts, `node scripts/install.mjs [--project PATH | --home PATH] [--yes --expect-plan DIGEST] [--replace]`
previews by default. The preview prints a `planDigest`; `--yes` is refused unless `--expect-plan`
carries that digest, so only the previewed plan is applied.

## Update

- Plugin: `claude plugin marketplace update hearth`, then `claude plugin update eidolon@hearth`,
  then restart Claude Code.
- Zip: download the new zip and run the same starter again. An existing copy is kept in a
  backup folder when you answer `replace`.
- npm: `npx eidolon-hearth@latest`. The picker also offers the newer version when it finds one.
- Git: check out the new release tag and run the picker again.

## Uninstall

- Plugin: `claude plugin uninstall eidolon@hearth`, then `claude plugin marketplace remove hearth`.
- User skills (zip or npm): delete `.claude/skills/eidolon` and `.claude/skills/setup` in your user
  folder. A copy that Hearth saved is in `.claude/skills/.hearth-backups` or `.eidolon/backups`.
- A project install: if Eidolon 0.1 or 0.2 wired it (an install of 0.3 wires nothing), first take
  the hooks out, before you delete anything, with the 0.2.0 installer:
  `EIDOLON_UPDATE_CHECK=0 npx -y eidolon-hearth@0.2.0 . --unwire` (the PowerShell form is above).
  It also takes out the hooks that a project install from an earlier Hearth wired (Eidolon 0.1.x
  wired them without `--guards`), and it leaves `effortLevel`, `maxEffortLevel` and
  `env.CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`, which those versions set, with a note: delete the
  ones you did not set yourself, and delete `.claude/settings.json` if it then holds only `{}`.
  Then delete `.claude/skills/eidolon`, `.claude/skills/setup` and
  `.claude/eidolon-manifest.yaml`, and remove the marked sections from `CLAUDE.md` and
  `.gitignore` (the lines from `eidolon:begin` to `eidolon:end`, marker lines included); delete
  either file if that leaves it empty, and a `.claude/skills` folder left empty. The `.eidolon`
  folder holds backups and receipts; delete it when you no longer need them.

## What is in this folder

- `.claude-plugin/` is the plugin: `plugin.json` and the `marketplace.json` that lists it. It has no
  hooks key, and the repository has no `hooks/hooks.json`, because Claude Code loads a plugin's
  hooks for everyone who installs it.
- `skills/eidolon` and `skills/setup` are copies of the skills from their own repositories
  (`eidolonofficial/eidolon` and `eidolonofficial/eidolon-setup`). `vendor-lock.json` pins
  the exact commits and file hashes. Regenerate them only with `node scripts/sync-bundles.mjs`.
- `READ ME FIRST.txt` is the printable guide for the novice door. `macos/READ ME FIRST.txt`
  is the macOS copy.
- `HEARTH-SPEC.md` is the design record. `CHANGELOG.md` lists what changed. `docs/RELEASING.md`
  is the maintainer's runbook.

## Check it

The tests are in the Git repository. The zip and the npm package do not carry `tests/`.

In a clone of the repository:

```sh
node --test tests/*.test.mjs
```

The bundled suites run with `node --test "skills/eidolon/hooks/*.test.mjs" "skills/eidolon/scripts/*.test.mjs"`
and `node --test skills/setup/tests/*.test.mjs`. They are part of `skills/`, so they also run from
the unpacked zip. `claude plugin validate .` checks the plugin files. A passing test is not a click-through on a
real machine. The bash door and the operator wrapper run for real in the test suite wherever
bash exists: Git Bash on Windows, and the Linux and macOS runners in CI. A run on a user's own
Mac is still to be recorded.

From the zip, the other check you have is the picker itself: it compares every bundled file with
`vendor-lock.json` before it plans, and `node scripts/install.mjs --home <an existing folder>` shows
the plan without writing anything.

## License and credits

Hearth and the skills are MIT licensed. See `LICENSE`. `CREDITS.md` names the people whose
work Hearth stands on.
