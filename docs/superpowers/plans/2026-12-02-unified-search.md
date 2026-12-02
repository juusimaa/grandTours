# One Search Box Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One search box, on the landing page and at the top of the rider and team pages, suggesting riders, teams and bike brands, each opening its result page.

**Architecture:** A new classic (non-module) script `src/search-box.ts`, compiled by the existing `tsc` build to `dist/search-box.js` and loaded with `<script src="dist/search-box.js">` before each page's inline script, like `dist/race-page.js` on race pages. It owns the shared name-matching helpers, loads and indexes the 2026 data once, and drives the box. Suggestions are plain links, so choosing one is a normal page load. Rider and team pages keep their result views and read their data from the module's index instead of loading it themselves.

**Tech Stack:** TypeScript (`tsc`, strict, no bundler), plain JS inline page scripts, CSS tokens in `style/`, vitest + jsdom.

**Spec:** `docs/superpowers/specs/2026-12-02-unified-search-design.md` (brand view details: `docs/superpowers/specs/2026-12-02-brand-search-design.md`)

## Global Constraints

- Search covers the 2026 season only: `data/2026/{giro,tdf,femmes,vuelta}2026-riders.json` and `data/2026/team-equipment.json`.
- Bike brands only (`bike` field). Equipment file stays optional: if it fails, brands are absent and everything else works.
- Exact-name links keep opening directly: `riders.html?q=<exact rider>`, `teams.html?q=<exact team>`.
- Landing page loads search data on first focus of / typing in the box, never on page load.
- fi / en / fr for every new string. Language key stays `tdf2026-lang`.
- `src/search-box.ts` shares one global scope with `src/race-page.ts` and `src/tour-page.ts` at type-check time, and with each page's inline script at run time. Top-level names must not clash with either: no `lang`, `STRINGS`, `RACES`, `t`, `el`, `detectLang`, `loadRoutes`.
- Tests that load a page inline `dist/search-box.js` into the HTML, so `npm run build` must run before `npm test` (CI already does: `.github/workflows/ci.yml`).

## Review Focus

1. "canyon" matches the team CANYON//SRAM and the brand Canyon: both groups show, and Enter keeps the list open (Task 1).
2. Accent-free typing: "cervelo" finds Cervélo (Task 1).
3. Equipment file missing: box still suggests riders and teams, no brand group, no error status (Task 1).
4. A non-exact `?q=` on the rider or team page fills the box and shows grouped suggestions instead of a blank page (Tasks 3 and 4).
5. Landing page fetches nothing until the box is focused (Task 2).

---

### Task 1: Shared search module

**Files:**

- Create: `src/search-box.ts`
- Create: `test/page.ts` (test helper)
- Create: `test/search-box.test.ts`

**Interfaces:**

- Produces (globals, defined at top level of `dist/search-box.js`):
  - `type SearchLang = 'fi' | 'en' | 'fr'`
  - `type SearchRace = { id: string; name: string; href: string }`
  - `const SEARCH_RACES: SearchRace[]` — the four 2026 races, copied from `riders.html` `RACES` (same order: giro, tdf, femmes, vuelta).
  - `function normalize(value: unknown): string` — `riders.html` version.
  - `const TEAM_ALIASES` and `function teamKey(name: string): string` — `riders.html` versions.
  - `function sameRider(a: { key: string; nat: string; teams: string[] }, b: same): boolean` — `riders.html` version.
  - `type SearchRider = { key: string; keys: string[]; name: string; nat: string; teams: string[]; entries: { race: SearchRace; team: string; rider: any }[] }` — built exactly as the `riders.html` load `.then` builds `riders` today (moved, not rewritten).
  - `type SearchTeam = { key: string; name: string; search: string; entries: { race: SearchRace; team: any; teamCount: number }[] }` — built exactly as the `teams.html` load `.then` builds `teams` today (moved).
  - `type SearchBrand = { key: string; name: string; items: any[] }` — equipment entries grouped by `normalize(bike)`, sorted by name.
  - `type SearchIndex = { riders: SearchRider[]; teams: SearchTeam[]; brands: SearchBrand[]; equipment: any[] }`
  - `function loadSearchIndex(): Promise<SearchIndex>` — memoised; the second call returns the same promise. Rejects if any riders file fails; equipment failure gives `equipment: [], brands: []`.
  - `function mountSearchBox(root: HTMLElement, options: { lang: SearchLang; lazy?: boolean; onInput?: () => void }): { setLang(lang: SearchLang): void; show(query: string): void }`
    - Finds inside `root`: `form`, `label`, `input[type=search]`, `button[type=submit]`, `ul.suggestions`, `.search-status`. Sets label, placeholder, button and status text from its own strings.
    - Not lazy: starts loading at once; input and button stay disabled until loaded. Lazy: input enabled from the start; loading starts on first `focus` or `input`; status shows `loading` until then.
    - On `input`: calls `options.onInput?.()`, then renders suggestions.
    - `show(query)`: put `query` in the input and render suggestions (after the index has loaded).
