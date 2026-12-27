# Global Self-Driving Lab Landscape (sdl-map)

Public site at https://sdl-map.discoverylabs.nl: a curated map, list, timeline and watch feed of self-driving
labs. Astro 6 with Pagefind search; the map itself is `public/map-legacy.html` with its scripts in `public/map-*.js`.
Visual canon: `DESIGN.md`. Read it before any UI change.

## Commands
- Setup: `npm ci` (Node 22.12 or later)
- Dev server: `npm run dev` (http://127.0.0.1:4321)
- Unit tests: `npm test`
- Map QA in Chrome: `node scripts/qa/map-audit.mjs --base http://127.0.0.1:4321 --label <name>` (dev server running;
  output in `scripts/qa/out/<label>/`)
- Small-phone fit (welcome card and controls between the shell bars): `node scripts/qa/small-phones.mjs` (dev server running)
- Stacks page checks: `node scripts/qa/stacks-page.mjs --base http://127.0.0.1:4321` (dev server running; `--shots` saves screenshots;
  `--browser webkit` for Safari's engine)
- Connected labs in the 3D room: `node scripts/qa/stacks-connected.mjs --base http://127.0.0.1:4321` (dev server or preview running;
  `--browser webkit` for Safari's engine)
- Published versions of the preprints on the Stacks page, by hand before each release: `node scripts/qa/preprints.mjs` (asks arXiv and Crossref,
  only reports)
- Dead links among the sources, tools and makers of the Stacks page, by hand before each release: `node scripts/qa/links.mjs` (only reports)
- Pin clicks at full zoom, every entry, desktop and phone: `node scripts/qa/pin-clicks.mjs --base http://127.0.0.1:4321`
  (dev server running; add `--browser webkit` for Safari's engine)
- What a pin draws at rest and highlighted, measured on the picture: `node scripts/qa/pins.mjs --base http://127.0.0.1:4321`
  (dev server running; add `--browser webkit` for Safari's engine)
- Counting of visits (`public/visits.js`, GoatCounter, no cookies; the site code stands in `src/utils/counter.js`, empty means off):
  `npm run build`, then `node scripts/qa/visits.mjs` (add `--browser webkit`); nothing leaves the machine
- Build: `npm run build` (Astro, then Pagefind over `dist/`)
- Analytics pack: `npm run analytics` (Python 3.13; writes `public/analytics/`)
- Brand kit (mark, lockups, favicon set): `python3 scripts/brand/make_logo.py` (macOS: Avenir Next, `hb-shape`,
  `rsvg-convert`; writes `public/favicon.*`, the icon PNGs, `site.webmanifest` and `public/brand/`)

## Deploy is not automatic
Pushing `main` does not change the live site. GitHub Pages serves the `gh-pages` branch.
1. Fetch the published branch. A clone that only tracks `main` has a stale `origin/gh-pages` and the push is rejected:
   `git fetch origin +refs/heads/gh-pages:refs/remotes/origin/gh-pages`
2. `npm run build`
3. Publish `dist/` through a worktree (`gh-pages` is not a dependency, so `npx gh-pages` would download it):
   ```
   git worktree add -B gh-pages /tmp/sdl-ghp origin/gh-pages
   rsync -a --delete --exclude=.git dist/ /tmp/sdl-ghp/
   (cd /tmp/sdl-ghp && git add -A && git commit -m "Deploy <main sha>: <what changed>" && git push origin gh-pages)
   git worktree remove /tmp/sdl-ghp
   ```
   `CNAME` ships from `public/`, so it is in `dist/`.
4. Push `main` as well.
5. Verify on the live URL with a hard refresh or a cache-buster query; Pages caches per URL.

## Adding or changing an entry
Data lives in `src/data/sdl_data.json` (labs), `sdl_watch.json` (watch items) and `sdl_evolution.json`.
Submissions arrive as GitHub issues (label `lab-submission`, forms in `.github/ISSUE_TEMPLATE/`) or PRs.
1. Check the entry against the four rules on the About page (`src/i18n/about.json`, `rules`): public source,
   closed-loop intent, one entry per initiative at its home site, institutions not people. Look for a duplicate or a
   parent entry first. Figures without a public source stay out (`invest: 0`, funder name in `investLabel`).
2. Fields: `id, name, org, blurb, city, country, flag, lat, lon, tier, domain, maturity, charact, ai, scale, invest,
   investLabel, url, sources, start`. Enums as in `add-lab.yml`. No notes field: lineage goes in `org`.
   Chinese entries also need `src/i18n/china-names.json` (both scripts).
3. Optional watch item in `sdl_watch.json`, newest first, `related` set to the entry id.

After any data change, in the same session:
1. `npm run analytics`. Never skip it: stale charts travel into other people's slides.
2. README banner: `python3 scripts/readme-card/make_card.py`, then the screenshot step in that script's docstring
   (writes `public/sdl-landscape-card.png`).
3. Update the README lab lists and counts in all five READMEs (en, zh-Hans, zh-Hant, ja, ko).
4. `npm test`, commit, then build, deploy, verify (above). Close the issue with a short curation note.

## Adding to the Stacks page
Everything on the page stands in `src/data/sdl_stacks.json`; its names and labels in five languages in `src/i18n/stacks.json`.
1. Read the paper or the official page first. Add it under `sources`: `label, url, year, checked, kind`; `read: "abstract"` if only
   the abstract could be read (the page then says so beside the link, and `ABSTRACT_ONLY` in `scripts/qa/stacks-usual-reviewed.mjs` lists it), `entries` with ids from `sdl_data.json` if the lab is on the map.
2. An option stands under `lab`, by sample form and part: `id, text, short, checked, examples, tools`. Each example says in one sentence
   what was done (`text`, `short`, `source`, `form`, `loop`). Its name goes into `options` in all five languages.
3. A tool or piece of equipment stands under `tools`: `id, name, kind, parts, what, uses, checked` and an `official` page or a `maker`.
   Copy the shape of an entry that is there already. `usual` names its kinds (`xrd`, `plate-reader`), whose usual names in English and
   Chinese stand in `src/scripts/stacks/usual-names.js` for the search; each must be true of the tool. Put it into its line in
   `scripts/qa/stacks-usual-reviewed.mjs`, too.
4. Never write what a lab has, or that something is best. Say what a paper reports.
5. `loop: true` (the "Closed loop" mark) only if the results guided the next round of automated experiments and this item was part of
   that loop. The page gives this definition under "How we check", after [Tom et al., 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11363023).
6. Some facts are listed a second time in the tests, so that nothing slips in unread: `scripts/qa/stacks-equipment-reviewed.mjs` (uses,
   makers, product pages, closed loops) and the lists at the top of `scripts/qa/stacks-data.test.mjs`. Add your line there after checking it.
7. `npm test` names what is missing. A new option also needs a shape in the 3D room (`src/scripts/stacks/room/looks.js` and `parts/`).
   An option that only a second site's data has stands in `ELSEWHERE` there: its shape is drawn and tested here, and this site never shows it.
8. The Stacks components, `src/scripts/stacks/` and `src/utils/stacks-csv.js` are copied to a second site. They import only one another and
   take everything of a site from `site` (`src/scripts/stacks/site.js`, read by the build only). A researched text is printed through
   `StackText.astro` or `inLanguage`, never with `lang="en"` by hand, so that the other site can show it in Chinese
   (`src/i18n/stacks-text.zh.json`, or `text_zh`, `short_zh`, `what_zh`, `name_zh` beside the text). The keys of that file are made from the English (`translator` in `site.js`), so a text that
   changes needs its Chinese again: `npm test` names it. Nothing on this site reads the file yet, but the four fields in the data would
   also show on this site's own zh page. After a change that a visitor must not see:
   `node scripts/qa/same-pages.mjs <older dist> dist`. It also reports a page of which only an inlined script changed (the Stacks
   search is one), so look at what differs.
9. When an entry leaves the map, `npm test` reports "unknown entry": take its id out of `entries`. The paper itself can stay.

## Before a release
In this order, one browser at a time with nothing else running, or the timing checks fail for no reason. A failure stops the release.
1. `npm test` (seconds) and `npm run build` (seconds). Serve the build: `npm run preview`.
2. `stacks-page.mjs`, then `stacks-connected.mjs`, each with `--base http://127.0.0.1:4321`, in Chrome (about 27 and
   11 minutes) and again with `--browser webkit` (27 and 12). Every check must pass. In WebKit the checks of text on glass are skipped,
   because that engine leaves out the blur without a window: look at the header and the panel in Safari itself.
3. `pin-clicks.mjs` and `pins.mjs` in both browsers and `small-phones.mjs`, if the map or the shell changed; `new-tag.mjs` (a minute) if the menu changed.
4. `links.mjs` (about 11 minutes): nothing under "dead". Look at "refuses scripts" in a browser only if in doubt.
5. `preprints.mjs` (several minutes): change a preprint that has been published to the published version, after reading it.
6. Look at the page on a real iPhone and in Safari, then deploy as above.

## Conventions
- Five locales: `en`, `zh`, `zh-Hant`, `ja`, `ko`. UI strings in `src/i18n/ui.json`, About in `about.json`,
  Chinese place names in `china-names.json`. Change every locale in the same commit.
- A new feature goes on the About page under "What's new" (`updates` in `AboutBody.astro`, texts in `i18n/whats-new.json`) and may
  carry the "New" tag in the menu, with a last day (`new-tag` in `UnifiedLayout.astro`).
- Chinese name of the site: 全球自主实验室图谱. Use 自主实验室 for "self-driving lab" and 图谱 for "map".
- Colours, type and surfaces come from tokens in `public/tokens.css`. Never hard-code a colour inline.
- Fonts are self-hosted (`public/fonts/`). No third-party CDNs: visitor IPs stay off other servers.
  One exception: the count of a visit goes to GoatCounter, and the About page says so.
- Entries need a public source; claims about a lab follow its own pages or a review, not press hype.
- Check UI changes in both Safari and Chrome, on a phone width (390 px) and a desktop width.
- Generators and one-off scripts that produce site assets are committed under `scripts/`, never left elsewhere.
- Commit messages: plain, saying what changed for a visitor. No Claude trailers.
