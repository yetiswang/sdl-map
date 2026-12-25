// The licences that have to go out with the 3D room (public/third-party-notices.txt).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const notices = read('public/third-party-notices.txt'), { devDependencies } = JSON.parse(read('package.json'));

test('the notices hold the licence of three.js as it came with the package', () => assert.ok(notices.includes(read('node_modules/three/LICENSE').trim())));
test('the notices name the versions in package.json', () => {
  assert.ok(notices.includes(`three.js ${devDependencies.three},`), devDependencies.three);
  assert.ok(notices.includes(`N8AO ${devDependencies.n8ao},`), devDependencies.n8ao);
});
