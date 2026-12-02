// Helpers for tests that open a page in jsdom with the compiled search module.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';

type PageOptions = {
  missing?: string[];
  // Serve this object for every fetched file instead of the file on disk.
  json?: unknown;
};

export function openHtml(html: string, path: string, options: PageOptions = {}): JSDOM {
  const modulePath = resolve(process.cwd(), 'dist/search-box.js');
  if (!existsSync(modulePath)) throw new Error('dist/search-box.js is missing — run npm run build');
  const code = readFileSync(modulePath, 'utf8');
  const inlined = html.replace(
    '<script src="dist/search-box.js"></script>',
    () => `<script>${code}</script>`,
  );
  return new JSDOM(inlined, {
    url: `https://example.test/${path}`,
    runScripts: 'dangerously',
    beforeParse(window) {
      const fetched: string[] = [];
      (window as any).__fetched = fetched;
      (window as any).fetch = async (file: string) => {
        fetched.push(file);
        const full = resolve(process.cwd(), file);
        if ((options.missing || []).includes(file) || !existsSync(full)) {
          return { ok: false, status: 404, json: async () => ({}) };
        }
        if (options.json !== undefined)
          return { ok: true, status: 200, json: async () => options.json };
        const text = readFileSync(full, 'utf8');
        return { ok: true, status: 200, json: async () => JSON.parse(text) };
      };
    },
  });
}

export function openPage(file: string, search = '', options: PageOptions = {}): JSDOM {
  return openHtml(readFileSync(resolve(process.cwd(), file), 'utf8'), file + search, options);
}

export async function waitFor(check: () => boolean): Promise<void> {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('waitFor timed out');
}

export function typeInto(page: JSDOM, text: string): void {
  const { document, Event } = page.window;
  const input = document.querySelector('input[type=search]') as HTMLInputElement;
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}