- Suggestion markup: inside `ul.suggestions`, per non-empty group one `li.suggestion-group` holding the group heading text, then one `li` per match holding `a.suggestion[data-kind="rider|team|brand"]` with:
  - rider → `href="riders.html?q=" + encodeURIComponent(rider.name)`, text `rider.name`
  - team → `href="teams.html?q=" + encodeURIComponent(team.name)`, text `team.name`
  - brand → `href="teams.html?brand=" + encodeURIComponent(brand.name)`, text `brandCount(name, items.length)`
- Group order: Riders, Teams, Bike brands. At most 5 per group. Matching: `needle = normalize(query)`, at least 2 characters; riders by `keys.some(k => k.includes(needle))`, teams as `teams.html` `matches` does today, brands by `key.includes(needle)`.
- Submit (Enter): an exact match is a rider whose `keys` include the needle, a team whose `key === teamKey(query)`, or a brand whose `key === needle`. If exactly one exact match exists, or exactly one suggestion in total, call `.click()` on that suggestion's link; otherwise render suggestions.
- Strings (`SEARCH_STRINGS[lang]`):

| key                     | en                                             | fi                                                     | fr                                                 |
| ----------------------- | ---------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------- |
| label                   | Rider, team or bike brand                      | Ajaja, joukkue tai pyörämerkki                         | Coureur, équipe ou marque de vélo                  |
| placeholder             | Type a name                                    | Kirjoita nimi                                          | Saisissez un nom                                   |
| button                  | Search                                         | Hae                                                    | Rechercher                                         |
| ready                   | Type at least two characters.                  | Kirjoita vähintään kaksi merkkiä.                      | Saisissez au moins deux caractères.                |
| loading                 | Loading search…                                | Ladataan hakua…                                        | Chargement de la recherche…                        |
| noMatch                 | Nothing found. Try another name.               | Ei osumia. Kokeile toista nimeä.                       | Aucun résultat. Essayez un autre nom.              |
| choose                  | Choose from the matches below.                 | Valitse alla olevista osumista.                        | Choisissez parmi les résultats ci-dessous.         |
| loadError               | Could not load search data.                    | Hakutietojen lataaminen epäonnistui.                   | Impossible de charger les données de recherche.    |
| riders / teams / brands | Riders / Teams / Bike brands                   | Ajajat / Joukkueet / Pyörämerkit                       | Coureurs / Équipes / Marques de vélo               |
| brandCount(name, n)     | `${name} · ${n} ${n === 1 ? 'team' : 'teams'}` | `${name} · ${n} ${n === 1 ? 'joukkue' : 'joukkuetta'}` | `${name} · ${n} ${n === 1 ? 'équipe' : 'équipes'}` |

- `test/page.ts` produces `openHtml(html: string, path: string, options?: { missing?: string[] }): JSDOM` and `openPage(file: string, search?: string, options?): JSDOM` (reads `file`, calls `openHtml(html, file + search)`). `openHtml` replaces `<script src="dist/search-box.js"></script>` with an inline `<script>` holding `dist/search-box.js` (throws `"dist/search-box.js is missing — run npm run build"` if absent), runs scripts, sets URL `https://example.test/<path>`, stubs `fetch` from disk (404 for missing files and any path in `missing`), and records every fetched path on `window.__fetched: string[]`. Also exports `waitFor(check)` (200 × 10 ms) and `typeInto(page, text)`.

