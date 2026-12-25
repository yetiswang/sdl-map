// Renders the Stacks components for a test, without a build. `load` gives a module as the site itself imports it.
import { after } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { getViteConfig } from 'astro/config';

// A cache of its own, so that a dev server that runs beside it keeps its files.
const cacheDir = mkdtempSync(join(tmpdir(), 'stacks-render-'));
const config = await getViteConfig({ cacheDir, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, ws: false }, logLevel: 'error' })({ mode: 'development', command: 'serve' });
const server = await createServer(config);
after(async () => { await server.close(); rmSync(cacheDir, { recursive: true, force: true }); });

export const load = (path) => server.ssrLoadModule(path);
const { experimental_AstroContainer: Container } = await load('astro/container');
export const container = await Container.create();
