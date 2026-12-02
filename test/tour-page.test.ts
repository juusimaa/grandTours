// Smoke test for src/tour-page.ts: loads dist/race-page.js and dist/tour-page.js
// as classic scripts (see race-page.test.ts) and checks the shared Tour helpers exist.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInThisContext } from 'node:vm';
import { JSDOM } from 'jsdom';
import { beforeAll, describe, expect, it } from 'vitest';

const FUNCTIONS = [
  'applyStaticText',
  'initStageMap',
  'loadResults',
  'loadRiders',
  'loadWeather',
  'renderAll',
  'renderGeneralRankings',
  'renderProfile',
  'renderRankSelect',
  'renderResults',
  'renderRiders',
  'renderStageList',
  'renderStageResult',
  'renderTopStats',
  'resultRowHTML',
  'selectStage',
  'setLang',
  'syncStageListHeight',
];
const g = globalThis as any;

beforeAll(() => {
  for (const f of ['race-page.js', 'tour-page.js']) {
    const p = resolve(process.cwd(), 'dist', f);
    runInThisContext(readFileSync(p, 'utf8'), { filename: p });
  }
});

describe('tour-page', () => {
  it.each(FUNCTIONS)('defines %s', (name) => {
    expect(typeof g[name]).toBe('function');
  });

  it('escapes the team url and name in renderRiders', () => {
    const grid = { innerHTML: '' };
    g.document = { getElementById: () => grid };
    g.lang = 'en';
    g.STRINGS = { en: { teamClsLine: () => '', teamClsNone: '', teamsStatus: () => '' } };
    g.RIDERS = {
      teams: [{ name: 'A"B', url: 'https://x.test/" onclick="y', riders: [] }],
      riderCount: 0,
      finishers: 0,
      teamCount: 1,
    };
    g.renderRiders();
    expect(grid.innerHTML).toContain('href="https://x.test/&quot; onclick=&quot;y"');
    expect(grid.innerHTML).toContain('A&quot;B');
  });

  it('renders malicious scraped data as inert text', () => {
    const grid = { innerHTML: '' };
    g.document = { getElementById: () => grid };
    g.lang = 'en';
    g.STRINGS = {
      en: { teamClsLine: (p: any, v: any) => `${p} ${v}`, teamClsNone: '', teamsStatus: () => '' },
    };
    g.RIDERS = {
      teams: [
        { name: 'T', url: 'javascript:alert(1)', gcPos: 1, gcVal: '<b id=pwn2>x</b>', riders: [] },
      ],
      riderCount: 0,
      finishers: 0,
      teamCount: 1,
    };
    g.renderRiders();
    const row = g.resultRowHTML({
      pos: 1,
      rider: '<img src=x id=pwn>',
      team: 'T',
      nat: 'FR',
      val: '1h',
    });
    const doc = new JSDOM(`<table>${row}</table>${grid.innerHTML}`).window.document;
    expect(doc.getElementById('pwn')).toBeNull();
    expect(doc.getElementById('pwn2')).toBeNull();
    expect(doc.querySelector('.rname')!.textContent).toBe('<img src=x id=pwn>');
    expect(doc.querySelector('.team-clsline')!.textContent).toContain('<b id=pwn2>x</b>');
    expect(doc.querySelectorAll('a.team-link')).toHaveLength(0);
  });
});
