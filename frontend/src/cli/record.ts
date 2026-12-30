/**
 * Fetches a Labeleur record and sets it as a label image, for cli/label:
 *
 *   node record.mjs URL --tape 12 --out label.png [--length MM] [--option key=value] [--force]
 *   node record.mjs URL --check
 *
 * The API key comes on stdin, so it shows in no process list.
 */
import { writeFileSync } from 'node:fs';
import { text } from 'node:stream/consumers';
import { parseArgs } from 'node:util';
import { loadImage } from '@napi-rs/canvas';
import type { Brand } from '../api/types';
import type { DbRecord } from '../db/types';
import { inkOf } from '../engine/bitmap';
import { brandOf } from '../state/brandOf';
import { parseLink } from './link';
import { setRecord } from './set';

const TIMEOUT_MS = 15_000;

function client(origin: string, key: string) {
  return async (path: string) => {
    const res = await fetch(`${origin}/api${path}`, {
      headers: { Authorization: `Bearer ${key}` },
      // A redirect could carry the key elsewhere.
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch((e: Error) => {
      throw new Error(`${origin} ist nicht erreichbar (${(e.cause as Error)?.message ?? e.message}).`);
    });
    if (res.status === 401) throw new Error(`${origin} kennt den API-Key nicht. Neu hinterlegen: label --login ${origin}`);
    if (!res.ok) throw new Error(`${origin}/api${path} antwortet mit ${res.status}.`);
    return res;
  };
}

async function main() {
  const { values: v, positionals } = parseArgs({
    allowPositionals: true,
    options: { tape: { type: 'string' }, out: { type: 'string' }, length: { type: 'string' }, option: { type: 'string', multiple: true }, force: { type: 'boolean' }, check: { type: 'boolean' } },
  });
  const key = (await text(process.stdin)).trim();
  if (v.check) {
    await client(new URL(positionals[0]).origin, key)('/me');
    return;
  }
  const link = parseLink(positionals[0]);
  const get = client(link.origin, key);
  const [records, brands] = await Promise.all([get(`/records/${link.entity}`).then((r) => r.json() as Promise<DbRecord[]>), get('/brands').then((r) => r.json() as Promise<Brand[]>)]);
  const rec = records.find((r) => r.id === link.id);
  if (!rec) throw new Error('Diesen Datensatz gibt es nicht, oder er gehört zu einem anderen Konto.');
  const brand = { ...brandOf(brands, rec)! };
  if (brand.logoUpdatedAt) {
    const img = await loadImage(Buffer.from(await (await get(`/brands/${encodeURIComponent(brand.id)}/logo`)).arrayBuffer()));
    brand.logo = inkOf(img as unknown as CanvasImageSource, img.width, img.height);
  }
  const options = Object.fromEntries((v.option ?? []).map((o) => [o.slice(0, o.indexOf('=')), parseValue(o.slice(o.indexOf('=') + 1))]));
  const label = setRecord(link, rec, brand, { tapeMm: Number(v.tape), lengthMm: v.length ? Number(v.length) : undefined, options });
  console.error(`${label.title}: ${label.lengthMm} mm auf ${v.tape}-mm-Band`);
  for (const i of label.issues) console.error(`${i.severity === 'error' ? 'Fehler' : 'Hinweis'}: ${i.message}${i.detail ? ` (${i.detail})` : ''}`);
  // The picture is written either way, so a preview can show what is wrong.
  writeFileSync(v.out!, label.png);
  if (!v.force && label.issues.some((i) => i.severity === 'error')) process.exitCode = 2;
}

/** `true` and `false` as such, everything else as text. */
function parseValue(s: string): unknown {
  return s === 'true' ? true : s === 'false' ? false : s;
}

main().catch((e: Error) => {
  console.error(e.message);
  process.exitCode = 1;
});
