import { CONTINUOUS_FEED_MARGIN_MM, MAX_CONTINUOUS_MM, MIN_CONTINUOUS_MM, type Media, type MediaShape } from './media';
import type { DrawOp } from './display';
import { dotsToMm, DPI, mmToDots, snapMm } from './units';

/**
 * The frame is the printable area in reading orientation. Layout happens in
 * millimetres with (0,0) at the top-left printable dot.
 */
export interface Frame {
  media: Media;
  /** The dot grid of the printer this media goes into. */
  dotsPerMm: number;
  shape: MediaShape;
  /** Printable size in dots, reading orientation. */
  wDots: number;
  hDots: number;
  wMm: number;
  hMm: number;
  /** Physical label size, reading orientation. */
  physW: number;
  physH: number;
  /** Offset of the printable area inside the physical label. */
  offX: number;
  offY: number;
  /** True when the reading x-axis runs along the feed (raster must be rotated for the printer). */
  readAlong: boolean;
}

export interface FrameSpec {
  media: Media;
  /** Reading x-axis runs along the feed direction. */
  readAlong: boolean;
  /** Cut length for continuous tape, mm. */
  lengthMm: number;
}

export function clampLength(mm: number) {
  return Math.round(Math.min(MAX_CONTINUOUS_MM, Math.max(MIN_CONTINUOUS_MM, mm)));
}

export function makeFrame({ media, readAlong, lengthMm }: FrameSpec): Frame {
  const dotsPerMm = (media.dpi ?? DPI) / 25.4;
  const acrossDots = media.printableAcross;
  const acrossPhys = media.widthMm;
  let alongDots: number;
  let alongPhys: number;
  if (media.shape === 'continuous') {
    alongPhys = clampLength(lengthMm);
    alongDots = Math.round(mmToDots(alongPhys - 2 * (media.feedMarginMm ?? CONTINUOUS_FEED_MARGIN_MM), dotsPerMm));
  } else {
    alongPhys = media.lengthMm!;
    alongDots = media.printableAlong!;
  }
  const wDots = readAlong ? alongDots : acrossDots;
  const hDots = readAlong ? acrossDots : alongDots;
  const physW = readAlong ? alongPhys : acrossPhys;
  const physH = readAlong ? acrossPhys : alongPhys;
  const wMm = dotsToMm(wDots, dotsPerMm);
  const hMm = dotsToMm(hDots, dotsPerMm);
  return {
    media,
    dotsPerMm,
    shape: media.shape,
    wDots,
    hDots,
    wMm,
    hMm,
    physW,
    physH,
    offX: (physW - wMm) / 2,
    offY: (physH - hMm) / 2,
    readAlong,
  };
}

/**
 * Put baselines on the frame's own dot grid. Text is set on the 300 dpi grid,
 * so on such media nothing moves.
 */
export function snapBaselines(ops: DrawOp[], frame: Frame): DrawOp[] {
  if (!frame.media.dpi) return ops;
  return ops.map((op) => (op.t === 'text' ? { ...op, y: snapMm(op.y, frame.dotsPerMm) } : op));
}

/** For die-cut media, the orientation that reads landscape (wider than tall). */
export function landscapeReadAlong(media: Media) {
  if (media.shape === 'continuous') return true;
  return (media.lengthMm ?? 0) > media.widthMm;
}
