import { describe, expect, it } from 'vitest';
import { openPage as open, typeInto, waitFor } from './page';

const openPage = (query: string) => open('teams.html', '?q=' + encodeURIComponent(query));

describe('team search page', () => {
  it('shares one generic title with the rider page, whatever result is shown', () => {
    const pages = [
      open('teams.html', '?q=Lidl-Trek'),
      open('riders.html', '?q=Jonas%20VINGEGAARD'),
    ];
    try {
      for (const page of pages) {
        expect(page.window.document.title).toBe('Search: Grand Tours 2026');
        expect(page.window.document.getElementById('pageTitle')?.textContent).toBe(
          'Find a rider, team or bike brand.',
        );
      }
    } finally {
      pages.forEach((page) => page.window.close());
    }
  });

  it('merges name variants and shows team classification, stage wins and riders per race', async () => {
    const page = openPage('Lidl-Trek');
    try {
      const { document } = page.window;
      const ledger = () => [...document.querySelectorAll('.ledger-race')];
      await waitFor(
        () =>
          ledger().length === 4 &&
          ledger().every((race) => !race.querySelector('.ledger-wins')?.textContent?.includes('…')),
      );
      const race = (name: string) =>
        ledger().find((item) => item.querySelector('.ledger-name')?.textContent === name);
      expect(race('Tour de France')?.querySelector('.ledger-place strong')?.textContent).toBe('1');
      expect(race('Tour de France')?.querySelector('.ledger-wins')?.textContent).toMatch(/^1 /);
      // Derek GEE (Giro) and Derek JAMES GEE (Tour) are one rider: 28, not 29.
      expect(document.getElementById('teamMeta')?.textContent).toContain('28');
      expect(document.querySelectorAll('#rosters .race-result').length).toBe(4);
      expect(document.querySelector('#equipment .kit-row dd')?.textContent).toBe('Trek');
      expect(document.querySelector('#rosters .rider-link')?.getAttribute('href')).toMatch(
        /^riders\.html\?q=/,
      );
    } finally {
      page.window.close();
    }
  });

  it('counts a team time trial win and folds a race-specific sponsor name into the team', async () => {
    const page = openPage('Team Visma | Lease a Bike');
    try {
      const { document } = page.window;
      await waitFor(
        () =>
          !!document.querySelector('.ledger-race') &&
          [...document.querySelectorAll('.ledger-wins')].every(
            (wins) => !wins.textContent?.includes('…'),
          ),
      );
      const tdf = [...document.querySelectorAll('.ledger-race')].find(
        (item) => item.querySelector('.ledger-name')?.textContent === 'Tour de France',
      );
      expect(
        Number(tdf?.querySelector('.ledger-wins')?.textContent?.split(' ')[0]),
      ).toBeGreaterThanOrEqual(1);
    } finally {
      page.window.close();
    }
    const picnic = openPage('Team Picnic PostNL');
    try {
      const { document } = picnic.window;
      await waitFor(() => !!document.querySelector('.ledger-race'));
      const races = [...document.querySelectorAll('.ledger-name')].map((a) => a.textContent);
      expect(races).toContain('Giro d’Italia');
      expect(races).toContain('Tour de France');
    } finally {
      picnic.window.close();
    }
  });

  it('a partial name shows grouped suggestions', async () => {
    const page = openPage('canyon');
    try {
      const { document } = page.window;
      await waitFor(() => !!document.querySelector('a[data-kind=team]'));
      expect(document.querySelector('a[data-kind=brand]')).not.toBeNull();
      expect((document.getElementById('teamResult') as HTMLElement).hidden).toBe(true);
    } finally {
      page.window.close();
    }
  });

  it('lists every team on a bike brand', async () => {
    const page = open('teams.html', '?brand=Canyon');
    try {
      const { document } = page.window;
      await waitFor(() => document.querySelectorAll('.brand-team').length > 0);
      expect(document.getElementById('brandName')?.textContent).toBe('Canyon');
      const rows = [...document.querySelectorAll('.brand-team')];
      expect(rows.length).toBe(5);
      const movistar = rows.filter((r) => /movistar/i.test(r.textContent || ''));
      expect(movistar.length).toBe(2);
      expect(movistar.some((r) => r.textContent?.includes('Women’s team'))).toBe(true);
      expect(rows[0].querySelector('a')?.getAttribute('href')).toMatch(/^teams\.html\?q=/);
      expect((document.getElementById('teamResult') as HTMLElement).hidden).toBe(true);
    } finally {
      page.window.close();
    }
  });

  it('an unknown brand shows suggestions like an unknown team', async () => {
    const page = open('teams.html', '?brand=Nosuchbike');
    try {
      const { document } = page.window;
      await waitFor(
        () =>
          document.querySelector('.search-status')?.textContent ===
          'Nothing found. Try another name.',
      );
      expect((document.getElementById('brandResult') as HTMLElement).hidden).toBe(true);
      expect(document.querySelector('.search-status')?.textContent).toBe(
        'Nothing found. Try another name.',
      );
    } finally {
      page.window.close();
    }
  });

  it('brand view follows the language switch and hides when typing', async () => {
    const page = open('teams.html', '?brand=Canyon');
    try {
      const { document } = page.window;
      await waitFor(() => document.querySelectorAll('.brand-team').length > 0);
      (document.querySelector('[data-lang="fi"]') as HTMLElement).click();
      expect(document.getElementById('brandKicker')?.textContent).toBe('Pyörämerkki, kausi 2026');
      typeInto(page, 'tre');
      expect((document.getElementById('brandResult') as HTMLElement).hidden).toBe(true);
    } finally {
      page.window.close();
    }
  });
});
