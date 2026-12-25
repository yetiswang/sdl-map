// The content of the Stacks page as a file, made at build time from the same data (src/utils/stacks-csv.js).
import stacks from '../../data/sdl_stacks.json';
import labs from '../../data/sdl_data.json';
import words from '../../i18n/stacks.json';
import { rows, toCSV } from '../../utils/stacks-csv.js';

export const GET = () => new Response(toCSV(rows(stacks, words.en, labs)), {
  headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="sdl-stacks.csv"' },
});
