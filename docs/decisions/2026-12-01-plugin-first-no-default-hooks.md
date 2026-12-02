# The plugin first, and no hooks by default

Date: 2026-12-01
Decided by: the owner
Supersedes: `2026-10-13-two-doors.md`, in the parts named below. That record stays as it is,
as history. Everything it says about the novice door, the removed graphical installers and
Claude Code as the only host still holds.
Related: the Eidolon 0.2 release, whose installer writes no hooks for a project unless asked.

This record describes the release that bundles Eidolon 0.2. Until that release, the bundle
is Eidolon 0.1.3, whose project install still wires hooks, and `--guards` and `--unwire`
are refused (see Consequences).

## Decision

Hearth has three routes, tried in this order, and Claude Code only.

1. The plugin. `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json` make this
   repository a Claude Code marketplace named `hearth` with one plugin, `eidolon`. A person
   types `/plugin marketplace add eidolonofficial/Hearth` and then `/plugin install eidolon@hearth`
   inside Claude Code, or runs `claude plugin install eidolon --marketplace eidolonofficial/Hearth`
   in a terminal (Claude Code 2.1.292 or later).
   The skills appear as `eidolon:eidolon` and `eidolon:setup`, and Eidolon's agents and workflow
  come with them when the bundled Eidolon has them (0.2 does).
2. The zip, with two starters. The novice door is unchanged. The operator door is the Node
   picker, `scripts/welcome.mjs`.
3. npm (`eidolon-hearth`) and git, which run the same picker.

A project install writes the skill, a block in `CLAUDE.md`, a block in `.gitignore` and a stub
manifest, and no hooks, no permission rules and no change to `.claude/settings.json`. The
picker and `scripts/install.mjs` take `--guards`, which adds the example guard pack, and
`--unwire`, which takes it out. They pass them to the bundled installer as `wireHooks` and
`unwire`, and only when the bundled Eidolon is 0.2.0 or later.

The plugin carries no hooks. `plugin.json` has no `hooks` key and the repository has no
`hooks/hooks.json`.

## What this supersedes in the two-doors record

- "Hearth ships two doors": now three routes. The two doors are the two starters in the zip.
- "It wires project hooks through the bundled installer": no longer. Hooks are wired only on
  request, with `--guards`.
- "Hooks need Node. Only people who want hooks should be asked to install it, so that
  requirement lives on the operator door alone": the requirement still lives on the operator
  door alone, but the reason is now that the picker and the installer it runs are Node
  programs. The guard pack's hooks also run on Node.
- "Keep both. Do not add a third." in `CLAUDE.md`: replaced by the routes above and a dated note.
  A fourth route needs a decision record.

## Why

- A person who is already in Claude Code should not have to leave it, unpack a zip or install
  a runtime to get two skills. The plugin menu is the shortest path.
- Hooks change what happens on every tool call. They should be something a person asks for by
  name, with a preview, and can take out again. That is `--guards` and `--unwire`.
- A plugin's hooks load for everyone who installs it, with no question asked. A `hooks` key or a
  `hooks/hooks.json` would wire hooks through the plugin without the opt-in. A test fails on both.
- Nothing about the novice door had to change, so it did not.

## What keeps this honest

- `tests/plugin.test.mjs` fails if `plugin.json` has a `hooks` key, if `hooks/hooks.json` exists,
  if the plugin version differs from `package.json`, if the `agents` list differs from the files under
  `skills/eidolon/agents/`, or if the `workflows` key does not match `skills/eidolon/workflows/`.
- `tests/guard-flags.test.mjs` fails if an old bundle is handed `--guards` or `--unwire`: an older
  `planInstall` ignores keys it does not know, so `unwire: true` would install instead of unwire.
  It also refuses an unknown option in the picker by name, instead of dropping it.
- The release runbook runs `claude plugin validate .` before it tags.

## Consequences

- The plugin route skips Hearth's preview, lock check and backups, because Claude Code does the
  copying. The README says so. A plugin next to a copy from the zip gives two copies of each skill,
  so the README says to use one route.
- With the bundle at Eidolon 0.1.3, `--guards` and `--unwire` are refused with a message that names the
  bundled version, and a project install still wires hooks. The sentences and the two tests that
  say otherwise are listed in `docs/RELEASING.md`, under "When the bundled Eidolon changes its
  defaults", to flip together when 0.2 is bundled.
- The plugin manifest lists the files under `skills/eidolon/agents/` by path and names
  `skills/eidolon/workflows/`, because Claude Code does not look for them there by convention.
  The manifest is updated at each re-sync.
- The macOS operator starter runs from the Hearth folder, so a project must be given as a full path.
- `skills/` and `vendor-lock.json` are still regenerated from pinned commits and never edited here.

## Addendum: no hooks with the 0.1.3 bundle either

Added later on 2026-12-01. `prepareHearth` in `scripts/install.mjs` now passes `wireHooks: false`
to the bundled installer unless `--guards` is given, instead of leaving the choice to that
installer's default. The bundled Eidolon 0.1.3 wired hooks on every project install by default, so
until this change a project install through Hearth still wired them. It now wires none with the
0.1.3 bundle as well, and the sentences above that say a project install still wires hooks describe
the state before this change. `tests/merge-acceptance.test.mjs` checks that a project install writes
no `.claude/settings.json`. The stub `.claude/eidolon-manifest.yaml` still arrives only with 0.2.
