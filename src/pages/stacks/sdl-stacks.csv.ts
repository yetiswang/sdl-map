// The content of the Stacks page as a file, made at build time from the same data (src/utils/stacks-csv.js).
import labs from '../../data/sdl_data.json';
import { sdlSite, sdlEntryUrl } from '../../utils/stacks-site';
import { rows, toCSV } from '../../utils/stacks-csv.js';

const { stacks, words } = sdlSite('en');

export const GET = () => new Response(toCSV(rows(stacks, words, labs, sdlEntryUrl)), {
  headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="sdl-stacks.csv"' },
});
