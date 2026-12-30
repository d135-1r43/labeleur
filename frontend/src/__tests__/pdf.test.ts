import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TextOp } from '../engine/display';
import { FONT_FILES } from '../engine/fontFiles';
import type { Frame } from '../engine/frame';
import { vectorPdf } from '../engine/pdf';

/** The bundled font files as data URLs, by the path Vite gives them. */
const files = import.meta.glob<string>('/node_modules/@fontsource/*/files/*-latin*-normal.woff2', { query: '?inline', import: 'default' });

const frame = { shape: 'rect', dotsPerMm: 300 / 25.4, wMm: 60, hMm: 30, physW: 62, physH: 32, offX: 1, offY: 1 } as unknown as Frame;

const text = (family: string, weight: number, s: string): TextOp => ({ t: 'text', x: 0, y: 10, text: s, font: { family, weight }, sizeMm: 4, tracking: 0, ink: 'black' });

describe('vector PDF', () => {
  beforeEach(() => {
    const load = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string) => {
      if (!files[url]) throw new Error(`${url} is not a bundled font file`);
      return load(await files[url]());
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  // The first text needs the Latin file, the last letters the Latin Extended one.
  it.each(Object.keys(FONT_FILES))('draws %s as outlines', async (key) => {
    const [family, weight] = key.split('|');
    const size = async (s: string) => (await vectorPdf([{ title: s, ops: [text(family, Number(weight), s)], frame }], 1, 'Test')).length;
    const blank = await size(' ');
    const latin = await size('Büro 0123, office & Größe');
    expect(latin).toBeGreaterThan(blank + 500);
    expect(await size('Büro 0123, office & Größe Łódź Šč')).toBeGreaterThan(latin + 100);
  });
});
