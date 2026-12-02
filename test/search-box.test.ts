import { describe, expect, it } from 'vitest';
import { openHtml, typeInto, waitFor } from './page';

const BOX =
  '<script src="dist/search-box.js"></script><div id="box"><form><label></label><input type="search"><button type="submit"></button></form><ul class="suggestions" hidden></ul><p class="search-status"></p></div>';

function open(options = '{ lang: "en" }', missing: string[] = []) {
  const page = openHtml(
    `${BOX}<script>window.box = mountSearchBox(document.getElementById('box'), ${options});</script>`,
    'index.html',
    { missing },
  );
  const doc = page.window.document;
  const links = (kind: string) =>
    [...doc.querySelectorAll(`a.suggestion[data-kind=${kind}]`)] as HTMLAnchorElement[];
  const headings = () =>
    [...doc.querySelectorAll('li.suggestion-group')].map((li) => li.textContent);
  const submit = () =>
    doc
      .querySelector('form')!
      .dispatchEvent(new page.window.Event('submit', { bubbles: true, cancelable: true }));
  const clicked: (string | null)[] = [];
  doc.addEventListener(
    'click',
    (e) => {
      e.preventDefault();
      clicked.push((e.target as Element).getAttribute('href'));
    },
    true,
  );
  const input = doc.querySelector('input')!;
  return {
    page,
    doc,
    links,
    headings,
    submit,
    clicked,
    input,
    status: doc.querySelector('.search-status')!,
  };
}

describe('search box', () => {
  it('groups a team and a brand that share a name', async () => {
    const t = open();
    await waitFor(() => !t.input.disabled);
    typeInto(t.page, 'canyon');
    expect(t.headings()).toEqual(expect.arrayContaining(['Teams', 'Bike brands']));
    const brand = t.links('brand')[0];
    expect(brand.textContent).toBe('Canyon 5 teams');
    expect(brand.querySelector('.suggestion-count')!.textContent).toBe('5 teams');
    expect(brand.getAttribute('href')).toBe('teams.html?brand=Canyon');
    expect(t.links('team').some((a) => a.textContent!.toUpperCase().includes('CANYON//SRAM'))).toBe(
      true,
    );
  });

  it('matches without accents', async () => {
    const t = open();
    await waitFor(() => !t.input.disabled);
    typeInto(t.page, 'cervelo');
    expect(t.links('brand')[0].querySelector('.suggestion-count')!.textContent).toBe('2 teams');
    typeInto(t.page, 'pogacar');
    expect(t.links('rider').map((a) => a.getAttribute('href'))).toContain(
      'riders.html?q=Tadej%20POGACAR',
    );
  });

  it('Enter opens a single exact match and keeps several matches open', async () => {
    const t = open();
    await waitFor(() => !t.input.disabled);
    typeInto(t.page, 'Jonas VINGEGAARD');
    t.submit();
    expect(t.clicked).toEqual(['riders.html?q=Jonas%20VINGEGAARD']);
    typeInto(t.page, 'canyon');
    t.submit();
    expect(t.clicked.at(-1)).toBe('teams.html?brand=Canyon');
    expect(t.clicked).toHaveLength(2);
    typeInto(t.page, 'can');
    t.submit();
    await new Promise((r) => setTimeout(r, 20));
    expect(t.clicked).toHaveLength(2);
    expect(t.doc.querySelector<HTMLElement>('ul.suggestions')!.hidden).toBe(false);
  });

  it('works without the equipment file', async () => {
    const t = open('{ lang: "en" }', ['data/2026/team-equipment.json']);
    await waitFor(() => !t.input.disabled);
    typeInto(t.page, 'canyon');
    expect(t.headings()).toContain('Teams');
    expect(t.links('brand')).toHaveLength(0);
    expect(t.status.textContent).toBe('Choose from the matches below.');
  });

  it('lazy box fetches nothing until focused', async () => {
    const t = open('{ lang: "en", lazy: true }');
    await new Promise((r) => setTimeout(r, 50));
    const fetched = (t.page.window as any).__fetched as string[];
    expect(fetched).toEqual([]);
    expect(t.status.textContent).toBe('Type at least two characters.');
    expect(t.input.disabled).toBe(false);
    t.input.dispatchEvent(new t.page.window.Event('focus'));
    await waitFor(() => fetched.length >= 4);
    for (const race of ['giro', 'tdf', 'femmes', 'vuelta'])
      expect(fetched).toContain(`data/2026/${race}2026-riders.json`);
  });

  it('shows an error when a riders file is missing', async () => {
    const t = open('{ lang: "en", lazy: true }', ['data/2026/giro2026-riders.json']);
    t.input.dispatchEvent(new t.page.window.Event('focus'));
    await waitFor(() => t.status.textContent === 'Could not load search data.');
  });

  it('switches language', async () => {
    const t = open();
    await waitFor(() => !t.input.disabled);
    typeInto(t.page, 'canyon');
    (t.page.window as any).box.setLang('fi');
    expect(t.doc.querySelector('label')!.textContent).toBe('Ajaja, joukkue tai pyörämerkki');
    expect(t.headings()).toContain('Joukkueet');
  });

  it('Enter opens an exact match that is beyond the five shown', async () => {
    // No real rider, team or brand is a substring of five others, so use synthetic data.
    const names = ['Aa Bo Ann', 'Ab Bo Ann', 'Ac Bo Ann', 'Ad Bo Ann', 'Ae Bo Ann', 'Bo Ann'];
    const data = { teams: names.map((name, i) => ({ name: `Team ${i}`, riders: [{ name }] })) };
    const page = openHtml(
      `<script>window.fetch = async file => ({ ok: !file.includes('equipment'), json: async () => (${JSON.stringify(data)}) });</script>${BOX}<script>mountSearchBox(document.getElementById('box'), { lang: 'en' });</script>`,
      'index.html',
    );
    const clicked: (string | null)[] = [];
    page.window.document.addEventListener(
      'click',
      (e) => {
        e.preventDefault();
        clicked.push((e.target as Element).getAttribute('href'));
      },
      true,
    );
    const input = page.window.document.querySelector('input')!;
    await waitFor(() => !input.disabled);
    typeInto(page, 'Bo Ann');
    expect(page.window.document.querySelectorAll('a.suggestion[data-kind=rider]')).toHaveLength(5);
    page.window.document
      .querySelector('form')!
      .dispatchEvent(new page.window.Event('submit', { bubbles: true, cancelable: true }));
    expect(clicked).toEqual(['riders.html?q=Bo%20Ann']);
  });
});
