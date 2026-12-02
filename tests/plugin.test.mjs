// Hearth is also a Claude Code plugin. The host loads a plugin's hooks for everyone who installs it, with no opt-in,
// so the manifest and the repository must carry none. Agents and workflows sit under skills/eidolon/, where the host
// does not look by convention, so the manifest lists them and this test keeps the list equal to the folder.
// Pure Node: `claude plugin validate .` is the maintainer's second check (docs/RELEASING.md), not part of this test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const json = rel => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const plugin = json('.claude-plugin/plugin.json'), marketplace = json('.claude-plugin/marketplace.json');
const agentsDir = join(root, 'skills/eidolon/agents'), workflowsDir = join(root, 'skills/eidolon/workflows');

test('plugin.json and marketplace.json parse and carry the required fields', () => {
  assert.equal(plugin.name, 'eidolon');
  assert.equal(plugin.author.name, 'eidolonofficial');
  assert.equal(plugin.homepage, 'https://eidolonofficial.github.io/');
  assert.equal(plugin.repository, 'https://github.com/eidolonofficial/Hearth');
  assert.equal(plugin.license, 'MIT');
  assert.match(plugin.version, /^\d+\.\d+\.\d+$/);
  assert.ok(plugin.description.length > 0);
  assert.equal(marketplace.name, 'hearth');
  assert.equal(marketplace.owner.name, 'eidolonofficial');
  assert.ok(marketplace.description);
  assert.equal(marketplace.plugins.length, 1);
  const [entry] = marketplace.plugins;
  assert.equal(entry.name, plugin.name);
  assert.equal(entry.source, './');
  assert.ok(entry.description);
});
test('the plugin version is the package version', () => {
  assert.equal(plugin.version, json('package.json').version, 'set .claude-plugin/plugin.json to the version of package.json (docs/RELEASING.md)');
});
test('the plugin carries no hooks: no manifest key, and no hooks/hooks.json at the root', () => {
  assert.equal('hooks' in plugin, false, 'plugin.json has a hooks key');
  for (const entry of marketplace.plugins) assert.equal('hooks' in entry, false, 'the marketplace entry has a hooks key');
  assert.equal(existsSync(join(root, 'hooks/hooks.json')), false, 'hooks/hooks.json would be loaded for everyone who installs the plugin');
});
test('the agents list is exactly the .md files under skills/eidolon/agents/, and every path in it exists', () => {
  const files = existsSync(agentsDir) ? readdirSync(agentsDir, { recursive: true }).map(f => f.split('\\').join('/')).filter(f => f.endsWith('.md')).sort() : [];
  const listed = plugin.agents ?? [];
  assert.deepEqual([...listed].sort(), files.map(f => './skills/eidolon/agents/' + f), 'update "agents" in .claude-plugin/plugin.json (docs/RELEASING.md)');
  assert.equal('agents' in plugin, files.length > 0, 'the key is left out while the folder is empty or absent');
  for (const path of listed) assert.ok(path.startsWith('./') && path.endsWith('.md') && existsSync(join(root, path)), path);
});
test('the workflows key is present exactly when skills/eidolon/workflows/ exists', () => {
  assert.equal('workflows' in plugin, existsSync(workflowsDir), 'update "workflows" in .claude-plugin/plugin.json (docs/RELEASING.md)');
  if (existsSync(workflowsDir)) assert.equal(plugin.workflows, './skills/eidolon/workflows/');
});
