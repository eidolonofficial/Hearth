#!/usr/bin/env node
// Operator door: terminal picker for Claude Code. Shows the plan, asks, then applies that plan.
//   eidolon-hearth              user skills, with questions
//   eidolon-hearth <project>    the skills in that project (. for the current folder). A project install wires no hooks.
//   --yes        no typed answers: an existing copy is replaced (a backup is kept) and the update question is skipped
//   --home PATH  use PATH in place of the user folder (tests)
//   --guards     with a project: also add the example guard pack (needs Eidolon 0.2 or later in this copy)
//   --unwire     with a project: take the guard pack out of an existing install (needs Eidolon 0.2 or later in this copy)
//   --version    print the version and stop
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { join, dirname, resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { prepareHearth, applyHearth, assertGuardFlags, showPlan } from './install.mjs';
import { checkForUpdate } from '../skills/eidolon/scripts/check-updates.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
const args = process.argv.slice(2);
const yes = args.includes('--yes');
const guards = args.includes('--guards');
const unwire = args.includes('--unwire');
const homeAt = args.indexOf('--home');
const home = homeAt >= 0 ? args[homeAt + 1] : undefined;
const isHomeValue = i => homeAt >= 0 && i === homeAt + 1;
const positional = args.filter((a, i) => !a.startsWith('-') && !isHomeValue(i));
// An option this picker does not know would otherwise be dropped without a word, and the install would run without it.
const stray = args.find((a, i) => a.startsWith('-') && !isHomeValue(i) && !['--yes', '--home', '--guards', '--unwire', '--version'].includes(a));
if (stray) { console.error('Unknown option: ' + stray + '. The options are --yes, --home PATH, --guards, --unwire and --version. Nothing was installed.'); process.exit(1); }
if (args.includes('--version')) { console.log(VERSION); process.exit(0); }
// Refused here, before the update check, the questions and any plan: an older bundled Eidolon would ignore --unwire and install.
try { assertGuardFlags({ wireHooks: guards, unwire }); } catch (e) { console.error(e.message); process.exit(1); }
const wiring = { ...(guards && { wireHooks: true }), ...(unwire && { unwire: true }) };
const printNotes = result => { for (const note of result.notes ?? []) console.log('NOTE: ' + note); };

// One request to GitHub for the latest Hearth release (cached for a day), silent when it fails;
// EIDOLON_UPDATE_CHECK=0 turns it off. On yes the newer version runs in place of this one, with the
// same arguments. HEARTH_UPDATE_COMMAND (a JSON array) replaces the npm command in tests.
async function updated(rl, result) {
  if (!result.newer) return false;
  console.log('Hearth v' + result.latest + ' is available. This copy is v' + VERSION + '.');
  console.log('Release: ' + result.url);
  if (yes) return false;
  if ((await rl.question('Update now? Type yes to run the newer version, or press Enter to continue with this copy: ')).trim() !== 'yes') return false;
  const npm = process.env.npm_execpath ? [process.execPath, process.env.npm_execpath] : [process.platform === 'win32' ? 'npm.cmd' : 'npm'];
  const command = process.env.HEARTH_UPDATE_COMMAND ? JSON.parse(process.env.HEARTH_UPDATE_COMMAND) : [...npm, 'exec', '--yes', '--', 'eidolon-hearth@' + result.latest];
  const viaCmd = command[0].endsWith('.cmd');
  const quote = a => (viaCmd && /\s/.test(a) ? '"' + a + '"' : a);
  const r = spawnSync(quote(command[0]), [...command.slice(1), ...args].map(quote), { stdio: 'inherit', shell: viaCmd });
  if (r.error || r.status !== 0) throw Error('The newer version did not ' + (r.error ? 'start' : 'finish') + ' (' + (r.error ? r.error.message : 'exit code ' + r.status) + '). Download it from ' + result.url + '. Nothing was installed by this copy.');
  return true;
}

// The check runs before readline attaches to stdin: answers piped in ahead of the first question stay
// buffered in the stream, while readline would drop lines that arrive while no question is pending.
const update = await checkForUpdate({ current: VERSION });
const rl = createInterface({ input: stdin, output: stdout });
try {
  if (await updated(rl, update)) process.exit(0);
  console.log('Hearth operator setup. This installs Setup and Eidolon for Claude Code.');
  const given = positional[0];
  const project = given !== undefined ? (given === '.' ? process.cwd() : given)
    : yes ? undefined : ((await rl.question('Project folder (leave blank for user skills only): ')).trim() || undefined);
  if (given !== undefined) console.log('Project folder: ' + project);
  // --unwire never replaces a skill, and the bundled installer refuses it together with replace.
  let replace = yes && !unwire, plan, preview;
  try { plan = prepareHearth({ project, home, replace, ...wiring }); preview = applyHearth(plan, { dryRun: true, replace }); }
  catch (e) {
    if (!e.message.includes('Skill already exists') || yes) throw e;
    console.log('A skill is already installed there. Replacing it moves your current copy to .eidolon/backups in the target folder, with a receipt. Nothing is deleted.');
    replace = (await rl.question('Type replace to review the replacement plan, or press Enter to stop: ')).trim() === 'replace';
    if (!replace) throw Error('Stopped; nothing installed');
    plan = prepareHearth({ project, home, replace, ...wiring }); preview = applyHearth(plan, { dryRun: true, replace });
  }
  if (!plan.items.length) { printNotes(preview); console.log('Nothing to change in ' + (project ?? 'the user folder') + '; nothing was written.'); }
  else {
    console.log('Proposed locations:');
    showPlan(plan, preview.previews);
    printNotes(preview);
    if (!yes && (await rl.question('Type yes to apply exactly this plan: ')).trim() !== 'yes') throw Error('Stopped; nothing installed');
    const result = applyHearth(plan, { replace, dryRun: false });
    console.log('Verified skill files: ' + result.copied);
    console.log('Backup receipt: ' + (result.backups ? join(result.backups, 'receipt.json') : 'none, nothing was replaced'));
    printNotes(result);
    console.log(!project
      ? 'Next: open Claude Code and type /eidolon or /setup. Choose a project folder next time to put the skills in one project; --guards then adds the example guard pack.'
      : unwire
        ? 'Next: restart Claude Code in that project. The example guard pack is out; the skills and the two blocks stay.'
        : 'Next: restart Claude Code in that project, then type /eidolon or /setup. ' + (guards
          ? 'The example guard pack is wired and runs from the next session.'
          : 'A project install wires no hooks; run this again with --guards to add the example guard pack.'));
  }
} catch (e) { console.error(e.message); process.exitCode = 1; }
finally { rl.close(); }