- [ ] **Step 1: Write the failing tests** in `test/search-box.test.ts`. Each test calls `openHtml` with a bare page: `<script src="dist/search-box.js"></script><div id="box"><form><label></label><input type="search"><button type="submit"></button></form><ul class="suggestions" hidden></ul><p class="search-status"></p></div>` plus the inlined module, then calls `mountSearchBox(document.getElementById('box'), { lang: 'en' })` from a page script. Tests:
  - `groups a team and a brand that share a name` — type "canyon": group headings include `Teams` and `Bike brands`; a `[data-kind=brand]` link has text `Canyon · 5 teams` and href `teams.html?brand=Canyon`; a `[data-kind=team]` link's text upper-cased contains `CANYON//SRAM`.
  - `matches without accents` — "cervelo" → brand text `Cervélo · 2 teams`; "pogacar" → a rider link with href `riders.html?q=Tadej%20POGACAR`.
  - `Enter opens a single exact match and keeps several matches open` — record clicks with `document.addEventListener('click', e => { e.preventDefault(); clicked.push(e.target.getAttribute('href')) }, true)`. Type `Jonas VINGEGAARD` + submit → `clicked` is `['riders.html?q=Jonas%20VINGEGAARD']`. Type `canyon` + submit → `teams.html?brand=Canyon` (the brand is the only exact match; CANYON//SRAM is not). Type `can` + submit → nothing more clicked, suggestions visible.
  - `works without the equipment file` — `missing: ['data/2026/team-equipment.json']`; "canyon" shows a Teams group, no `[data-kind=brand]`, status is `Choose from the matches below.`
  - `lazy box fetches nothing until focused` — `lazy: true`: after 50 ms `__fetched` is empty and the input is enabled; dispatch `focus` → `__fetched` contains the four riders files.
  - `switches language` — `setLang('fi')` → label `Ajaja, joukkue tai pyörämerkki`, a visible group heading `Joukkueet`.

- [ ] **Step 2: Run to verify they fail**

Run: `npm run build && npx vitest run test/search-box.test.ts`
Expected: FAIL (`dist/search-box.js is missing` or `mountSearchBox is not defined`).

- [ ] **Step 3: Implement `src/search-box.ts`** per Interfaces. Move the rider index code from `riders.html` (load `.then`, people map + merge) and the team index code from `teams.html` (byKey map) into `loadSearchIndex`; the pages are switched over in Tasks 3 and 4.

- [ ] **Step 4: Run tests, typecheck, lint**

Run: `npm run build && npm test && npm run lint`
Expected: all PASS, no type or lint errors.

- [ ] **Step 5: Commit**

```bash
git add src/search-box.ts test/page.ts test/search-box.test.ts
git commit -m "Add shared search box for riders, teams and bike brands"
```

---

### Task 2: Search box on the landing page

**Files:**

- Modify: `index.html` (search section markup, `STRINGS`, `render()`, scripts)
- Modify: `style/hub.css` (search box styles)
- Test: `test/landing.test.ts`, `test/riders.test.ts:17-27`, `test/teams.test.ts:31-38`

**Interfaces:**

- Consumes: `mountSearchBox`, `SEARCH_STRINGS` box markup contract from Task 1.
- `index.html`: replace `.search-links` with `<div class="search-box" id="siteSearch">` holding the Task 1 markup (form `role="search" autocomplete="off"`, input `id="searchQuery" type="search" enterkeyhint="search" spellcheck="false"`). Load `<script src="dist/search-box.js"></script>` before the inline script. Inline script: `const searchBox = mountSearchBox(document.getElementById('siteSearch'), { lang, lazy: true })`; `render()` calls `searchBox.setLang(lang)`. Remove `searchLink` / `teamLink` strings and their lines in `render()`.
- New landing copy:

| key               | en                                                             | fi                                                                   | fr                                                                                              |
| ----------------- | -------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| searchKicker      | Search, 2026 season                                            | Haku, kausi 2026                                                     | Recherche, saison 2026                                                                          |
| searchHeading     | Find a rider, team or bike brand.                              | Etsi ajaja, joukkue tai pyörämerkki.                                 | Trouvez un coureur, une équipe ou une marque de vélo.                                           |
| searchDescription | A rider’s stage placings, or a team’s races, bikes and riders. | Ajajan etappisijoitukset tai joukkueen kilpailut, kalusto ja ajajat. | Les classements d’étape d’un coureur, ou les courses, le matériel et les coureurs d’une équipe. |

- CSS: move the box styles (`.search-controls`, input, button, `.suggestions`, `.suggestion`, `.search-status` from `riders.css`) into `style/hub.css`'s search section, plus `.suggestion-group` (small muted heading) and `a.suggestion { display: block }`. Keep the box in the `.search-inner` right column where the links were.

- [ ] **Step 1: Write the failing tests.** Replace the two "links to the search" tests (`test/riders.test.ts:17`, `test/teams.test.ts:31`) with one in `test/landing.test.ts`, using `openPage('index.html')` from `test/page.ts`:
  - `holds the search box below the race list, without loading data` — `.search-section` comes after `.race-list` in `main` (keep the existing order check), `#searchQuery` exists and is enabled, no `a[href="riders.html"]` or `a[href="teams.html"]` in `.search-section`, `__fetched` empty.
  - `suggests riders, teams and brands after focus` — focus, type "canyon", wait for `[data-kind=brand]`; `#searchHeading` text is `Find a rider, team or bike brand.`

- [ ] **Step 2: Run to verify they fail**

Run: `npm run build && npx vitest run test/landing.test.ts`
Expected: the two new tests FAIL.

- [ ] **Step 3: Implement** the markup, strings, script and CSS above.

- [ ] **Step 4: Run all tests and lint**

Run: `npm run build && npm test && npm run lint`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add index.html style/hub.css test/landing.test.ts test/riders.test.ts test/teams.test.ts
git commit -m "Landing page: one search box for riders, teams and bike brands"
```

---

### Task 3: Rider page uses the shared box

**Files:**

- Modify: `riders.html`, `riders.css`
- Test: `test/riders.test.ts`

**Interfaces:**

- Consumes: `loadSearchIndex`, `mountSearchBox`, `normalize`, `teamKey`, `sameRider`, `SEARCH_RACES`, `SearchRider` from Task 1.
- `riders.html`: wrap the form, `#suggestions` and `#searchStatus` in `<div id="siteSearch">`, give them the Task 1 classes, rename the input to `id="searchQuery"`. Delete the page's own `normalize`, `TEAM_ALIASES`, `teamKey`, `sameRider`, `matches`, `renderSuggestions`, submit and input handlers, and its riders-file loader. `const RACES = SEARCH_RACES`. Box strings `form`, `label`, `placeholder`, `button`, `ready`, `loading`, `noMatch`, `choose`, `loadError` leave `STRINGS` (the box owns them; `form` heading stays if still shown).
- Mount with `onInput: () => { selected = null; requestId++; result.hidden = true; }`; language button calls `searchBox.setLang(lang)`.
- On `loadSearchIndex()`: `riders = index.riders`; read `?q=`: exact rider (`keys` include `normalize(q)`) → existing `select(person)`; otherwise `searchBox.show(q)`.
- `select(person)` stays (fills the input, sets `?q=`, renders); it is now only called on load.

- [ ] **Step 1: Update the tests.** Switch `test/riders.test.ts` to `openPage('riders.html', '?q=…')` from `test/page.ts`. In-page selection by typing is gone, so the first test's `select(name)` helper becomes "open `riders.html?q=<name>` and wait for `#riderName`", keeping every existing assertion on Paul MAGNIER, Tobias LUND ANDRESEN, Guillermo Thomas SILVA COUSSAN, Matteo MOSCHETTI, Jonas VINGEGAARD (team link href) and Enric MAS NICOLAU. Replace the "type Vingegaard and click the suggestion" part with: open `riders.html?q=vingeg`, expect `#riderResult` hidden and a `[data-kind=rider]` link with href `riders.html?q=Jonas%20VINGEGAARD`. Keep the merge/namesake test, opening by `?q=`. Add `typing hides the shown rider` — open `?q=Jonas VINGEGAARD`, wait for result, `typeInto(page, 'mas')`, expect `#riderResult` hidden.

- [ ] **Step 2: Run to verify the new parts fail**

Run: `npm run build && npx vitest run test/riders.test.ts`
Expected: `?q=vingeg` and `typing hides` tests FAIL (no `[data-kind]` links, no `#searchQuery`).

- [ ] **Step 3: Implement** per Interfaces; move suggestion CSS that Task 2 copied to `hub.css` out of `riders.css` only if `riders.html` also loads `hub.css` — otherwise keep it in `riders.css` and add `.suggestion-group` and `a.suggestion { display: block }` there.

- [ ] **Step 4: Run all tests and lint**

Run: `npm run build && npm test && npm run lint`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add riders.html riders.css test/riders.test.ts
git commit -m "Rider page: use the shared search box"
```

---

### Task 4: Team page uses the shared box

**Files:**

- Modify: `teams.html`, `teams.css`
- Test: `test/teams.test.ts`

**Interfaces:**

- Consumes: as Task 3, plus `SearchTeam`.
- Same changes as Task 3 on `teams.html`: `#siteSearch` wrapper, `#searchQuery`, delete own `normalize`, `TEAM_ALIASES`, `teamKey`, `sameRider`, `matches`, `renderSuggestions`, handlers and loader; `const RACES = SEARCH_RACES`; `onInput` hides `#teamResult` and clears `selected`.
- On `loadSearchIndex()`: `teams = index.teams`, `equipment = index.equipment`; exact `?q=` (`team.key === teamKey(q)`) → existing `select(team)`; otherwise `searchBox.show(q)`.
- `riderCount(team)` keeps its job using the shared `sameRider`; pass `teams: [team.key]` on each person (all riders counted are on this team).

- [ ] **Step 1: Update the tests.** Switch `test/teams.test.ts` to `test/page.ts`'s `openPage`. Existing Lidl-Trek (28 riders, equipment `Trek`) and Visma tests stay as they are. Add `a partial name shows grouped suggestions` — open `teams.html?q=canyon`: `#teamResult` hidden, both a `[data-kind=team]` and a `[data-kind=brand]` link present.

- [ ] **Step 2: Run to verify the new test fails**

Run: `npm run build && npx vitest run test/teams.test.ts`
Expected: the new test FAILS.

- [ ] **Step 3: Implement** per Interfaces.

- [ ] **Step 4: Run all tests and lint**

Run: `npm run build && npm test && npm run lint`
Expected: all PASS (Lidl-Trek still shows 28).

- [ ] **Step 5: Commit**

```bash
git add teams.html teams.css test/teams.test.ts
git commit -m "Team page: use the shared search box"
```

---

### Task 5: Bike brand view on the team page

**Files:**

- Modify: `teams.html`, `teams.css`
- Test: `test/teams.test.ts`

**Interfaces:**

- Consumes: `SearchBrand`, `normalize` from Task 1; the Task 4 page.
- DOM: `<section id="brandResult" class="rider-result" aria-labelledby="brandName" hidden>` after `#teamResult`, holding `p.result-label#brandKicker`, `h2#brandName`, `span#brandMeta` (`brandCount` text), `ul#brandTeams.brand-list`. One `li.brand-team` per `brand.items` entry, in file order: team name as `a` with `href="teams.html?q=" + encodeURIComponent(name)` (a plain `span` if no `teams` entry has the same `teamKey`), squad label `t('men')` / `t('women')`, models joined with `', '`.
- New `STRINGS` key `brandResult`: en `Bike brand, 2026 season`, fi `Pyörämerkki, kausi 2026`, fr `Marque de vélo, saison 2026`. `brandMeta` uses the module's `SEARCH_STRINGS[lang].brandCount`.
- `let selectedBrand = null`; `selectBrand(brand)` hides `#teamResult`, shows and renders `#brandResult`, puts the brand name in the input. `renderLanguage` re-renders it when set. The `onInput` from Task 4 also clears `selectedBrand` and hides `#brandResult`.
- On load: `?brand=` set and `?q=` not → brand with `key === normalize(value)` → `selectBrand`; none → `searchBox.show(value)`.
- CSS: `.brand-list` no bullets; `.brand-team` rows reuse `.ledger-race` border and spacing values.

- [ ] **Step 1: Write the failing tests**
  - `lists every team on a bike brand` — open `teams.html?brand=Canyon`: `#brandName` is `Canyon`; 5 `.brand-team` rows; 2 rows contain MOVISTAR (case-insensitive), one of them `Women’s team`; first row's link href starts `teams.html?q=`; `#teamResult` hidden.
  - `an unknown brand shows suggestions like an unknown team` — `?brand=Nosuchbike`: `#brandResult` hidden, `#searchStatus` is `Nothing found. Try another name.`
  - `language switch and typing` — `?brand=Canyon`, click `[data-lang="fi"]`: `#brandKicker` is `Pyörämerkki, kausi 2026`; `typeInto(page, 'tre')`: `#brandResult` hidden.

- [ ] **Step 2: Run to verify they fail**

Run: `npm run build && npx vitest run test/teams.test.ts`
Expected: the three new tests FAIL.

- [ ] **Step 3: Implement** per Interfaces.

- [ ] **Step 4: Run all tests and lint, then check in a browser**

Run: `npm run build && npm test && npm run lint`
Expected: all PASS.
Then serve the repo root (`python3 -m http.server`), and on `index.html` type "canyon", "pogacar", "lidl"; open each kind of result; check `teams.html?brand=Canyon` and all three languages; check at 375px width that the box and list fit without sideways scrolling.

- [ ] **Step 5: Commit**

```bash
git add teams.html teams.css test/teams.test.ts
git commit -m "Team page: bike brand view"
```
