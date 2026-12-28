import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { accountApi, brandsApi, httpApi, settingsApi, tapePresetsApi, type Me, type TapePreset } from '../api/http';
import type { Brand, LabeleurApi, PdfMode, PrintJob, Printer } from '../api/types';
import { decodeBitmap } from '../engine/bitmap';
import { landscapeReadAlong } from '../engine/frame';
import { mediaById } from '../engine/media';
import type { TypeLocale } from '../engine/typeset';
import { defaultEntityPrefs, entityById, type EntityId, type EntityPrefs } from '../db/entities';
import { useDb } from '../db/store';
import { KINDS, kindById } from '../kinds';
import type { KindId, Rec } from '../kinds/types';

export const api: LabeleurApi = httpApi;

const SETTINGS_SAVE_DELAY_MS = 500;
const settingsTimers = new Map<EntityId, ReturnType<typeof setTimeout>>();
const brandTimers = new Map<string, ReturnType<typeof setTimeout>>();

export interface KindState {
  mediaId: string;
  readAlong: boolean;
  lengthMm: number;
  typeSystemId: string;
  options: Record<string, unknown>;
  /** The batch, in print order. */
  selection: string[];
  activeId: string | null;
}

export type ViewMode = 'vector' | 'dots';

interface Store {
  kindId: KindId;
  kinds: Record<KindId, KindState>;
  locale: TypeLocale;
  printerId: string;
  copies: number;
  /** How print jobs become PDFs. */
  pdfMode: PdfMode;
  view: ViewMode;
  guides: boolean;
  loupe: boolean;
  zoom: number | 'fit';

  /** Which entities are switched on, and where each one's leading records live. */
  entities: Record<EntityId, EntityPrefs>;
  /** The signed-in user. */
  me: Me | null;
  /** Why the app could not start, if it could not. */
  bootError: string | null;
  prefsOpen: boolean;

  /** The account's brand identities, in the order they were added. Empty until loaded; then there is always a default. */
  brands: Brand[];
  /** The list shows only records of this brand; null shows all. Holds across label types. */
  brandFilter: string | null;
  /** The last change to a brand that was not saved, until the next one is. */
  brandError: string | null;
  /** Cut lengths and directions kept for continuous tape, shortest first. */
  tapePresets: TapePreset[];
  printers: Printer[];
  jobs: PrintJob[];

  setKind(id: KindId): void;
  patchKind(patch: Partial<KindState>): void;
  setOption(key: string, value: unknown): void;
  setMedia(mediaId: string): void;
  setActive(id: string): void;
  toggleSelected(id: string): void;
  setSelection(ids: string[]): void;
  saveRecord(rec: Rec): void;
  createRecord(): void;
  deleteRecords(ids: string[]): void;
  setEntity(id: EntityId, patch: Partial<EntityPrefs>): void;
  /** Keep the current label's cut length and direction as a preset. */
  keepTapePreset(): Promise<void>;
  forgetTapePreset(id: string): Promise<void>;
  set<K extends keyof Store>(key: K, value: Store[K]): void;
  boot(): Promise<void>;
  /** Change a brand's name or address; saved shortly after the typing stops. */
  editBrand(id: string, patch: Partial<Pick<Brand, 'name' | 'address'>>): void;
  /** A new, unnamed brand. */
  createBrand(): Promise<Brand>;
  makeDefaultBrand(id: string): Promise<void>;
  /** Remove a brand; its records go to the default one. */
  removeBrand(id: string): Promise<void>;
  /** Upload a brand's logo, or remove it with null. */
  setLogo(id: string, file: File | null): Promise<void>;
  /** Print these records of the current label type as another brand. */
  assignBrand(recordIds: string[], brandId: string): void;
  refreshPrinters(): Promise<void>;
  upsertJob(job: PrintJob): void;
}

