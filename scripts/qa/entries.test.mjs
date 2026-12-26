// An entry says the same in every place that repeats it: the data, the README, and the Chinese names of the map and of the lists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const entries = JSON.parse(read('src/data/sdl_data.json')), names = JSON.parse(read('src/i18n/china-names.json'));

test('Shanghai AI Laboratory: a research institute, with its platform under the present name, in every language', () => {
  const entry = entries.find((e) => e.id === 'shailab'), line = read('README.md').split('\n').find((l) => l.startsWith(`- [${entry.name}]`));
  assert.equal(entry.org, 'AI research institute');
  assert.match(entry.blurb, /Intern InkStone \(formerly Intern-Discovery\)/);
  assert.match(entry.blurb, /^Develops the Intern-S AI models /); // the family: the laboratory leads with a new number each time
  assert.ok(line.includes(entry.blurb.replace(/\.$/, '')) && line.endsWith(`(Shanghai, China · ${entry.org}).`), line);
  for (const text of [entry.org, entry.blurb, line]) assert.doesNotMatch(text, /National|AGI/);
  const map = read('public/map-i18n.js').match(/shailab: [\s\S]*?\} \},/)[0];
  for (const [script, org] of [['zh-Hans', '人工智能科研机构'], ['zh-Hant', '人工智能科研機構']]) {
    assert.equal(names.shailab[script].org, org);
    assert.ok(map.includes(`org: '${org}'`), `${script} on the map`);
  }
  assert.doesNotMatch(map + JSON.stringify(names.shailab), /国家|國家/);
  assert.equal(entry.tier, 'national'); assert.equal(entry.scale, 'national'); // the group "National / consortium" and the reach
});
