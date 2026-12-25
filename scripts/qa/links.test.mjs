// How the link check (links.mjs) sorts answers, and which addresses it opens. Without the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { group, addresses } from './links.mjs';

test('only an address that is gone counts as dead', () => {
  const groups = { fine: [{ status: 200 }], dead: [{ status: 404 }, { status: 410 }, { error: 'ENOTFOUND' }], 'refuses scripts': [{ status: 403 }, { status: 429 }, { status: 503 }, { error: 'TimeoutError' }, { error: 'UND_ERR_CONNECT_TIMEOUT' }], other: [{ status: 500 }, { error: 'CERT_HAS_EXPIRED' }] };
  for (const [name, answers] of Object.entries(groups)) for (const answer of answers) assert.equal(group(answer), name, JSON.stringify(answer));
});
test('every address is opened once, with all who have it', () => {
  const maker = { name: 'M', url: 'https://m.example/' };
  assert.deepEqual(addresses({ sources: { a: { url: 'https://a.example/' } }, tools: [{ id: 't', maker, page: { url: 'https://a.example/' } }, { id: 'u', maker }, { id: 'v', maker: 'custom', official: 'https://v.example/', general: { url: 'https://v.example/' } }] }),
    [{ url: 'https://a.example/', ids: ['a', 't'] }, { url: 'https://m.example/', ids: ['t', 'u'] }, { url: 'https://v.example/', ids: ['v'] }]);
});
