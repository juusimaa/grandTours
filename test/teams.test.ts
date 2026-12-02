import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const root = process.cwd();

async function waitFor(check: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt++) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('Timed out waiting for the team search page');
}

function openPage(query: string) {
  return new JSDOM(readFileSync(resolve(root, 'teams.html'), 'utf8'), {
    url: `https://example.test/teams.html?q=${encodeURIComponent(query)}`,
    runScripts: 'dangerously',
    beforeParse(window) {
      (window as any).fetch = async (path: string) => {
        const file = resolve(root, path);
        if (!existsSync(file)) return { ok: false, status: 404, json: async () => ({}) };
        return { ok: true, json: async () => JSON.parse(readFileSync(file, 'utf8')) };
      };
    },
  });
}

describe('team search page', () => {
  it('links to the team search from the landing page', () => {
    const landing = new JSDOM(readFileSync(resolve(root, 'index.html'), 'utf8'));
    const hrefs = [...landing.window.document.querySelectorAll('.search-section a')].map((a) =>
      a.getAttribute('href'),
    );
    expect(hrefs).toContain('teams.html');
    landing.window.close();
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
});
