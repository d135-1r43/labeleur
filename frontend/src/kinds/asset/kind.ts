import type { InventoryItem } from '../../db/types';
import { codeModules, fillingEcLevel, placeCode, type Symbology } from '../../engine/barcode';
import { placeBitmap } from '../../engine/bitmap';
import type { DrawOp, Issue, LabelLayout, TextOp } from '../../engine/display';
import { fitText, measure, sizeForCapHeight, type Box, type TextStyle } from '../../engine/text';
import { typeset } from '../../engine/typeset';
import { dotsToMm, mmToPt, ptToMm } from '../../engine/units';
import type { KindDef, LayoutEnv } from '../types';

export interface AssetOptions {
  symbology: Extract<Symbology, 'qr' | 'datamatrix'>;
  /** What the QR code opens: the record in the inventory system, or in Labeleur. */
  qrTarget: 'leading' | 'labeleur';
  ownerLine: boolean;
  logo: boolean;
  detail: 'serial' | 'location' | 'both' | 'none';
  /** Attribute keys printed on the label, for every asset that has them. */
  attributes: string[];
}

const sameKey = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

/** The attributes of this item the label prints, in the item's own order. */
export function printedAttributes(item: InventoryItem, o: AssetOptions) {
  const keys = o.attributes ?? [];
  return (item.attributes ?? []).filter((a) => a.key.trim() && a.value.trim() && keys.some((k) => sameKey(k, a.key)));
}

export const isPrinted = (o: AssetOptions, key: string) => (o.attributes ?? []).some((k) => sameKey(k, key));

const UNLINKED: Issue = { id: 'asset-unlinked', severity: 'warn', message: 'Not linked to the inventory', detail: 'The QR code holds only the asset tag, so a phone camera cannot open the record. Add the link above.' };

const detailLine = (item: InventoryItem, o: AssetOptions) =>
  [o.detail === 'serial' || o.detail === 'both' ? (item.serial ? `S/N ${item.serial}` : '') : '', o.detail === 'location' || o.detail === 'both' ? item.location : ''].filter(Boolean).join('  ·  ');

const attributeLine = (item: InventoryItem, o: AssetOptions) =>
  printedAttributes(item, o)
    .map((a) => `${a.key.trim()}: ${a.value.trim()}`)
    .join('  ·  ');

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The asset tag, with its prefix set one weight lighter so the number reads first. */
function tagOps(env: LayoutEnv, tag: string, box: Box, maxPt: number, align: 'left' | 'center', valign: 'bottom' | 'top'): { ops: TextOp[]; sizePt: number; capTop: number; baseline: number } {
  const { m, ts } = env;
  const strong: TextStyle = { font: ts.roles.codeStrong, optical: true };
  const light: TextStyle = { font: ts.roles.code, optical: true };
  const fit = fitText(m, { text: tag, box, style: strong, maxPt, minPt: 5, wrap: false, maxLines: 1, align, valign });
  const split = tag.match(/^([A-Z]+[-–])(.+)$/);
  if (!split || !fit.ops.length) return { ops: fit.ops, sizePt: fit.sizePt, capTop: fit.firstBaseline - m.metrics(strong.font).cap * ptToMm(fit.sizePt), baseline: fit.lastBaseline };
  const op = fit.ops[0];
  const prefixW = measure(m, split[1], light, op.sizeMm) + op.tracking * op.sizeMm;
  return {
    ops: [
      { ...op, text: split[1], font: light.font },
      { ...op, x: op.x + prefixW, text: split[2] },
    ],
    sizePt: fit.sizePt,
    capTop: fit.firstBaseline - m.metrics(strong.font).cap * op.sizeMm,
    baseline: op.y,
  };
}

/** The link to this record in Labeleur itself. */
export const labeleurLink = (appUrl: string, item: InventoryItem) => `${appUrl}/r/inventory/${encodeURIComponent(item.id)}`;

/**
 * What the code holds. A QR code opens the record, in the leading system or
 * in Labeleur; without a link, and in Data Matrix, it carries only the tag.
 */
export function assetPayload(item: InventoryItem, o: AssetOptions, appUrl: string) {
  if (o.symbology !== 'qr') return item.assetTag;
  if (o.qrTarget === 'labeleur') return labeleurLink(appUrl, item);
  return item.uri || item.assetTag;
}

