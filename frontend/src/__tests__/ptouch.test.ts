import { describe, expect, it } from 'vitest';
import { parseLink } from '../cli/link';
import { placeCode } from '../engine/barcode';
import type { DrawOp } from '../engine/display';
import { makeFrame, snapBaselines } from '../engine/frame';
import { mediaById } from '../engine/media';

const frameOf = (id: string) => makeFrame({ media: mediaById(id), readAlong: true, lengthMm: 80 });
const text = (y: number): DrawOp => ({ t: 'text', x: 0, y, text: 'x', font: { family: 'x', weight: 400 }, sizeMm: 3, tracking: 0, ink: 'black' });

describe('P-touch tape', () => {
  // Printable dots of the PT-E560BT's 128-dot head.
  it.each([
    ['TZe-231', 12, 70],
    ['TZe-251', 24, 128],
  ])('%s is %i mm wide with %i printable dots at 180 dpi', (id, mm, dots) => {
    const f = frameOf(id);
    expect(f.physH).toBe(mm);
    expect(f.hDots).toBe(dots);
    expect(f.dotsPerMm).toBeCloseTo(180 / 25.4, 6);
    expect(f.hMm).toBeLessThan(mm);
    expect(f.wDots).toBe(Math.round((80 - 4) * f.dotsPerMm));
  });

  it('puts codes and baselines on its own dot grid', () => {
    const f = frameOf('TZe-251');
    const { op, moduleMm } = placeCode('qr', 'https://labeleur.test/r/inventory/i1', { x: 1, y: 1, w: 16, h: 16 }, f);
    expect(moduleMm).toBeCloseTo(op!.moduleDots / f.dotsPerMm, 6);
    expect(op!.yDots + op!.rows * op!.moduleDots).toBeLessThanOrEqual(f.hDots);
    const [t] = snapBaselines([text(5.03)], f);
    const dots = 't' in t && t.t === 'text' ? t.y * f.dotsPerMm : NaN;
    expect(dots).toBeCloseTo(Math.round(dots), 6);
  });

  it('leaves QL baselines alone', () => {
    const ops = [text(5.03)];
    expect(snapBaselines(ops, frameOf('DK-22205'))).toBe(ops);
  });
});

describe('record links', () => {
  it('reads origin, collection and id', () => {
    expect(parseLink('https://labeleur.com/r/signs/a%20b')).toEqual({ origin: 'https://labeleur.com', entity: 'signs', id: 'a b' });
    expect(parseLink('http://localhost:8080/r/boxes/b1').entity).toBe('boxes');
  });
  it.each(['http://labeleur.com/r/signs/t1', 'https://labeleur.com/r/nothing/t1', 'https://labeleur.com/'])('refuses %s', (link) => {
    expect(() => parseLink(link)).toThrow();
  });
});
