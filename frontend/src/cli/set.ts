import './canvas';
import type { Brand } from '../api/types';
import type { DbRecord } from '../db/types';
import type { Issue } from '../engine/display';
import { clampLength } from '../engine/frame';
import { MEDIA } from '../engine/media';
import { rasterize } from '../engine/render';
import { entityById } from '../db/entities';
import { KINDS } from '../kinds';
import { compose } from '../state/compose';
import type { KindState } from '../state/store';
import type { RecordLink } from './link';

const DEFAULT_LENGTH_MM = 80;

export interface SetLabel {
  title: string;
  png: Uint8Array;
  lengthMm: number;
  issues: Issue[];
}

export interface SetOptions {
  tapeMm: number;
  /** Cut length; what the text needs when absent. */
  lengthMm?: number;
  /** Kind options that differ from the defaults. */
  options?: Record<string, unknown>;
  now?: Date;
}

/** Set a record as its label on P-touch tape, one pixel per printer dot. */
export function setRecord({ origin, entity }: RecordLink, rec: DbRecord, org: Brand, { tapeMm, lengthMm, options, now = new Date() }: SetOptions): SetLabel {
  const media = MEDIA.find((m) => m.id.startsWith('TZe') && m.widthMm === tapeMm);
  if (!media) throw new Error(`Für ${tapeMm}-mm-Band kann Labeleur noch keine Labels setzen.`);
  const kind = KINDS.find((k) => k.entity === entity)!;
  const at = (mm: number) => {
    const ks: KindState = {
      mediaId: media.id,
      readAlong: true,
      lengthMm: mm,
      typeSystemId: kind.defaultTypeSystem,
      options: { ...kind.defaultOptions, ...options },
      selection: [rec.id],
      activeId: rec.id,
    };
    return compose({ kindId: kind.id, rec, ks, locale: 'de', org, now, appUrl: origin });
  };
  let length = clampLength(lengthMm ?? DEFAULT_LENGTH_MM);
  let label = at(length);
  if (lengthMm === undefined && label.layout.preferredLengthMm) {
    length = clampLength(label.layout.preferredLengthMm);
    label = at(length);
  }
  const canvas = rasterize(label.layout.ops, label.frame) as unknown as import('@napi-rs/canvas').Canvas;
  return {
    title: entityById(entity).title(rec),
    png: canvas.toBuffer('image/png'),
    lengthMm: length,
    // The tape is what is in the printer, so advice on choosing another does not help here.
    issues: label.issues.filter((i) => i.severity !== 'info'),
  };
}