/** Module size of the code beside the text: comfortably above what phone cameras resolve at arm's length. */
const SIDE_MODULE_MM = 0.42;

/** Tape narrower than this, printable, is set as a strip from this printable length on: 12 and 24 mm tape. */
const STRIP_BELOW_MM = 20;
const STRIP_FROM_MM = 48;

/**
 * Narrow tape: everything side by side at full height. The code, then name
 * and details stacked, then the tag. Height is scarce here and length is not,
 * so the label asks for the length it needs.
 */
function stripLayout(item: InventoryItem, o: AssetOptions, env: LayoutEnv): LabelLayout {
  const { m, frame, ts, locale, org } = env;
  const { wMm: W, hMm: H } = frame;
  const payload = assetPayload(item, o, env.appUrl);
  const issues: Issue[] = [];
  if (o.symbology === 'qr' && o.qrTarget !== 'labeleur' && !item.uri) issues.push(UNLINKED);

  // The code may run to the edge of the printable area: the unprinted tape around it is its quiet zone.
  const code = placeCode(o.symbology, payload, { x: 0, y: 0, w: H, h: H }, frame, { align: 'start', ec: fillingEcLevel(payload, frame.hDots), clear: { right: Infinity } });
  issues.push(...code.issues);
  const ops: DrawOp[] = code.op ? [code.op] : [];
  const colX = code.box.x + code.box.w + Math.max(code.moduleMm * (o.symbology === 'qr' ? 4 : 2), 1.6);
  const gap = 3;

  // Round figures overshoot the cap height a little, so stay just inside the printable area.
  const textH = H * 0.94;
  const top = (H - textH) / 2;

  const tagStyle: TextStyle = { font: ts.roles.display, optical: true };
  // Capitals and figures use the full height; anything that reaches below the baseline needs room there.
  const { cap, descent } = m.metrics(tagStyle.font);
  const tagH = /[gjpqy,;_()[\]/|]/.test(item.assetTag) ? (textH * cap) / (cap + descent) : textH;
  const tagPt = sizeForCapHeight(m, tagStyle.font, tagH);
  const tagW = measure(m, item.assetTag, tagStyle, ptToMm(tagPt));

  const small: TextStyle = { font: ts.roles.text, optical: true };
  // On 24 mm tape the column stays at reading size, so the extra height does not cost length twice.
  const smallPt = clamp(mmToPt(H * 0.28), ts.minPt, 11);
  const namePt = Math.min(mmToPt(H * 0.34), 16);
  const nameStyle: TextStyle = { font: ts.roles.strong, optical: true, leading: 1.12 };
  const name = typeset(item.name, locale);
  const lines = [
    { text: detailLine(item, o), id: 'asset-detail', message: 'Details are cut short' },
    { text: attributeLine(item, o), id: 'asset-attributes', message: 'Attributes are cut short' },
  ].filter((l) => l.text);
  const detailW = Math.max(0, ...lines.map((l) => measure(m, l.text, small, ptToMm(smallPt))));
  // The narrowest column that takes the name on two lines, but never narrower than the details.
  const words = name.split(' ');
  const nameWidth = (t: string) => measure(m, t, nameStyle, ptToMm(namePt));
  const nameW = Math.min(nameWidth(name), ...words.slice(1).map((_, i) => Math.max(nameWidth(words.slice(0, i + 1).join(' ')), nameWidth(words.slice(i + 1).join(' ')))));
  const wantW = Math.max(detailW, nameW) + 0.2;

  const avail = W - colX - gap;
  // Too short for both: the tag gives way first, down to two fifths of the room.
  const colW = Math.min(wantW, Math.max(avail - tagW, avail * 0.6));

  let bottom = top + textH;
  for (const l of lines) {
    const capH = m.metrics(small.font).cap * ptToMm(smallPt);
    const fit = fitText(m, { text: l.text, box: { x: colX, y: bottom - capH, w: colW, h: capH }, style: small, maxPt: smallPt, minPt: ts.minPt, wrap: false, maxLines: 1, valign: 'bottom' });
    ops.push(...fit.ops);
    if (fit.overflow) issues.push({ id: l.id, severity: 'warn', message: l.message, detail: 'Print fewer of them or use a longer label.' });
    bottom -= capH + ptToMm(smallPt) * 0.42;
  }
  if (name.trim()) {
    const fit = fitText(m, { text: name, box: { x: colX, y: top, w: colW, h: bottom - top }, style: nameStyle, maxPt: lines.length ? namePt : namePt * 1.3, minPt: ts.minPt, maxLines: 2, balance: true, hyphenate: locale });
    ops.push(...fit.ops);
    if (fit.overflow) issues.push({ id: 'asset-name', severity: 'warn', message: 'Asset name is shortened', detail: `“${item.name}” is too long for this label.` });
  }

  if ((o.logo && org.logo) || (o.ownerLine && org.name)) issues.push({ id: 'asset-strip', severity: 'info', message: 'Ownership line and logo are not printed on this tape', detail: 'The height goes to the code, the name and the tag.' });

  const tagX = colX + colW + gap;
  const tag = fitText(m, { text: item.assetTag, box: { x: tagX, y: top, w: W - tagX, h: tagH + 0.01 }, style: tagStyle, maxPt: tagPt, minPt: 5, wrap: false, maxLines: 1, valign: 'middle' });
  ops.push(...tag.ops);
  if (tag.overflow) issues.push({ id: 'asset-tag', severity: 'error', message: 'The asset tag does not fit', detail: 'Use a longer label.' });
  return { ops, issues, preferredLengthMm: Math.ceil(colX + wantW + gap + tagW + 0.3 + 2 * frame.offX) };
}

