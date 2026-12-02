# Bike Brand Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Typing a bike brand in the team search suggests "Canyon · 5 teams"; choosing it lists those teams, each linking to its team view.

**Architecture:** All in `teams.html`'s inline script, next to the existing team search. Brands are derived from the `bike` field of `data/2026/team-equipment.json`, already fetched on load. A new hidden `#brandResult` section sits beside `#teamResult`; only one is visible at a time.

**Tech Stack:** Plain JS inline in `teams.html`, `teams.css`; tests with vitest + jsdom in `test/teams.test.ts`.

**Spec:** `docs/superpowers/specs/2026-12-02-brand-search-design.md`

## Global Constraints

- Bike brands only (`bike` field). No other equipment fields.
- No change to `index.html` (landing page).
- All new copy in fi, en and fr inside `STRINGS`.
- Equipment file stays optional: if it fails to load, team search works exactly as now, just without brand suggestions.
- `?q=<team>` URLs keep working unchanged; brand view uses `?brand=<Brand>`.
- Reuse existing `teams.css` classes where they fit; add only what the list needs.

## Review Focus

1. "canyon" matches both the team CANYON//SRAM and the brand Canyon: both suggestions must appear (test in Task 1).
2. Accent-free typing: "cervelo" must find Cervélo (test in Task 1).
3. `?brand=Unknown` must not crash or show an empty brand view; it shows suggestions or "no match" like an unknown `?q=` (test in Task 2).
4. Typing in the box after opening a brand view must hide the brand view, as it hides the team view (test in Task 2).
5. Switching language with a brand view open must re-render its labels (test in Task 2).

---

### Task 1: Brand index and brand suggestions

**Files:**
- Modify: `teams.html` (STRINGS, state vars, `matches`/`renderSuggestions`, load `.then`)
- Test: `test/teams.test.ts`

**Interfaces:**
- Produces: `let brands = []` — each `{ key: string /* normalize(bike) */, name: string /* bike as written */, items: object[] /* equipment entries */ }`, sorted by name; `brandMatches(query: string): Brand[]`; `selectBrand(brand)` stub is defined in Task 2 — in this task the brand suggestion button calls `selectBrand(brand)`, so add an empty `function selectBrand(brand) {}` placeholder that Task 2 replaces.
- Produces: `STRINGS[lang].brandCount: (name: string, n: number) => string` — en `` `${name} · ${n} ${n === 1 ? 'team' : 'teams'}` ``, fi `` `${name} · ${n} ${n === 1 ? 'joukkue' : 'joukkuetta'}` ``, fr `` `${name} · ${n} ${n === 1 ? 'équipe' : 'équipes'}` ``.

- [ ] **Step 1: Add a URL-taking page opener and the failing tests**

Refactor `openPage(query)` into `openUrl(search: string)` (search is the raw `?…` string) and keep `openPage(query)` as `openUrl('?q=' + encodeURIComponent(query))`. Then add:

```ts
function typeInto(page: JSDOM, text: string) {
  const input = page.window.document.getElementById('teamQuery') as HTMLInputElement;
  input.value = text;
  input.dispatchEvent(new page.window.Event('input'));
}
const suggestionTexts = (page: JSDOM) =>
  [...page.window.document.querySelectorAll('#suggestions .suggestion')].map((b) => b.textContent);

it('suggests a bike brand with its team count, beside a team of the same name', async () => {
  const page = openUrl('');
  try {
    await waitFor(() => !(page.window.document.getElementById('teamQuery') as HTMLInputElement).disabled);
    typeInto(page, 'canyon');
    expect(suggestionTexts(page)).toContain('Canyon · 5 teams');
    expect(suggestionTexts(page).some((s) => s?.includes('CANYON//SRAM') || s?.includes('Canyon//SRAM'))).toBe(true);
  } finally {
    page.window.close();
  }
});

it('finds an accented brand without the accent', async () => {
  const page = openUrl('');
  try {
    await waitFor(() => !(page.window.document.getElementById('teamQuery') as HTMLInputElement).disabled);
    typeInto(page, 'cervelo');
    expect(suggestionTexts(page)).toContain('Cervélo · 2 teams');
  } finally {
    page.window.close();
  }
});
```

Tests run in English: jsdom's `navigator.language` is `en-US`. If the CANYON//SRAM assertion's spelling differs, use whatever name the femmes riders file gives the team.

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run test/teams.test.ts`
Expected: the two new tests FAIL (no brand suggestion); existing tests pass.

- [ ] **Step 3: Build `brands` on load and add brand suggestions**

In the load `.then`, after `equipment = kit.teams || []`, group entries with a `bike` by `normalize(bike)` into `brands`. Add `brandMatches(query)`: same `needle.length < 2` guard as `matches`, returns brands whose `key` includes the needle. In `renderSuggestions`, list team matches then brand matches, capped at 8 total; "no match" only when both are empty. Brand button text is `t('brandCount')(brand.name, brand.items.length)`, click calls `selectBrand(brand)`.

- [ ] **Step 4: Run tests**

Run: `npx vitest run test/teams.test.ts`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add teams.html test/teams.test.ts
git commit -m "Team search: suggest bike brands"
```