export const initialKinds = Object.fromEntries(
  KINDS.map((k) => {
    const media = mediaById(k.defaultMedia);
    return [
      k.id,
      {
        mediaId: k.defaultMedia,
        readAlong: landscapeReadAlong(media),
        lengthMm: 80,
        typeSystemId: k.defaultTypeSystem,
        options: { ...k.defaultOptions },
        selection: [],
        activeId: null,
      } satisfies KindState,
    ];
  }),
) as unknown as Record<KindId, KindState>;

export const useStore = create<Store>()(
  persist(
    (set, get) => {
      const patchCurrent = (fn: (k: KindState) => Partial<KindState>) =>
        set((s) => ({ kinds: { ...s.kinds, [s.kindId]: { ...s.kinds[s.kindId], ...fn(s.kinds[s.kindId]) } } }));
      const patchBrand = (id: string, patch: Partial<Brand>) => set((s) => ({ brands: s.brands.map((b) => (b.id === id ? { ...b, ...patch } : b)) }));
      return {
        kindId: 'address',
        kinds: initialKinds,
        locale: 'de',
        printerId: 'p-office',
        copies: 1,
        pdfMode: 'raster',
        view: 'vector',
        guides: true,
        loupe: true,
        zoom: 'fit',
        entities: defaultEntityPrefs(),
        bootError: null,
        me: null,
        prefsOpen: false,
        brands: [],
        brandFilter: null,
        brandError: null,
        tapePresets: [],
        printers: [],
        jobs: [],

        setKind(id) {
          set({ kindId: id });
          ensureActive(id);
        },
        patchKind(patch) {
          patchCurrent(() => patch);
        },
        setOption(key, value) {
          patchCurrent((k) => ({ options: { ...k.options, [key]: value } }));
        },
        setMedia(mediaId) {
          const media = mediaById(mediaId);
          patchCurrent(() => ({ mediaId, readAlong: landscapeReadAlong(media) }));
        },
        setActive(id) {
          patchCurrent((k) => ({ activeId: id, selection: k.selection.includes(id) ? k.selection : [...k.selection, id] }));
        },
        toggleSelected(id) {
          patchCurrent((k) => {
            if (k.selection.includes(id)) {
              const selection = k.selection.filter((x) => x !== id);
              return { selection, activeId: k.activeId === id ? (selection[0] ?? null) : k.activeId };
            }
            return { selection: [...k.selection, id], activeId: k.activeId ?? id };
          });
        },
        setSelection(ids) {
          patchCurrent((k) => ({ selection: ids, activeId: ids.includes(k.activeId ?? '') ? k.activeId : (ids[0] ?? null) }));
        },
        saveRecord(rec) {
          useDb.getState().put(kindById(get().kindId).entity, rec);
        },
        createRecord() {
          const rec = useDb.getState().create(kindById(get().kindId).entity, get().brandFilter ?? get().brands.find((b) => b.default)?.id);
          get().setActive(rec.id);
        },
        deleteRecords(ids) {
          const entity = kindById(get().kindId).entity;
          for (const id of ids) useDb.getState().remove(entity, id);
          // Take them out of every batch that prints this entity.
          set((s) => {
            const kinds = { ...s.kinds };
            for (const k of entityById(entity).kinds) {
              const selection = kinds[k].selection.filter((x) => !ids.includes(x));
              const activeId = kinds[k].activeId;
              kinds[k] = { ...kinds[k], selection, activeId: activeId && ids.includes(activeId) ? (selection[0] ?? null) : activeId };
            }
            return { kinds };
          });
        },
        setEntity(id, patch) {
          set((s) => ({ entities: { ...s.entities, [id]: { ...s.entities[id], ...patch } } }));
          clearTimeout(settingsTimers.get(id));
          settingsTimers.set(
            id,
            setTimeout(() => {
              settingsApi.put(id, get().entities[id]).catch(() => {
                /* An incomplete address is shown inline; the next valid edit saves. */
              });
            }, SETTINGS_SAVE_DELAY_MS),
          );
          // Never leave the person on a label whose data was just switched off.
          const s = get();
          if (!s.entities[kindById(s.kindId).entity].enabled) {
            const next = enabledKinds(s.entities)[0];
            if (next) s.setKind(next);
          }
        },
        async keepTapePreset() {
          const { lengthMm, readAlong } = get().kinds[get().kindId];
          const kept = await tapePresetsApi.add({ lengthMm, readAlong });
          set((s) => ({ tapePresets: sortPresets([...s.tapePresets.filter((p) => p.id !== kept.id), kept]) }));
        },
        async forgetTapePreset(id) {
          const before = get().tapePresets;
          set({ tapePresets: before.filter((p) => p.id !== id) });
          await tapePresetsApi.remove(id).catch((e) => {
            set({ tapePresets: before });
            throw e;
          });
        },
        set(key, value) {
          set({ [key]: value } as Partial<Store>);
        },
        async boot() {
          try {
            // First, so a new user's sample data exists before anything else is read.
            const me = await accountApi.me();
            const [brands, printers, jobs, entities, tapePresets] = await Promise.all([api.brands().then((all) => Promise.all(all.map(withLogo))), api.printers(), api.jobs(), settingsApi.all(), tapePresetsApi.all(), useDb.getState().load()]);
            set({ me, brands, printers, jobs, entities: { ...get().entities, ...entities }, tapePresets, bootError: null });
          } catch (e) {
            set({ bootError: (e as Error).message });
            return;
          }
          const kinds = enabledKinds(get().entities);
          if (!kinds.includes(get().kindId) && kinds[0]) set({ kindId: kinds[0] });
          ensureActive(get().kindId);
          openLinkedRecord();
        },
        editBrand(id, patch) {
          patchBrand(id, patch);
          clearTimeout(brandTimers.get(id));
          brandTimers.set(
            id,
            setTimeout(() => {
              brandTimers.delete(id);
              const brand = get().brands.find((b) => b.id === id);
              if (!brand) return;
              brandsApi.put(brand).then(
                () => set({ brandError: null }),
                (e: Error) => set({ brandError: e.message }),
              );
            }, SETTINGS_SAVE_DELAY_MS),
          );
        },
        async createBrand() {
          const country = get().brands.find((b) => b.default)?.address.country ?? 'DE';
          const brand = await brandsApi.put({ id: `brand-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name: '', address: { country } });
          set((s) => ({ brands: [...s.brands, brand] }));
          return brand;
        },
        async makeDefaultBrand(id) {
          await brandsApi.makeDefault(id);
          set((s) => ({ brands: s.brands.map((b) => ({ ...b, default: b.id === id })) }));
        },
        async removeBrand(id) {
          await brandsApi.remove(id);
          clearTimeout(brandTimers.get(id));
          brandTimers.delete(id);
          const fallback = get().brands.find((b) => b.default)!;
          useDb.getState().reassignBrand(id, fallback.id);
          set((s) => ({ brands: s.brands.filter((b) => b.id !== id), brandFilter: s.brandFilter === id ? null : s.brandFilter }));
        },
        async setLogo(id, file) {
          // Decode first: a file the browser cannot draw never reaches the server.
          const logo = file ? await decodeBitmap(file).catch(() => Promise.reject(new Error('This file is not an image the browser can read.'))) : undefined;
          const { logoUpdatedAt } = file ? await brandsApi.uploadLogo(id, file) : await brandsApi.removeLogo(id);
          patchBrand(id, { logoUpdatedAt, logo });
        },
        assignBrand(recordIds, brandId) {
          const db = useDb.getState();
          const entity = kindById(get().kindId).entity;
          for (const r of db.collections[entity]) if (recordIds.includes(r.id) && r.brandId !== brandId) db.put(entity, { ...r, brandId });
        },
        async refreshPrinters() {
          set({ printers: await api.printers() });
        },
        upsertJob(job) {
          set((s) => {
            const others = s.jobs.filter((j) => j.id !== job.id);
            return { jobs: [job, ...others].sort((a, b) => b.createdAt - a.createdAt).slice(0, 20) };
          });
        },
      };
    },
    {
      name: 'labeleur',
      version: 3,
      partialize: (s) => ({ kindId: s.kindId, kinds: s.kinds, locale: s.locale, printerId: s.printerId, view: s.view, guides: s.guides, loupe: s.loupe, pdfMode: s.pdfMode }),
      // Version 1 kept edits as drafts, version 2 kept entity settings; both live on the server now.
      migrate: (persisted) => {
        const { drafts: _drafts, entities: _entities, ...rest } = (persisted ?? {}) as Record<string, unknown>;
        return rest;
      },
      merge: (persisted, current) => {
        const p = persisted as Partial<Store>;
        // New option keys added after a release must still get their defaults.
        const kinds = { ...current.kinds };
        for (const k of KINDS) {
          const saved = p.kinds?.[k.id];
          if (saved) kinds[k.id] = { ...current.kinds[k.id], ...saved, options: { ...k.defaultOptions, ...saved.options } };
        }
        return { ...current, ...p, kinds };
      },
    },
  ),
);

const sortPresets = (presets: TapePreset[]) => [...presets].sort((a, b) => a.lengthMm - b.lengthMm || Number(a.readAlong) - Number(b.readAlong));

/** Fetch and decode a brand's logo, if it has one. A logo that fails to load is left off the labels. */
async function withLogo(brand: Brand): Promise<Brand> {
  if (!brand.logoUpdatedAt) return brand;
  try {
    const blob = await brandsApi.logo(brand.id);
    return blob ? { ...brand, logo: await decodeBitmap(blob) } : brand;
  } catch {
    return brand;
  }
}

/** Who a record prints as: its own brand, or the default. Undefined only before the brands are loaded. */
export const brandOf = (brands: Brand[], rec?: Rec): Brand | undefined => brands.find((b) => b.id === rec?.brandId) ?? brands.find((b) => b.default) ?? brands[0];

export const brandName = (b: Brand) => b.name.trim() || 'Unnamed identity';

/** The kinds whose entity is switched on, in rail order. */
export const enabledKinds = (entities: Record<EntityId, EntityPrefs>) => KINDS.filter((k) => entities[k.entity].enabled).map((k) => k.id);

/** The records a kind prints, straight from the database. */
export const useRecords = (kind: KindId) => useDb((d) => d.collections[kindById(kind).entity]);

/** First visit to a kind: start with something on the label. */
function ensureActive(kind: KindId) {
  const s = useStore.getState();
  const ks = s.kinds[kind];
  const recs = useDb.getState().collections[kindById(kind).entity];
  if (ks.activeId && recs.some((r) => r.id === ks.activeId)) return;
  const first = recs.find((r) => ks.selection.includes(r.id)) ?? recs[0];
  if (!first) return;
  useStore.setState((st) => ({ kinds: { ...st.kinds, [kind]: { ...st.kinds[kind], activeId: first.id, selection: ks.selection.includes(first.id) ? ks.selection : [first.id] } } }));
}

/** A scanned code links to /r/{entity}/{id}: show that record on its label, then drop the path. */
function openLinkedRecord() {
  const link = location.pathname.match(/^\/r\/([a-z]+)\/([^/]+)$/);
  if (!link) return;
  history.replaceState(null, '', '/');
  const entity = link[1] as EntityId;
  const id = decodeURIComponent(link[2]);
  const s = useStore.getState();
  const kind = enabledKinds(s.entities).find((k) => kindById(k).entity === entity);
  if (!kind || !useDb.getState().collections[entity]?.some((r) => r.id === id)) return;
  s.setKind(kind);
  useStore.getState().setActive(id);
}

export const useKindState = () => useStore((s) => s.kinds[s.kindId]);
