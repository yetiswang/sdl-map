// Do the links of the Stacks page still lead somewhere? Opens the address of every source, tool, maker and product page once,
// prints what it finds, changes nothing. Run by hand before each release: node scripts/qa/links.mjs [part of an address ...]
// Not part of npm test: it needs the network and about ten minutes. Three groups are reported:
//   dead             the address no longer exists, or answers 404 or 410. Exits 1 if there is one
//   refuses scripts  403, 429, 503 or no answer in time. Says nothing about the page: open it in a browser if in doubt
//                   (a DOI in this group exists: doi.org led on to the publisher, who refused)
//   other            any other answer, such as a certificate that is refused here
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const HOSTS_AT_ONCE = 8, PAUSE = 1000, PATIENCE = 30000; // ms between two requests to one host, and ms to wait for an answer
const SLOW = ['ETIMEDOUT', 'ECONNRESET', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_SOCKET', 'TimeoutError'];

/** The group for an answer: its status, or the code of the error when there was none. */
export function group({ status, error }) {
  if (status >= 200 && status < 300) return 'fine';
  if ([404, 410].includes(status) || error === 'ENOTFOUND') return 'dead';
  if ([403, 429, 503].includes(status) || SLOW.includes(error)) return 'refuses scripts';
  return 'other';
}
/** Every address in the data once, with the ids of the sources and tools that have it. */
export function addresses({ sources, tools }) {
  const all = new Map(), add = (url, id) => { if (url) all.set(url, new Set([...(all.get(url) ?? []), id])); };
  for (const [id, s] of Object.entries(sources)) add(s.url, id);
  for (const x of tools) for (const url of [x.official, x.page?.url, x.maker?.url, x.general?.url]) add(url, x.id);
  return [...all].map(([url, ids]) => ({ url, ids: [...ids] }));
}

const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
// Nothing about the person who runs this is sent.
async function ask(url) {
  try {
    const answer = await fetch(url, { headers: { 'User-Agent': 'link-check/1.0', Accept: 'text/html,application/pdf,*/*' }, signal: AbortSignal.timeout(PATIENCE) });
    await answer.body?.cancel();
    return { status: answer.status };
  } catch (e) { return { error: e.cause?.code ?? e.name }; }
}

async function main(only) {
  const data = JSON.parse(readFileSync(new URL('../../src/data/sdl_stacks.json', import.meta.url), 'utf8'));
  const list = addresses(data).filter(({ url }) => !only.length || only.some((part) => url.includes(part)));
  if (!list.length) throw new Error('no address to look at');
  const hosts = Object.values(Object.groupBy(list, ({ url }) => new URL(url).host)).sort((a, b) => b.length - a.length);
  await Promise.all(Array.from({ length: HOSTS_AT_ONCE }, async () => {
    for (let own = hosts.shift(); own; own = hosts.shift()) for (const link of own) {
      link.answer = await ask(link.url);
      await wait(PAUSE);
      // A second look, because a name server or a busy site may fail once.
      if (!link.answer.status || link.answer.status >= 500) { await wait(3 * PAUSE); link.answer = await ask(link.url); }
    }
  }));
  const found = Object.groupBy(list, ({ answer }) => group(answer));
  for (const name of ['dead', 'other', 'refuses scripts']) {
    console.log(`${name}: ${found[name]?.length ?? 0}`);
    for (const { url, ids, answer } of found[name] ?? []) console.log(`    ${answer.status ?? answer.error}  ${ids.join(', ')}  ${url}`);
  }
  console.log(`${list.length} addresses, ${found.fine?.length ?? 0} fine`);
  if (found.dead) process.exitCode = 1;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main(process.argv.slice(2));