export const assetKind: KindDef<InventoryItem, AssetOptions> = {
  id: 'asset',
  name: 'Asset tag',
  tagline: 'Linked to inventory, scans to the record',
  defaultMedia: 'DK-11201',
  media: ['DK-11201', 'DK-11221', 'DK-11204', 'DK-22211', 'DK-11209', 'TZe-251', 'TZe-231'],
  defaultTypeSystem: 'plex',
  defaultOptions: { symbology: 'qr', qrTarget: 'leading', ownerLine: true, logo: true, detail: 'serial', attributes: [] },
  brandUse: 'Printed as the ownership line and logo.',
  entity: 'inventory',


  layout(item, o, env) {
    const { m, frame, ts, locale, org } = env;
    const ops: DrawOp[] = [];
    const issues: Issue[] = [];
    let W = frame.wMm;
    let H = frame.hMm;
    let ox = 0;
    let oy = 0;
    if (frame.shape === 'round') {
      // Keep everything inside the square inscribed in the circle.
      // 8 % inside the inscribed square: its corners sit exactly on the die-cut.
      const side = (Math.min(frame.physW, frame.physH) / Math.SQRT2) * 0.92;
      ox = (W - side) / 2;
      oy = (H - side) / 2;
      W = H = side;
    }
    if (frame.shape === 'continuous' && H < STRIP_BELOW_MM && W >= STRIP_FROM_MM) return stripLayout(item, o, env);
    let k = clamp(H / 25.9, 0.55, 2.2);
    const pad = frame.shape === 'round' ? 0.3 : clamp(Math.min(W, H) * 0.075, 1, 3.5);
    const payload = assetPayload(item, o, env.appUrl);
    if (o.symbology === 'qr' && o.qrTarget !== 'labeleur' && !item.uri) issues.push(UNLINKED);
    // Code left with a text column beside it, as long as that column has room for the name;
    // otherwise (small square and round labels) just the code over the tag.
    // The code is no bigger than a phone needs: 5-dot (0.42 mm) modules, so the text gets the room.
    const sideModuleDots = Math.round(SIDE_MODULE_MM * frame.dotsPerMm);
    const mods = codeModules(o.symbology, payload);
    const sideCode = Math.min(H - 2 * pad, W * 0.42, mods ? dotsToMm(mods.cols * sideModuleDots + 2, frame.dotsPerMm) : Infinity);
    const sideCol = W - 2 * pad - sideCode - Math.max(sideCode * 0.16, 1.6);
    const sideBySide = W / H >= 1.6 || (frame.shape !== 'round' && sideCol >= 18 && H >= 18);

    if (!sideBySide) {
      // Square and round: code on top, tag underneath.
      const tagCap = Math.max(ptToMm(7 * k) * 0.7, 1.6);
      const codeSide = Math.min(W - 2 * pad, H - 2 * pad - tagCap - 1.4);
      const code = placeCode(o.symbology, payload, { x: ox + (W - codeSide) / 2, y: oy + pad, w: codeSide, h: codeSide }, frame, {
        clear: { left: ox + frame.offX, right: ox + frame.offX, top: oy + pad + frame.offY, bottom: 0.8 },
      });
      if (code.op) ops.push(code.op);
      issues.push(...code.issues);
      const tag = tagOps(env, item.assetTag, { x: ox + pad, y: code.box.y + code.box.h + 0.8, w: W - 2 * pad, h: oy + H - pad - (code.box.y + code.box.h + 0.8) }, 9 * k, 'center', 'bottom');
      ops.push(...tag.ops);
      if (o.ownerLine || o.logo || o.detail !== 'none' || printedAttributes(item, o).length) issues.push({ id: 'asset-compact', severity: 'info', message: 'Compact label: only the code and tag are printed', detail: 'Use a 29 × 90 mm label for the name and details.' });
      return { ops, issues };
    }

    // Side by side: the code sits top left; the text column beside it runs the full printable height
    // (or aligns to the code's edges when the code fills that height anyway). Lines set below the code
    // take the full label width.
    const codeSide = sideCode;
    const codeY = pad;
    // Left and top of the code are bare paper out to the label edge; right and bottom are kept clear by the layout.
    const code = placeCode(o.symbology, payload, { x: pad, y: codeY, w: codeSide, h: codeSide }, frame, {
      align: 'start',
      valign: 'start',
      maxModuleDots: sideModuleDots,
      clear: { left: pad + frame.offX, top: codeY + frame.offY, bottom: Infinity, right: Infinity },
    });
    if (code.op) ops.push(code.op);
    issues.push(...code.issues);
    const quiet = code.moduleMm * (o.symbology === 'qr' ? 4 : 2);
    const colX = code.box.x + code.box.w + Math.max(quiet, 1.6);
    const colW = W - pad - colX;
    // Type scales with the label's height, but no further than the column beside the code is wide.
    k = Math.min(k, Math.max(0.55, colW / 22));
    const fullHeight = code.box.h >= (H - 2 * pad) * 0.9;
    const colTop = fullHeight ? code.box.y : pad;
    const colBottom = fullHeight ? code.box.y + code.box.h : H - pad;
    // Below this line the code is out of the way and text runs the full width.
    const freeY = code.box.y + code.box.h + Math.max(quiet, 1.6);
    const across = (y: number) => (y >= freeY ? { x: pad, w: W - 2 * pad } : { x: colX, w: colW });

    // The tag runs across the label under the code, unless it would come out smaller there than in the column.
    const colTag = tagOps(env, item.assetTag, { x: colX, y: colTop, w: colW, h: colBottom - colTop }, 15 * k, 'left', 'bottom');
    const wideTag = freeY < colBottom ? tagOps(env, item.assetTag, { x: pad, y: freeY, w: W - 2 * pad, h: colBottom - freeY }, 15 * k, 'left', 'bottom') : undefined;
    const tag = wideTag && wideTag.ops.length && wideTag.sizePt >= colTag.sizePt ? wideTag : colTag;
    ops.push(...tag.ops);
    let bottom = tag.capTop;

    const details = detailLine(item, o);
    const attributes = attributeLine(item, o);
    // Set from the tag upwards: details right above it, the attributes above those.
    for (const [text, id, message] of [
      [details, 'asset-detail', 'Details are cut short'],
      [attributes, 'asset-attributes', 'Attributes are cut short'],
    ] as const) {
      if (!text) continue;
      const sizePt = clamp(6 * k, ts.minPt, 8);
      const style: TextStyle = { font: ts.roles.text, optical: true };
      const capH = m.metrics(style.font).cap * ptToMm(sizePt);
      const y = bottom - ptToMm(sizePt) * 0.95 - capH;
      const fit = fitText(m, { text, box: { ...across(y), y, h: capH }, style, maxPt: sizePt, minPt: ts.minPt, wrap: false, maxLines: 1 });
      ops.push(...fit.ops);
      if (fit.overflow) issues.push({ id, severity: 'warn', message, detail: 'Print fewer of them or use a longer label.' });
      bottom = fit.firstBaseline - capH;
    }

    let top = colTop;
    let ownerW = colW;
    let logoBottom: number | undefined;
    if (o.logo && org.logo && H >= 18) {
      // The logo heads the column at the right; the ownership line runs beside it.
      const op = placeBitmap(org.logo, { x: colX + colW * 0.4, y: colTop, w: colW * 0.6, h: clamp(H * 0.2, 3, 7) }, frame.dotsPerMm, { align: 'end', valign: 'start' });
      if (op) {
        ops.push(op);
        ownerW = dotsToMm(op.xDots, frame.dotsPerMm) - colX - 1.5;
        logoBottom = dotsToMm(op.yDots + op.rows, frame.dotsPerMm);
        top = logoBottom + ptToMm(7 * k) * 0.35;
      }
    }
    if (o.ownerLine && org.name && H >= 18) {
      const style: TextStyle = { font: ts.roles.caption, caps: true, tracking: ts.capsTracking };
      const sizePt = clamp(5.5 * k, ts.minPt, 7);
      const capH = m.metrics(style.font).cap * ptToMm(sizePt);
      const label = locale === 'de' ? `Eigentum ${org.name}` : `Property of ${org.name}`;
      const set = (box: Box, lines: number) => fitText(m, { text: label, box, style: { ...style, leading: 1.25 }, maxPt: sizePt, minPt: ts.minPt, wrap: lines > 1, maxLines: lines, locale });
      // Beside the logo. On tall labels, underneath it when it would be squeezed there, on two lines or one,
      // as long as the asset name keeps room for at least one line.
      const nameGap = ptToMm(7 * k) * 0.45;
      const nameRoom = (f: ReturnType<typeof set>) => bottom - (f.lastBaseline + ptToMm(sizePt)) - nameGap >= ptToMm(Math.max(ts.minPt, 7 * k * 0.8)) * 1.1;
      let fit = ownerW > 8 ? set({ x: colX, y: logoBottom === undefined ? colTop : logoBottom - capH, w: ownerW, h: capH }, 1) : undefined;
      if (logoBottom !== undefined && H >= 30 && (!fit || fit.overflow || fit.sizePt < sizePt * 0.85)) {
        const y = logoBottom + ptToMm(sizePt) * 0.6;
        const below = [set({ x: colX, y, w: colW, h: capH + ptToMm(sizePt) * 1.25 }, 2), set({ x: colX, y, w: colW, h: capH }, 1)].find(nameRoom);
        if (below) fit = below;
      }
      if (fit) {
        ops.push(...fit.ops);
        top = Math.max(top, fit.lastBaseline + ptToMm(sizePt) * 1.0);
      }
    }

    const nameGap = ptToMm(7 * k) * 0.45;
    const nameBox = { ...across(top), y: top, h: Math.max(0, bottom - top - nameGap) };
    if (nameBox.h > 1) {
      const setName = (box: Box) =>
        fitText(m, {
          text: typeset(item.name, locale),
          box,
          style: { font: ts.roles.strong, optical: true, leading: 1.12 },
          maxPt: 10.5 * k,
          minPt: ts.minPt,
          maxLines: H > 30 ? 3 : 2,
          balance: true,
          hyphenate: locale,
          valign: 'middle',
        });
      let fit = setName(nameBox);
      // Under the code, across the label, when the name fits there at least as large as in the column.
      if (top < freeY && bottom - nameGap - freeY > 1) {
        const wide = setName({ x: pad, y: freeY, w: W - 2 * pad, h: bottom - nameGap - freeY });
        if (!wide.overflow && wide.sizePt >= fit.sizePt) fit = wide;
      }
      ops.push(...fit.ops);
      if (fit.overflow) issues.push({ id: 'asset-name', severity: 'warn', message: 'Asset name is shortened', detail: `“${item.name}” is too long for this label.` });
    } else if (item.name.trim()) {
      issues.push({ id: 'asset-name', severity: 'warn', message: 'No room for the asset name', detail: 'Print fewer details or attributes, or use a longer label.' });
    }
    return { ops, issues };
  },
};
