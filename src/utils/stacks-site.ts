// The Stacks page as the SDL map shows it: its data and words, and its own addresses. Not copied to the other site
// that uses the Stacks components (src/scripts/stacks/site.js).
import stacks from '../data/sdl_stacks.json';
import labs from '../data/sdl_data.json';
import text from '../i18n/stacks.json';
import ui from '../i18n/ui.json';
import { makeSite, type Site } from '../scripts/stacks/site.js';
import { entityName } from './i18n';

/** The full address of an entry, for the data file, which is read away from the site. */
export const sdlEntryUrl = (id: string) => `https://sdl-map.discoverylabs.nl/entry/${id}/`;

export function sdlSite(lang: string): Site {
  const words = (text as any)[lang], prefix = lang === 'en' ? '/' : `/${lang}/`;
  return makeSite({
    stacks, words, lang,
    head: { title: words.ui.pageTitle, desc: (ui as any)[lang].stacksIntro },
    entry: (id) => {
      const { name } = labs.find((l) => l.id === id)!, shown = entityName(id, name, lang);
      return { href: `${prefix}entry/${id}/`, name: shown, lang: shown === name ? 'en' : undefined }; // a translated name is in the language of the page
    },
    suggest: 'https://github.com/yetiswang/sdl-map/issues/new?template=add-lab.yml', // as in the footer
    csv: '/stacks/sdl-stacks.csv',
    cite: 'https://github.com/yetiswang/sdl-map#-license',
  });
}
