// Shared search box for riders, teams and bike brands. Compiles to a classic
// (non-module) script like race-page.ts: top-level declarations are globals
// that the pages' inline scripts and the tests use directly.

type SearchLang = 'fi' | 'en' | 'fr';
type SearchRace = { id: string; name: string; href: string };
type SearchRider = {
  key: string;
  keys: string[];
  name: string;
  nat: string;
  teams: string[];
  entries: { race: SearchRace; team: string; rider: any }[];
};
type SearchTeam = {
  key: string;
  name: string;
  search: string;
  entries: { race: SearchRace; team: any; teamCount: number }[];
};
type SearchBrand = { key: string; name: string; items: any[] };
type SearchIndex = {
  riders: SearchRider[];
  teams: SearchTeam[];
  brands: SearchBrand[];
  equipment: any[];
};

const SEARCH_RACES: SearchRace[] = [
  { id: 'giro', name: 'Giro d’Italia', href: '2026/giro.html' },
  { id: 'tdf', name: 'Tour de France', href: '2026/tdf.html' },
  { id: 'femmes', name: 'Tour de France Femmes', href: '2026/femmes.html' },
  { id: 'vuelta', name: 'Vuelta a España', href: '2026/vuelta.html' },
];

function normalize(value: unknown): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
// Race-specific sponsor names that belong to one season-long team.
const TEAM_ALIASES: Record<string, string> = { teampicnicpostnlraisin: 'teampicnicpostnl' };
// "LIDL - TREK", "LIDL-TREK" and "Lidl-Trek" are one team.
function teamKey(name: string): string {
  const key = normalize(name).replace(/ /g, '');
  return TEAM_ALIASES[key] || key;
}
// Start lists spell some riders differently between races ("Derek GEE" / "Derek JAMES GEE").
// Same rider: same nationality, a shared team, and every word of the shorter name in the longer one.
// The team check keeps apart namesakes such as the two Jefferson CEPEDAs (EF and Movistar).
function sameRider(
  a: { key: string; nat: string; teams: string[] },
  b: { key: string; nat: string; teams: string[] },
): boolean {
  if (a.nat !== b.nat || !a.teams.some((team) => b.teams.includes(team))) return false;
  const [short, long] = [a.key.split(' '), b.key.split(' ')].sort((x, y) => x.length - y.length);
  return short.length >= 2 && short.every((word) => long.includes(word));
}

let searchIndexPromise: Promise<SearchIndex> | null = null;
function loadSearchIndex(): Promise<SearchIndex> {
  if (searchIndexPromise) return searchIndexPromise;
  // Equipment is optional: search works without it.
  const equipmentFile = fetch('data/2026/team-equipment.json')
    .then((response) => (response.ok ? response.json() : { teams: [] }))
    .catch(() => ({ teams: [] }));
  searchIndexPromise = Promise.all([
    equipmentFile,
    ...SEARCH_RACES.map(async (race) => {
      const response = await fetch(`data/2026/${race.id}2026-riders.json`);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return { race, data: await response.json() };
    }),
  ])
    .then(([kit, ...files]) => {
      const equipment: any[] = kit.teams || [];

      const people = new Map<
        string,
        { key: string; name: string; nat: string; teams: string[]; entries: SearchRider['entries'] }
      >();
      files.forEach(({ race, data }) => {
        (data.teams || []).forEach((team: any) => {
          (team.riders || []).forEach((rider: any) => {
            const key = normalize(rider.name);
            const identity = `${key}|${rider.nat || ''}`;
            if (!people.has(identity))
              people.set(identity, {
                key,
                name: rider.name,
                nat: rider.nat || '',
                teams: [],
                entries: [],
              });
            const person = people.get(identity)!;
            person.entries.push({ race, team: team.name, rider });
            person.teams.push(teamKey(team.name));
          });
        });
      });
      const merged: SearchRider[] = [];
      people.forEach((person) => {
        const same = merged.find((other) => sameRider(other, person));
        if (!same) {
          merged.push({ ...person, keys: [person.key] });
          return;
        }
        same.keys.push(person.key);
        same.teams.push(...person.teams);
        same.entries.push(...person.entries);
        same.entries.sort((a, b) => SEARCH_RACES.indexOf(a.race) - SEARCH_RACES.indexOf(b.race));
        // Show the fuller spelling.
        if (person.key.split(' ').length > same.key.split(' ').length)
          Object.assign(same, { key: person.key, name: person.name });
      });
      const riders = merged.sort((a, b) => a.name.localeCompare(b.name));

      const byKey = new Map<string, SearchTeam>();
      files.forEach(({ race, data }) => {
        (data.teams || []).forEach((team: any) => {
          const key = teamKey(team.name);
          // Keep the most recent race's spelling of the name; races are listed in season order.
          if (!byKey.has(key)) byKey.set(key, { key, name: team.name, search: '', entries: [] });
          const known = byKey.get(key)!;
          known.name = team.name;
          known.search = normalize(known.name);
          known.entries.push({ race, team, teamCount: data.teamCount || data.teams.length });
        });
      });
      const teams = [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));

      const byBrand = new Map<string, SearchBrand>();
      equipment.forEach((item) => {
        const key = normalize(item.bike);
        if (!key) return;
        if (!byBrand.has(key)) byBrand.set(key, { key, name: item.bike, items: [] });
        byBrand.get(key)!.items.push(item);
      });
      const brands = [...byBrand.values()].sort((a, b) => a.name.localeCompare(b.name));

      return { riders, teams, brands, equipment };
    })
    .catch((error) => {
      searchIndexPromise = null; // let a later focus or input retry
      throw error;
    });
  return searchIndexPromise;
}

