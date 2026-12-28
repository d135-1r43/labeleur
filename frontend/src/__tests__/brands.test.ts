import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Brand } from '../api/types';
import { useDb } from '../db/store';
import { brandOf, useStore } from '../state/store';

const brand = (id: string, isDefault = false): Brand => ({ id, name: id, address: { country: 'DE' }, default: isDefault });
const me = brand('me', true);
const band = brand('band');

describe('brand identities', () => {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => new Response(init?.method === 'DELETE' ? null : '{}', { status: init?.method === 'DELETE' ? 204 : 200 }));
  const saved = () => fetchMock.mock.calls.filter(([, i]) => i?.method === 'PUT').map(([url, i]) => ({ url, ...JSON.parse(i!.body as string) }));

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockClear();
    useStore.setState({ kindId: 'text', brands: [me, band], brandFilter: null });
    useDb.setState((s) => ({ collections: { ...s.collections, signs: ['a', 'b', 'c'].map((id) => ({ id, title: id, subtitle: '', brandId: 'me' })) } }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('prints a record as its own brand, or as the default', () => {
    expect(brandOf([me, band], { id: 'x', brandId: 'band' })).toBe(band);
    expect(brandOf([band, me], { id: 'x', brandId: 'gone' })).toBe(me);
    expect(brandOf([band, me])).toBe(me);
    expect(brandOf([])).toBeUndefined();
  });

  it('assigns a brand to a batch and saves only what changed', async () => {
    useStore.getState().assignBrand(['a'], 'band');
    useStore.getState().assignBrand(['a', 'b'], 'band');
    expect(useDb.getState().collections.signs.map((r) => r.brandId)).toEqual(['band', 'band', 'me']);
    await vi.runAllTimersAsync();
    expect(saved().map((s) => [s.url, s.brandId])).toEqual([
      ['/api/records/signs/a', 'band'],
      ['/api/records/signs/b', 'band'],
    ]);
  });

  it('moves the records of a removed brand to the default, unsaved edits included', async () => {
    useStore.getState().assignBrand(['a'], 'band');
    await useStore.getState().removeBrand('band');
    expect(useStore.getState().brands).toEqual([me]);
    expect(useDb.getState().collections.signs.map((r) => r.brandId)).toEqual(['me', 'me', 'me']);
    await vi.runAllTimersAsync();
    expect(saved().map((s) => s.brandId)).toEqual(['me']);
  });

  it('gives a new record the brand the list is filtered by, else the default', () => {
    const newest = () => useDb.getState().collections.signs.at(-1)?.brandId;
    useStore.getState().createRecord();
    expect(newest()).toBe('me');
    useStore.getState().set('brandFilter', 'band');
    useStore.getState().createRecord();
    expect(newest()).toBe('band');
  });

  it('drops the filter when its brand is removed', async () => {
    useStore.getState().set('brandFilter', 'band');
    await useStore.getState().removeBrand('band');
    expect(useStore.getState().brandFilter).toBeNull();
  });

  it('saves edits to two brands made in quick succession', async () => {
    useStore.getState().editBrand('me', { name: 'Me' });
    useStore.getState().editBrand('band', { name: 'The Band' });
    await vi.runAllTimersAsync();
    expect(saved().map((s) => s.name)).toEqual(['Me', 'The Band']);
  });
});
