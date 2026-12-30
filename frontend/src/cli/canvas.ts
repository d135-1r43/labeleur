/**
 * The canvas and fonts the engine expects of a browser, for Node. Import this
 * before anything that draws: the renderer looks at the canvas as it loads.
 */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { setFamilyCss, TYPE_SYSTEMS } from '../engine/fonts';

const context = createCanvas(1, 1).getContext('2d');
Object.assign(globalThis, {
  document: {
    createElement(tag: string) {
      if (tag !== 'canvas') throw new Error(`No <${tag}> outside a browser`);
      return createCanvas(1, 1);
    },
  },
  CanvasRenderingContext2D: context.constructor,
});

const require = createRequire(import.meta.url);
const SUBSETS = ['latin', 'latin-ext'];

// One name per file: registered under one family, neighbouring weights replace each other.
const aliasOf = (family: string, weight: number, subset: string) => `${family} ${weight} ${subset}`;
const registered = new Set<string>();
for (const ts of TYPE_SYSTEMS)
  for (const { family, weight } of Object.values(ts.roles)) {
    const slug = family.toLowerCase().replaceAll(' ', '-');
    for (const subset of SUBSETS) {
      const alias = aliasOf(family, weight, subset);
      if (registered.has(alias)) continue;
      const file = join(dirname(require.resolve(`@fontsource/${slug}/package.json`)), 'files', `${slug}-${subset}-${weight}-normal.woff2`);
      if (!GlobalFonts.registerFromPath(file, alias)) throw new Error(`Font file missing: ${file}`);
      registered.add(alias);
    }
  }
setFamilyCss((f) => SUBSETS.map((subset) => `"${aliasOf(f.family, f.weight, subset)}"`).join(', '));
