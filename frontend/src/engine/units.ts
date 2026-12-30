/** Brother QL print heads resolve 300 dots per inch across the tape; other printers' media say so (`Media.dpi`). */
export const DPI = 300;
export const DOTS_PER_MM = DPI / 25.4;

/** `perMm` is the dot grid of the label at hand: pass `frame.dotsPerMm`. */
export const mmToDots = (mm: number, perMm: number) => mm * perMm;
export const dotsToMm = (dots: number, perMm: number) => dots / perMm;
export const ptToMm = (pt: number) => (pt * 25.4) / 72;
export const mmToPt = (mm: number) => (mm * 72) / 25.4;

/** Snap a millimetre coordinate onto the printer's dot grid. */
export const snapMm = (mm: number, perMm: number) => dotsToMm(Math.round(mmToDots(mm, perMm)), perMm);

export const fmtMm = (mm: number, digits = 1) =>
  `${mm.toLocaleString('en', { maximumFractionDigits: digits, minimumFractionDigits: 0 })} mm`;
