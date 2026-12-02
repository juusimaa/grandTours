import { describe, expect, it } from 'vitest';
import { openPage, typeInto, waitFor } from './page';

describe('rider search pages', () => {
  const giro = (document: Document) =>
    [...document.querySelectorAll('.race-result')].find((section) =>
      section.querySelector('h3')?.textContent?.includes('Giro'),
    );
  const open = async (name: string) => {
    const page = openPage('riders.html', '?q=' + encodeURIComponent(name));
    const { document } = page.window;
    await waitFor(
      () =>
        document.getElementById('riderName')?.textContent === name &&
        !!document.querySelector('.stage-table tbody tr:nth-child(2)'),
    );
    return page;
  };
  const first = (document: Document, row: number) =>
    giro(document)?.querySelector(`.stage-table tbody tr:nth-child(${row}) td:nth-child(2)`)?.textContent;

  it('shows Giro placings for a winner and another rider, while leaving missing results unplaced', async () => {
    let page = await open('Paul MAGNIER');
    expect(first(page.window.document, 1)).toBe('1');
    expect(giro(page.window.document)?.querySelector('.empty-stages')).toBeNull();
    page.window.close();

    page = await open('Tobias LUND ANDRESEN');
    expect(first(page.window.document, 1)).toBe('2');
    page.window.close();

    // The official table shortens this rider's name to Guillermo SILVA.
    page = await open('Guillermo Thomas SILVA COUSSAN');
    expect(first(page.window.document, 2)).toBe('1');
    page.window.close();

    page = await open('Matteo MOSCHETTI');
    expect(first(page.window.document, 1)).not.toBe('—');
    expect(first(page.window.document, 2)).toBe('—');
    expect(giro(page.window.document)?.querySelector('.data-note')?.textContent).toContain(
      'no individual placing',
    );
    page.window.close();

    page = await open('Jonas VINGEGAARD');
    {
      const { document } = page.window;
      await waitFor(() => document.querySelectorAll('.race-result').length === 2);
      expect(giro(document)?.querySelector('.race-summary .team-link')?.getAttribute('href')).toBe(
        'teams.html?q=TEAM%20VISMA%20%7C%20LEASE%20A%20BIKE',
      );
      expect(first(document, 1)).toBe('76');
      expect(
        document.querySelector(
          '.race-result:nth-child(2) .stage-table tbody tr:nth-child(2) td:nth-child(2)',
        )?.textContent,
      ).toBe('4');
    }
    page.window.close();

    page = await open('Enric MAS NICOLAU');
    expect(
      page.window.document.querySelector('.stage-table tbody tr:nth-child(2) td:nth-child(2)')
        ?.textContent,
    ).not.toBe('—');
    page.window.close();
  });

  it('offers a partial name as links instead of opening a rider', async () => {
    const page = openPage('riders.html', '?q=vingeg');
    try {
      const { document } = page.window;
      await waitFor(() => !!document.querySelector('[data-kind=rider]'));
      expect(document.getElementById('riderResult')?.hidden).toBe(true);
      expect(document.querySelector('[data-kind=rider]')?.getAttribute('href')).toBe(
        'riders.html?q=Jonas%20VINGEGAARD',
      );
    } finally {
      page.window.close();
    }
  });

  it('typing hides the shown rider', async () => {
    const page = await open('Jonas VINGEGAARD');
    try {
      expect(page.window.document.getElementById('riderResult')?.hidden).toBe(false);
      typeInto(page, 'mas');
      expect(page.window.document.getElementById('riderResult')?.hidden).toBe(true);
    } finally {
      page.window.close();
    }
  });

  it('merges a rider spelled differently between races, but keeps namesakes on other teams apart', async () => {
    // Giro lists "Derek GEE", the Tour "Derek JAMES GEE": one rider, both races, fuller name.
    let page = openPage('riders.html', '?q=Derek%20Gee');
    try {
      const { document } = page.window;
      await waitFor(() => !!document.querySelector('[data-kind=rider]'));
      expect([...document.querySelectorAll('[data-kind=rider]')].map((a) => a.textContent)).toEqual([
        'Derek JAMES GEE',
      ]);
    } finally {
      page.window.close();
    }
    page = await open('Derek JAMES GEE');
    try {
      const { document } = page.window;
      expect([...document.querySelectorAll('.race-result h3')].map((h) => h.textContent)).toEqual([
        'Giro d’Italia',
        'Tour de France',
      ]);
    } finally {
      page.window.close();
    }

    // Two Ecuadorian Jefferson CEPEDAs ride for EF and Movistar: they stay two riders.
    page = openPage('riders.html', '?q=Cepeda');
    try {
      const { document } = page.window;
      await waitFor(() => !!document.querySelector('[data-kind=rider]'));
      expect(document.querySelectorAll('[data-kind=rider]').length).toBe(2);
    } finally {
      page.window.close();
    }
  });
});
