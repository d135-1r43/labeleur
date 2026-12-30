import { describe, expect, it } from 'vitest';
import type { InventoryItem } from '../db/types';
import type { Measurer } from '../engine/fonts';
import { typeSystemById } from '../engine/fonts';
import { makeFrame } from '../engine/frame';
import { mediaById } from '../engine/media';
import { assetKind, printedAttributes } from '../kinds/asset/kind';
import { DOTS_PER_MM, dotsToMm } from '../engine/units';

// Monospaced fake: every glyph is 0.5 em.
const m: Measurer = {
  width: (t) => [...t].length * 0.5,
  metrics: () => ({ cap: 0.7, xHeight: 0.5, ascent: 0.9, descent: 0.25 }),
  ink: (t) => ({ left: 0, right: [...t].length * 0.5 }),
};

const item = { id: 'i1', assetTag: 'DRV-001', name: 'Backup Samples', category: 'Drives', serial: 'WX12345', location: 'Office PAF', uri: 'https://inv.example/1' } as InventoryItem;

function texts(mediaId: string, readAlong: boolean, lengthMm = 0) {
  const env = {
    m,
    frame: makeFrame({ media: mediaById(mediaId), readAlong, lengthMm }),
    ts: typeSystemById('plex'),
    locale: 'en' as const,
    org: { name: 'Acme', address: {} } as never,
    now: new Date(),
    appUrl: 'https://labeleur.test',
  };
  const { ops } = assetKind.layout(item, assetKind.defaultOptions, env);
  return ops.flatMap((op) => ('text' in op ? [op.text] : [])).join(' ');
}

describe('asset tag layout', () => {
  it('prints name, details and ownership beside the code on a 62 × 45 mm cut', () => {
    const t = texts('DK-22205', false, 45);
    expect(t).toContain('001');
    expect(t).toContain('S/N WX12345');
    expect(t).toMatch(/Backup/);
    expect(t).toMatch(/property of acme/i);
  });

  it('keeps the code phone-sized instead of filling the label', () => {
    const env = {
      m,
      frame: makeFrame({ media: mediaById('DK-22205'), readAlong: false, lengthMm: 45 }),
      ts: typeSystemById('plex'),
      locale: 'en' as const,
      org: { name: 'Acme', address: {} } as never,
      now: new Date(),
      appUrl: 'https://labeleur.test',
    };
    const code = assetKind.layout(item, assetKind.defaultOptions, env).ops.find((op) => op.t === 'matrix');
    expect(code && code.t === 'matrix' && code.moduleDots).toBe(5);
  });

  it('puts the code top left and runs the tag across the label beneath it', () => {
    const env = {
      m,
      frame: makeFrame({ media: mediaById('DK-22205'), readAlong: false, lengthMm: 45 }),
      ts: typeSystemById('plex'),
      locale: 'en' as const,
      org: { name: 'Acme', address: {} } as never,
      now: new Date(),
      appUrl: 'https://labeleur.test',
    };
    const { ops } = assetKind.layout(item, assetKind.defaultOptions, env);
    const code = ops.find((op) => op.t === 'matrix');
    if (code?.t !== 'matrix') throw new Error('no code');
    const codeRight = dotsToMm(code.xDots + code.cols * code.moduleDots, DOTS_PER_MM);
    const codeBottom = dotsToMm(code.yDots + code.rows * code.moduleDots, DOTS_PER_MM);
    expect(dotsToMm(code.yDots, DOTS_PER_MM)).toBeLessThan(4);
    const tag = ops.find((op) => 'text' in op && op.text === 'DRV-');
    expect(tag && 'x' in tag && tag.x).toBeLessThan(codeRight);
    expect(tag && 'y' in tag && tag.y).toBeGreaterThan(codeBottom);
  });

  it('keeps small square labels to code and tag', () => {
    const t = texts('DK-11221', false);
    expect(t).toContain('001');
    expect(t).not.toMatch(/Backup|S\/N/);
  });
});

