import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { openPage, typeInto, waitFor } from './page';

const root = process.cwd();
const searchBoxCode = readFileSync(resolve(root, 'dist/search-box.js'), 'utf8');
const html = readFileSync(resolve(root, 'index.html'), 'utf8').replace(
  '<script src="dist/search-box.js"></script>',
  () => `<script>${searchBoxCode}</script>`,
);

function load(url = 'https://example.test/', savedYear?: string): JSDOM {
  return new JSDOM(html, {
    url,
    runScripts: 'dangerously',
    beforeParse(window) {
      if (savedYear) window.localStorage.setItem('gt-year', savedYear);
    },
  });
}

const raceLinks = (page: JSDOM) =>
  [...page.window.document.querySelectorAll('#raceList a.race')].map((a) => a.getAttribute('href'));
const activeYear = (page: JSDOM) =>
  page.window.document.querySelector('#yearSel .yearbtn.active')?.textContent;

describe('landing page year picker', () => {
  it('defaults to 2027, where the Giro, Tour de France and Femmes pages are published', () => {
    const page = load();
    const { document } = page.window;
    expect(activeYear(page)).toBe('2027');
    expect(document.getElementById('footerYear')?.textContent).toBe('2027');
    expect(raceLinks(page)).toEqual(['2027/giro.html', '2027/tdf.html', '2027/femmes.html']);
    expect(document.querySelectorAll('#raceList .race.is-upcoming')).toHaveLength(1);
    page.window.close();
  });

  it('switches to 2026 race pages and remembers the choice', () => {
    const page = load();
    const { document, localStorage } = page.window;
    (document.querySelector('#yearSel [data-year="2026"]') as HTMLButtonElement).click();
    expect(activeYear(page)).toBe('2026');
    expect(raceLinks(page)).toEqual([
      '2026/giro.html',
      '2026/tdf.html',
      '2026/femmes.html',
      '2026/vuelta.html',
    ]);
    expect(localStorage.getItem('gt-year')).toBe('2026');
    page.window.close();
  });

  it('honours a saved year, and a ?year= link over it', () => {
    const saved = load('https://example.test/', '2026');
    expect(activeYear(saved)).toBe('2026');
    saved.window.close();

    const linked = load('https://example.test/?year=2027', '2026');
    expect(activeYear(linked)).toBe('2027');
    linked.window.close();

    const unknown = load('https://example.test/?year=1999');
    expect(activeYear(unknown)).toBe('2027');
    unknown.window.close();
  });
});

describe('landing page search box', () => {
  it('holds the search box below the race list, without loading data', () => {
    const page = openPage('index.html');
    const { document } = page.window;
    const sections = [...(document.querySelector('main')?.children || [])];
    const raceIndex = sections.findIndex((node) => node.classList.contains('race-list'));
    const searchIndex = sections.findIndex((node) => node.classList.contains('search-section'));
    expect(raceIndex).toBeGreaterThanOrEqual(0);
    expect(searchIndex).toBeGreaterThan(raceIndex);
    expect((document.getElementById('searchQuery') as HTMLInputElement).disabled).toBe(false);
    expect(
      document.querySelector(
        '.search-section a[href="riders.html"], .search-section a[href="teams.html"]',
      ),
    ).toBeNull();
    expect((page.window as any).__fetched).toEqual([]);
    page.window.close();
  });

  it('suggests riders, teams and brands after focus', async () => {
    const page = openPage('index.html');
    const { document } = page.window;
    (document.getElementById('searchQuery') as HTMLInputElement).focus();
    typeInto(page, 'canyon');
    await waitFor(() => !!document.querySelector('[data-kind=brand]'));
    expect(document.getElementById('searchHeading')?.textContent).toBe(
      'Find a rider, team or bike brand.',
    );
    page.window.close();
  });
});