---

### Task 2: Brand view and `?brand=` URL

**Files:**
- Modify: `teams.html` (new `#brandResult` section after `#teamResult`; STRINGS; `selectBrand`, `renderBrand`; `select`, submit, input, language handlers; load `.then`)
- Modify: `teams.css` (brand list rows)
- Test: `test/teams.test.ts`

**Interfaces:**
- Consumes: `brands`, `brandMatches`, `brandCount` from Task 1.
- Produces: `let selectedBrand = null`; `selectBrand(brand)` (sets `selectedBrand`, clears `selected`, puts brand name in the input, hides suggestions and `#teamResult`, sets `?brand=` and deletes `?q=` via `history.replaceState`, calls `renderBrand()`); `renderBrand()`.
- DOM: `<section id="brandResult" class="rider-result" aria-labelledby="brandName" hidden>` with `p.result-label#brandKicker`, `h2#brandName`, `span#brandMeta` (the `brandCount` text without the name is fine, or the full string — builder's call), and `<ul id="brandTeams" class="brand-list">`. Each `li.brand-team`: team name as `a` with `href="teams.html?q=<encoded team name>"` (plain `span` when no team in `teams` has the same `teamKey`), a squad label (`t('men')` / `t('women')`, existing strings) and the models joined with `', '`.
- New STRINGS key `brandResult`: en `'Bike brand, 2026 season'`, fi `'Pyörämerkki, kausi 2026'`, fr `'Marque de vélo, saison 2026'`.

- [ ] **Step 1: Write the failing tests**

```ts
it('lists every team on a bike brand, each linking to its team view', async () => {
  const page = openUrl('?brand=Canyon');
  try {
    const { document } = page.window;
    await waitFor(() => !document.getElementById('brandResult')?.hidden);
    expect(document.getElementById('brandName')?.textContent).toBe('Canyon');
    const rows = [...document.querySelectorAll('#brandTeams .brand-team')];
    expect(rows.length).toBe(5);
    const movistar = rows.filter((row) => row.textContent?.toUpperCase().includes('MOVISTAR'));
    expect(movistar.length).toBe(2); // men's and women's squads
    expect(movistar.map((row) => row.textContent).join()).toContain('Women’s team');
    expect(rows[0].querySelector('a')?.getAttribute('href')).toMatch(/^teams\.html\?q=/);
    expect(document.getElementById('teamResult')?.hidden).toBe(true);
  } finally {
    page.window.close();
  }
});

it('treats an unknown brand like an unknown team', async () => {
  const page = openUrl('?brand=Nosuchbike');
  try {
    const { document } = page.window;
    await waitFor(() => !(document.getElementById('teamQuery') as HTMLInputElement).disabled);
    expect(document.getElementById('brandResult')?.hidden).toBe(true);
    expect(document.getElementById('searchStatus')?.textContent).toBe('No team found. Try another name.');
  } finally {
    page.window.close();
  }
});

it('hides the brand view on typing and re-renders it on a language switch', async () => {
  const page = openUrl('?brand=Canyon');
  try {
    const { document } = page.window;
    await waitFor(() => !document.getElementById('brandResult')?.hidden);
    (document.querySelector('#langSel [data-lang="fi"]') as HTMLButtonElement).click();
    expect(document.getElementById('brandKicker')?.textContent).toBe('Pyörämerkki, kausi 2026');
    typeInto(page, 'tre');
    expect(document.getElementById('brandResult')?.hidden).toBe(true);
  } finally {
    page.window.close();
  }
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run test/teams.test.ts`
Expected: the three new tests FAIL.

- [ ] **Step 3: Implement the brand view**

- `selectBrand` / `renderBrand` as in Interfaces. Rows in equipment-file order.
- `select(team)`: also hide `#brandResult`, clear `selectedBrand`, delete `?brand=`.
- Input handler: also clear `selectedBrand` and hide `#brandResult`.
- `renderLanguage`: add `brandResult:brandKicker` to the id list; `if (selectedBrand) renderBrand()` alongside the existing `if (selected)` branch.
- Submit: exact team (current logic) wins; else an exact brand (`brand.key === normalize(input.value)`) calls `selectBrand`; else current fallback.
- On load: if `?brand=` is set and `?q=` is not, find the exact brand and `selectBrand` it; if not found, put the value in the input and `renderSuggestions()` (which gives "no match").
- CSS: `.brand-list` with no bullets, `.brand-team` rows styled like `.ledger-race` rows (reuse its border/spacing values).

- [ ] **Step 4: Run the whole suite and lint**

Run: `npm test && npm run lint`
Expected: all tests PASS, no lint errors.

- [ ] **Step 5: Check it in a browser**

Serve the folder (`npx serve .` or `python3 -m http.server`), open `teams.html`, type "canyon", pick the brand, click a team, use Back. Check at phone width (375px) too.

- [ ] **Step 6: Commit**

```bash
git add teams.html teams.css test/teams.test.ts
git commit -m "Team search: bike brand view with ?brand= links"
```