describe('asset attributes', () => {
  const jacket = { ...item, attributes: [{ key: 'Size', value: 'L' }, { key: 'Colour', value: 'Navy' }, { key: 'Fabric', value: '' }] } as InventoryItem;
  const layoutText = (attributes: string[]) => {
    const env = {
      m,
      frame: makeFrame({ media: mediaById('DK-22205'), readAlong: false, lengthMm: 45 }),
      ts: typeSystemById('plex'),
      locale: 'en' as const,
      org: { name: 'Acme', address: {} } as never,
      now: new Date(),
      appUrl: 'https://labeleur.test',
    };
    return assetKind.layout(jacket, { ...assetKind.defaultOptions, attributes }, env).ops.flatMap((op) => ('text' in op ? [op.text] : [])).join(' | ');
  };

  it('prints only the chosen keys, matching them regardless of case', () => {
    expect(printedAttributes(jacket, { ...assetKind.defaultOptions, attributes: ['colour'] })).toEqual([{ key: 'Colour', value: 'Navy' }]);
    expect(layoutText(['size', 'Colour'])).toContain('Size: L  ·  Colour: Navy');
    expect(layoutText([])).not.toContain('Size');
  });

  it('skips attributes without a value', () => {
    expect(printedAttributes(jacket, { ...assetKind.defaultOptions, attributes: ['Fabric'] })).toEqual([]);
  });
});

describe('asset name', () => {
  it('keeps the name when attributes, details and a long ownership line compete for room', () => {
    const env = {
      m,
      frame: makeFrame({ media: mediaById('DK-22205'), readAlong: false, lengthMm: 45 }),
      ts: typeSystemById('plex'),
      locale: 'de' as const,
      org: { name: 'Nordlicht Manufaktur GmbH', address: {}, logo: { w: 200, h: 60, ink: new Float32Array(200 * 60).fill(1) } } as never,
      now: new Date(),
      appUrl: 'https://labeleur.test',
    };
    const rec = { ...item, attributes: [{ key: 'Size', value: 'L' }] } as InventoryItem;
    const { ops, issues } = assetKind.layout(rec, { ...assetKind.defaultOptions, attributes: ['Size'] }, env);
    expect(ops.flatMap((op) => ('text' in op ? [op.text] : [])).join(' ')).toMatch(/Backup/);
    expect(issues.map((i) => i.id)).not.toContain('asset-name');
  });
});

describe.each(['TZe-231', 'TZe-251'])('asset tag on narrow tape (%s)', (mediaId) => {
  const strip = (lengthMm: number, uri = 'https://labeleur.com/r/inventory/0b8f6c1e-6f0e-4d43-9d6e-0a4a3a1b2c3d') => {
    const frame = makeFrame({ media: mediaById(mediaId), readAlong: true, lengthMm });
    const env = { m, frame, ts: typeSystemById('plex'), locale: 'en' as const, org: { name: 'Acme', address: {} } as never, now: new Date(), appUrl: 'https://labeleur.test' };
    return { frame, ...assetKind.layout({ ...item, uri }, assetKind.defaultOptions, env) };
  };
  // From the length the command line starts with.
  const natural = strip(80).preferredLengthMm!;

  it.each(['https://inv.example/1', undefined])('fills the height with a QR code of 2-dot modules or more (%s)', (uri) => {
    const { ops, issues, frame } = strip(natural, uri);
    const code = ops.find((op) => op.t === 'matrix');
    if (code?.t !== 'matrix') throw new Error('no code');
    expect(code.moduleDots).toBeGreaterThanOrEqual(2);
    expect(code.rows * code.moduleDots).toBeGreaterThan(frame.hDots * 0.8);
    expect(code.yDots + code.rows * code.moduleDots).toBeLessThanOrEqual(frame.hDots);
    expect(issues.filter((i) => i.severity !== 'info')).toEqual([]);
  });

  it('stacks name over serial and sets the tag beside them at full height', () => {
    const { ops, frame } = strip(natural);
    const t = (s: string) => {
      const op = ops.find((x) => x.t === 'text' && x.text.includes(s));
      if (op?.t !== 'text') throw new Error(`no ${s}`);
      return op;
    };
    const [name, serial, tag] = [t('Backup'), t('S/N'), t('DRV-001')];
    expect(name.x).toBeCloseTo(serial.x, 1);
    expect(name.y).toBeLessThan(serial.y);
    expect(tag.x).toBeGreaterThan(serial.x + serial.text.length * 0.5 * serial.sizeMm);
    expect(tag.sizeMm * 0.7).toBeGreaterThan(frame.hMm * 0.9);
    expect(tag.x + tag.text.length * (0.5 + tag.tracking) * tag.sizeMm).toBeLessThanOrEqual(frame.wMm + 0.01);
  });

  it('shrinks the tag when the label is cut shorter', () => {
    const size = (mm: number) => strip(mm).ops.flatMap((op) => (op.t === 'text' && op.text === 'DRV-001' ? [op.sizeMm] : []))[0];
    expect(size(natural - 15)).toBeLessThan(size(natural));
  });
});