const SEARCH_STRINGS = {
  en: {
    label: 'Rider, team or bike brand',
    placeholder: 'Type a name',
    button: 'Search',
    ready: 'Type at least two characters.',
    loading: 'Loading search…',
    noMatch: 'Nothing found. Try another name.',
    choose: 'Choose from the matches below.',
    loadError: 'Could not load search data.',
    riders: 'Riders',
    teams: 'Teams',
    brands: 'Bike brands',
    teamCount: (n: number) => `${n} ${n === 1 ? 'team' : 'teams'}`,
    suggestions: 'Suggestions',
  },
  fi: {
    label: 'Ajaja, joukkue tai pyörämerkki',
    placeholder: 'Kirjoita nimi',
    button: 'Hae',
    ready: 'Kirjoita vähintään kaksi merkkiä.',
    loading: 'Ladataan hakua…',
    noMatch: 'Ei osumia. Kokeile toista nimeä.',
    choose: 'Valitse alla olevista osumista.',
    loadError: 'Hakutietojen lataaminen epäonnistui.',
    riders: 'Ajajat',
    teams: 'Joukkueet',
    brands: 'Pyörämerkit',
    teamCount: (n: number) => `${n} ${n === 1 ? 'joukkue' : 'joukkuetta'}`,
    suggestions: 'Ehdotukset',
  },
  fr: {
    label: 'Coureur, équipe ou marque de vélo',
    placeholder: 'Saisissez un nom',
    button: 'Rechercher',
    ready: 'Saisissez au moins deux caractères.',
    loading: 'Chargement de la recherche…',
    noMatch: 'Aucun résultat. Essayez un autre nom.',
    choose: 'Choisissez parmi les résultats ci-dessous.',
    loadError: 'Impossible de charger les données de recherche.',
    riders: 'Coureurs',
    teams: 'Équipes',
    brands: 'Marques de vélo',
    teamCount: (n: number) => `${n} ${n === 1 ? 'équipe' : 'équipes'}`,
    suggestions: 'Suggestions',
  },
};

