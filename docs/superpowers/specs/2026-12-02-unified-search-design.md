# One search box for riders, teams and bike brands — design

Date: 2026-12-02 · Size: project (shared module, three pages)

## Intent and why

Today the site has a rider search (`riders.html`) and a team search (`teams.html`), and the landing page links to both. A bike brand search was about to be added as well. The owner wants **one search**: a single box, placed directly on the landing page, that finds a rider, a team or a bike brand and opens the right page. Fewer entry points and a simpler landing page, without losing any of the existing result pages.

## Goals

- One search box on the landing page (`index.html`), replacing the two "Open rider search / Open team search" links.
- Typing suggests matches from three groups: **Riders**, **Teams**, **Bike brands**.
- Choosing a suggestion opens:
  - rider → `riders.html?q=<rider name>`
  - team → `teams.html?q=<team name>`
  - bike brand → `teams.html?brand=<Brand>` (the brand view from `2026-12-02-brand-search-design.md`)
- The rider and team pages use the same combined box at their top, so from either page you can jump to any rider, team or brand.
- fi / en / fr, like the rest of the site.

## Non-goals

- AI / full-sentence search (parked as a later idea).
- Brands other than bikes (groupsets, wheels, tyres…).
- Merging the rider and team result pages into one page (option 2, rejected).
- 2027 data: search covers the 2026 season, as both searches do today.
- Tracking typed searches in GoatCounter (possible later, separate change).

## Anti-goals

- Breaking existing links: `riders.html?q=…` and `teams.html?q=…` that name a rider or team exactly must still open it directly.
- Making the landing page slower for visitors who never search.

## Approaches

1. **One box that routes to the existing result pages (picked by owner).** Shared search box used on three pages; result pages stay as they are. Least change, all links keep working.
2. **Merge into one search page with three result views.** Same experience for visitors, but merges ~800 lines of page code and two stylesheets for no visible gain. Rejected.
3. **Landing page links to one search page** instead of holding the box. Rejected by owner: box goes directly on the landing page.

## Design

### Shared search box module

- New `src/search-box.ts`, compiled by the existing `tsc` build to `dist/search-box.js` (same pattern as `src/race-page.ts` → `dist/race-page.js`, which race pages load with `<script src="../dist/race-page.js">`). CI already runs `npm run build`.
- It owns the matching helpers that both pages copy today: `normalize`, `TEAM_ALIASES` / `teamKey`, and the rider-merging rule `sameRider` (riders.html version: same nationality, a shared team, every word of the shorter name in the longer one). `riders.html` and `teams.html` switch to the module's copies instead of keeping their own.
- It loads the four `data/2026/<race>2026-riders.json` files and `data/2026/team-equipment.json` (equipment optional, as now: if it fails, brands are simply absent).
- Builds three lists: riders (merged across races with `sameRider`), teams (merged with `teamKey`), bike brands (from the `bike` field, grouped accent- and case-insensitively; label "Canyon · 5 teams", counting equipment entries, i.e. men's and women's squads separately).
- Matching starts at two typed characters, accent- and case-insensitive, substring match (as both pages do today).
- Suggestions are grouped under headings Riders / Teams / Bike brands; empty groups are not shown. (Example: "canyon" shows team Canyon//SRAM and brand Canyon · 5 teams.)
- Choosing a suggestion navigates to the page URL above (a normal page load).
- Enter: if exactly one suggestion, or an exact name match, go to it; otherwise keep the suggestions open. If an exact name matches more than one group (a team and a brand both called "Canyon"), keep the suggestions open.
- Strings for the box (label, placeholder, group headings, statuses "type at least two characters", "no match", "loading", "load error") in fi / en / fr live in the module; the page passes in the current language and tells the box when it changes.

### Landing page

- The search section keeps its kicker and description, updated to cover riders, teams and bike brands, and holds the box instead of the two links.
- **My call:** search data loads on the first focus of / typing in the box, not on page load, so the landing page stays as fast as today for visitors who don't search. Show the "loading" status while it loads.
- Says the search covers the 2026 season (the landing page defaults to the 2027 races; search data is 2026 only).

### Rider page and team page

- Their own search form is replaced by the shared box. Their result views are unchanged.
- `?q=` on load (my call): an exact name opens the result directly, as now (`riders.html?q=Pogačar`). A non-exact `?q=` fills the box and shows the combined, grouped suggestions, so `teams.html?q=canyon` now also offers the brand. The page therefore needs from the module: set the box's value, open its suggestions, and a callback when the user types so the page can hide the result it is showing.
- Team page gains the brand view and `?brand=` handling exactly as in `2026-12-02-brand-search-design.md` (its suggestion part and its "no landing page change" rule are replaced by this design) (list of teams on the brand, men's/women's marked, bike models, each linking to `teams.html?q=<team>`; unknown brand behaves like an unknown team).

## Left to the builder

- The module's exact API (e.g. `mountSearchBox(form, { lang })` plus a `setLang`), markup and CSS — reuse the existing suggestion styles from `riders.css` / `teams.css` and the landing page's tokens.
- How many suggestions per group (keep the whole list short; today's pages show 8).
- Keyboard handling in the list beyond what the pages do today (buttons reachable with Tab).
- Tests: JSDOM page tests must load `dist/search-box.js` (build first, or inject it). Extend `test/landing.test.ts`, `test/riders.test.ts`, `test/teams.test.ts`.
