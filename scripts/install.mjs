// Claude Code only. Preview first; apply exactly the plan that was reviewed.
import {dirname,resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {planInstall,applyPlan} from '../skills/eidolon/scripts/install.mjs';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
// Under each path: the text a plan will write, the settings diff, the files a replacement adds, changes and removes, or a note. A preview may hold none of them.
export function showPlan(plan,previews,log=console.log) {
  for(const item of plan.items) {
    log('  '+item.path);
    const preview=previews.find(p=>p.path===item.path); if(!preview) continue;
    if(preview.files) { for(const [kind,list] of Object.entries(preview.files)) if(list.length) log('      '+kind+' ('+list.length+'): '+list.join(', ')); }
    else if((preview.diff??preview.text)!==undefined) log((preview.diff??preview.text).trimEnd().replace(/^/gm,'      '));
    if(preview.note) log('      '+preview.note);
  }
}
// Every bundled file is checked against vendor-lock.json before a plan exists; a mismatch stops here.
export function prepareHearth(options={}) {
  // --guards and --unwire arrive here as wireHooks and unwire. The bundled installer (Eidolon 0.3) refuses each by name with the
  // steps that take an old wiring out, and refuses a folder that still runs the retired guard pack, before anything is planned.
  return planInstall({...options,lock:join(ROOT,'vendor-lock.json'),sources:[{name:'eidolon',source:join(ROOT,'skills/eidolon')},{name:'setup',source:join(ROOT,'skills/setup')}]});
}
export function applyHearth(plan,options={}) {
  const result=applyPlan(plan,options);
  const count=plan.items.reduce((sum,item)=>sum+(item.files?.size||0),0);
  return {...result,ok:!result.dryRun,copied:result.dryRun?0:count};
}
export function installHearth(options={}) {
  const plan=prepareHearth(options);
  // A plan with nothing to change applies nothing, so its digest is not compared (Eidolon 0.2's installer does the same).
  if(options.expectedPlan && plan.items.length && options.expectedPlan!==plan.digest) throw Error('Installation changed since preview; review a new plan');
  return applyHearth(plan,options);
}
export const planHearth=prepareHearth;
export const applyHearthPlan=applyHearth;
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const args=process.argv.slice(2),options={dryRun:true};
    for(let i=0;i<args.length;i++) {
      const flag=args[i];
      if(flag==='--yes') options.dryRun=false;
      else if(flag==='--replace') options.replace=true;
      else if(flag==='--guards') options.wireHooks=true;
      else if(flag==='--unwire') options.unwire=true;
      else if(['--project','--home','--expect-plan'].includes(flag)) {
        const value=args[++i]; if(!value||value.startsWith('--')) throw Error('Missing option value');
        options[flag==='--expect-plan'?'expectedPlan':flag.slice(2)]=value;
      } else if(flag==='--help') {
        console.log('node scripts/install.mjs [--project PATH | --home PATH] [--yes --expect-plan DIGEST] [--replace]\nDefault: preview only. Installs for Claude Code. A home install copies skills; a project install copies skills and writes a CLAUDE.md block, a .gitignore block and a stub manifest. It wires no hooks and never writes .claude/settings.json.\nA folder that still runs the guard pack of Eidolon 0.1 or 0.2 is refused, with the steps that take that wiring out (skills/eidolon/docs/migrating-from-the-guard-pack.md). --guards and --unwire left with the guard pack in Eidolon 0.3 and are refused by name.\n--yes applies only the previewed plan: pass the planDigest the preview prints as --expect-plan, or the install is refused.'); process.exit(0);
      } else throw Error('Unknown option: '+flag);
    }
    if(options.project&&options.home) throw Error('Choose project or home, not both');
    if(!options.dryRun&&!options.expectedPlan) throw Error('--yes needs --expect-plan so that exactly the previewed plan is applied; preview first and pass its planDigest');
    const result=installHearth(options);
    console.log(JSON.stringify(result,null,2));
    for(const note of result.notes??[]) console.error('NOTE: '+note); // stdout stays JSON; the notes are for the person
  } catch(e) { console.error('HEARTH INSTALL: '+e.message);process.exitCode=1; }
}
