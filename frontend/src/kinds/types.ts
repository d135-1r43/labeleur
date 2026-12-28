import type { Organisation } from '../api/types';
import type { DbRecord } from '../db/types';
import type { EntityId } from '../db/entities';
import type { LabelLayout } from '../engine/display';
import type { Measurer, TypeSystem } from '../engine/fonts';
import type { Frame } from '../engine/frame';
import type { TypeLocale } from '../engine/typeset';

export type KindId = 'address' | 'asset' | 'location' | 'food' | 'text' | 'contents';

export interface LayoutEnv {
  m: Measurer;
  frame: Frame;
  ts: TypeSystem;
  locale: TypeLocale;
  org: Organisation;
  now: Date;
  /** Where this Labeleur is reachable, for codes that link back to it. */
  appUrl: string;
}

export type Rec = DbRecord;

export interface KindDef<R extends Rec = Rec, O = Record<string, unknown>> {
  id: KindId;
  name: string;
  /** What the label knows, in one line. */
  tagline: string;
  defaultMedia: string;
  /** Media that suit this kind, best first. */
  media: string[];
  defaultTypeSystem: string;
  defaultOptions: O;
  /** What the label prints of the record's brand identity, in one line; absent when it prints none of it. */
  brandUse?: string;
  /** The records this label prints. */
  entity: EntityId;
  layout(r: R, o: O, env: LayoutEnv): LabelLayout;
}