function mountSearchBox(
  root: HTMLElement,
  options: { lang: SearchLang; lazy?: boolean; onInput?: () => void },
): { setLang(lang: SearchLang): void; show(query: string): void; close(): void } {
  const form = root.querySelector('form')!;
  const label = root.querySelector('label')!;
  const input = root.querySelector<HTMLInputElement>('input[type=search]')!;
  const button = root.querySelector<HTMLButtonElement>('button[type=submit]')!;
  const list = root.querySelector<HTMLUListElement>('ul.suggestions')!;
  const status = root.querySelector<HTMLElement>('.search-status')!;
  let lang = options.lang;
  let index: SearchIndex | null = null;
  let failed = false;
  let started = !options.lazy; // loading has begun
  let closed = false; // the page shows a result: keep the list and status empty until the next input
  const str = () => SEARCH_STRINGS[lang];

  function load(): Promise<void> {
    started = true;
    failed = false; // a retry after a failed load starts clean
    return loadSearchIndex()
      .then((loaded) => {
        index = loaded;
        input.disabled = false;
        button.disabled = false;
      })
      .catch(() => {
        failed = true;
      })
      .then(render);
  }

  function find(query: string) {
    const needle = normalize(query);
    if (!index || needle.length < 2) return null;
    const compact = needle.replace(/ /g, '');
    return {
      riders: index.riders.filter((rider) => rider.keys.some((k) => k.includes(needle))),
      teams: index.teams.filter(
        (team) => team.search.includes(needle) || team.key.includes(compact),
      ),
      brands: index.brands.filter((brand) => brand.key.includes(needle)),
    };
  }

  function render() {
    label.textContent = str().label;
    input.placeholder = str().placeholder;
    button.textContent = str().button;
    list.setAttribute('aria-label', str().suggestions);
    list.replaceChildren();
    list.hidden = true;
    if (closed) {
      status.textContent = '';
      return;
    }
    if (failed) {
      status.textContent = str().loadError;
      return;
    }
    if (!index) {
      status.textContent = started ? str().loading : str().ready;
      return;
    }
    const found = find(input.value);
    if (!found) {
      status.textContent = str().ready;
      return;
    }
    const groups: [string, string, { href: string; text: string; count?: string }[]][] = [
      [
        str().riders,
        'rider',
        found.riders
          .slice(0, 5)
          .map((r) => ({ href: 'riders.html?q=' + encodeURIComponent(r.name), text: r.name })),
      ],
      [
        str().teams,
        'team',
        found.teams
          .slice(0, 5)
          .map((t) => ({ href: 'teams.html?q=' + encodeURIComponent(t.name), text: t.name })),
      ],
      [
        str().brands,
        'brand',
        found.brands.slice(0, 5).map((b) => ({
          href: 'teams.html?brand=' + encodeURIComponent(b.name),
          text: b.name,
          count: str().teamCount(b.items.length),
        })),
      ],
    ];
    const shown = groups.filter((group) => group[2].length);
    if (!shown.length) {
      status.textContent = str().noMatch;
      return;
    }
    shown.forEach(([heading, kind, links]) => {
      const head = document.createElement('li');
      head.className = 'suggestion-group';
      head.setAttribute('role', 'presentation');
      head.textContent = heading;
      list.append(head);
      links.forEach((link) => {
        const item = document.createElement('li');
        const a = document.createElement('a');
        a.className = 'suggestion';
        a.dataset.kind = kind;
        a.href = link.href;
        a.textContent = link.text;
        if (link.count) {
          const count = document.createElement('span');
          count.className = 'suggestion-count';
          count.textContent = link.count;
          a.append(' ', count);
        }
        item.append(a);
        list.append(item);
      });
    });
    list.hidden = false;
    status.textContent = str().choose;
  }

  function submit() {
    render();
    const found = find(input.value);
    const needle = normalize(input.value);
    if (found && index) {
      const exact = [
        ...found.riders
          .filter((r) => r.keys.includes(needle))
          .map((r) => 'riders.html?q=' + encodeURIComponent(r.name)),
        ...found.teams
          .filter((t) => t.key === teamKey(input.value))
          .map((t) => 'teams.html?q=' + encodeURIComponent(t.name)),
        ...found.brands
          .filter((b) => b.key === needle)
          .map((b) => 'teams.html?brand=' + encodeURIComponent(b.name)),
      ];
      const links = list.querySelectorAll<HTMLAnchorElement>('a.suggestion');
      const href =
        exact.length === 1 ? exact[0] : links.length === 1 ? links[0].getAttribute('href') : null;
      if (href) {
        // The exact match may be beyond the display cap, so click a link built for it.
        const a = document.createElement('a');
        a.href = href;
        root.append(a); // attached so the click bubbles like a real link click
        a.click();
        a.remove();
        return;
      }
    }
    render();
  }

  if (options.lazy) {
    const start = () => {
      void load();
    };
    input.addEventListener('focus', start, { once: true });
    input.addEventListener('input', start, { once: true });
  } else {
    input.disabled = true;
    button.disabled = true;
    void load();
  }
  input.addEventListener('input', () => {
    closed = false;
    options.onInput?.();
    render();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    // A lazy box may not have loaded yet.
    if (index) submit();
    else void load().then(submit);
  });
  render();

  return {
    setLang(next) {
      lang = next;
      render();
    },
    show(query) {
      closed = false;
      input.value = query;
      void load();
    },
    close() {
      closed = true;
      render();
    },
  };
}
