import { describe, expect, it } from 'vitest';
import { LEGAL, legalPageAt } from '../legal';

describe('legal pages', () => {
  it('are found at their paths', () => {
    expect(legalPageAt('/impressum', 'labeleur.com')).toBe('imprint');
    expect(legalPageAt('/datenschutz/', 'labeleur.com')).toBe('privacy');
    expect(legalPageAt('/', 'labeleur.com')).toBeUndefined();
  });

  it('name the operator of labeleur.com, so other installations have none', () => {
    expect(legalPageAt('/impressum', 'labels.example.com')).toBeUndefined();
    expect(legalPageAt('/datenschutz', 'labels.example.com')).toBeUndefined();
  });

  it('say the same in both languages', () => {
    const shape = (t: (typeof LEGAL)['privacy']['de']) => t.sections.map((s) => [s.text.length, s.list?.length ?? 0]);
    for (const page of [LEGAL.imprint, LEGAL.privacy]) expect(shape(page.en)).toEqual(shape(page.de));
  });
});
