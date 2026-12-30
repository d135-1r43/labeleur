import { describe, expect, it } from 'vitest';
import { makeFrame } from '../engine/frame';
import { MEDIA, mediaById } from '../engine/media';
import { KINDS } from '../kinds';

describe('media', () => {
  it('lists every roll once, and every suggested roll exists', () => {
    const ids = MEDIA.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const kind of KINDS) for (const id of kind.media) expect(ids).toContain(id);
  });

  // Dot counts from Brother's raster command reference, QL-800 series.
  it.each([
    ['DK-22214', 12, 'continuous', 106],
    ['DK-11219', 12, 'round', 94],
    ['DK-11218', 24, 'round', 236],
  ])('%s is %i mm %s with %i printable dots', (id, widthMm, shape, printableAcross) => {
    expect(mediaById(id)).toMatchObject({ id, widthMm, shape, printableAcross });
  });

  it('frames 12 mm tape inside its physical width', () => {
    const f = makeFrame({ media: mediaById('DK-22214'), readAlong: true, lengthMm: 60 });
    expect(f.hDots).toBe(106);
    expect(f.physH).toBe(12);
    expect(f.offY).toBeCloseTo(1.51, 2);
  });
});
