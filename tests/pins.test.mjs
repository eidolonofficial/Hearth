// The Eidolon and Setup commit pins are written by hand in three files and generated into a fourth. A pin that
// moved in one place and not in another fails here, on the maintainer's machine, instead of in CI after a push.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => readFileSync(join(root, rel), 'utf8');
const REPOS = { eidolon: 'eidolonofficial/eidolon', setup: 'eidolonofficial/eidolon-setup' };
const line = /eidolon: '([0-9a-f]{40})', setup: '([0-9a-f]{40})'/.exec(read('scripts/sync-bundles.mjs'));
const pins = line && { eidolon: line[1], setup: line[2] };

test('scripts/sync-bundles.mjs pins both sources by a full commit id', () => {
  assert.ok(pins, 'scripts/sync-bundles.mjs has no pins line with two 40-digit commit ids');
});
test('vendor-lock.json records the commits that scripts/sync-bundles.mjs pins', () => {
  assert.deepEqual(JSON.parse(read('vendor-lock.json')).sources, pins, 'run node scripts/sync-bundles.mjs after moving a pin; never edit the lock by hand');
});
test('both workflows check out the sources at the pinned commits', () => {
  for (const file of ['.github/workflows/compatibility.yml', '.github/workflows/integration-verification.yml']) {
    for (const [name, repo] of Object.entries(REPOS)) {
      // The line end after the repository name keeps eidolon from matching eidolon-setup.
      const text = read(file), checkouts = text.match(new RegExp('repository: ' + repo + '\\s*$', 'gm'))?.length ?? 0;
      const refs = [...text.matchAll(new RegExp('repository: ' + repo + '\\s*\\n\\s*ref: (\\S+)', 'g'))].map(m => m[1]);
      assert.ok(checkouts > 0, file + ' has no checkout of ' + repo);
      // A checkout whose ref is missing or sits on a later line would escape the comparison below.
      assert.equal(refs.length, checkouts, file + ' has a checkout of ' + repo + ' without a ref on the next line, so its pin cannot be compared');
      for (const ref of refs) assert.equal(ref, pins[name], file + ' checks out ' + repo + ' at a commit that scripts/sync-bundles.mjs does not pin');
    }
  }
});
