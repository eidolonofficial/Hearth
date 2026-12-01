# Setup

A session-start skill for Claude Code. It opens real work with a brain dump, asks the few questions still missing, keeps a memory of what worked and what broke, and double-checks its own claims before calling anything done.

Setup is the quiet beginning of the Eidolon family. Hearth installs the system, Setup prepares the worktable, Eidolon does the deeper repository-aware work.

## Install

The easiest way is the Eidolon plugin from Hearth, which carries Setup with it. Type these two lines in Claude Code, one at a time:

```
/plugin marketplace add eidolonofficial/Hearth
/plugin install eidolon@hearth
```

Or, in a terminal, one line does both (Claude Code 2.1.292 or later): `claude plugin install eidolon --marketplace eidolonofficial/Hearth`.

Then run `/eidolon:setup` (or `/setup`, when no other skill uses that name).

To install Setup on its own instead:

```sh
git clone https://github.com/eidolonofficial/eidolon-setup.git ~/.claude/skills/setup
```

Or copy the folder to `~/.claude/skills/setup`, or to `.claude/skills/setup` inside one project. On Windows PowerShell, use `$HOME` in place of `~`. Then run `/setup` in Claude Code. Keep one copy: a copy in your user folder wins over a project copy with the same name.

## What it asks

```yaml
brain_dump: "Tell me about it the way you would tell a coworker. Rant, infodump, jump around. I will sort it."
chips: [Start talking, Ask me questions instead, Skip]
reflect_back: under 10 lines, then [That's it, Fix something, Add more]
then: four chip questions (parts, "go ahead", how far, kind of work) and familiarity
rule: a field the dump filled is never asked again
```

The wording and schema live in [`references/interview.md`](references/interview.md), a vendored copy of Eidolon's question bank so Setup installs alone.

## Where answers land

```yaml
session_answers: .claude/session.yaml
what_broke: docs/fixes
what_worked: docs/insights
workflow: references/session-workflow.md
```

## Skill selection

Setup picks the smallest sufficient set of installed skills: explicit user choice first, then narrow triggers, repository evidence, risk, description fit, exclusions and prerequisites. With no clear fit it records a gap and works directly. Selecting a skill is not delegation.

## Limits

Setup is an instruction skill. It installs no memory server, hook or security service. Eidolon generates the safety rules a person asks for, and its example guard pack is something you opt into.

## Verify

```sh
node --test tests/*.test.mjs
```

The tests check packaging and instruction contracts, not live model behavior.

## License

MIT. Created by Jonah Butterbaugh, alongside Claude. The original memory, verification and pairing skills remain credited in the preserved workflow.
