import { useState } from 'react';
import type { FixAction, Issue } from '../engine/display';
import { TYPE_SYSTEMS, fontCss } from '../engine/fonts';
import { clampLength } from '../engine/frame';
import { MAX_CONTINUOUS_MM, MEDIA, MIN_CONTINUOUS_MM, mediaById } from '../engine/media';
import { kindById } from '../kinds';
import type { Rec } from '../kinds/types';
import { downloadPng, printBatch } from '../state/print';
import { brandName, brandOf, useKindState, useRecords, useStore } from '../state/store';
import { entityById } from '../db/entities';
import { Field, Section, Segmented } from './controls';
import { EDITORS, LeadingRecord } from './editors';
import { Icon } from './icons';
import type { BatchItem } from './Stage';

const SEV_ICON = { error: Icon.error, warn: Icon.warn, info: Icon.info };

export function useApplyFix() {
  const setMedia = useStore((s) => s.setMedia);
  const patchKind = useStore((s) => s.patchKind);
  const setOption = useStore((s) => s.setOption);
  const ks = useKindState();
  return (a: FixAction) => {
    if (a.type === 'media') setMedia(a.mediaId);
    else if (a.type === 'length') patchKind({ lengthMm: clampLength(a.lengthMm) });
    else if (a.type === 'option') setOption(a.key, a.value);
    else patchKind({ readAlong: !ks.readAlong });
  };
}

function IssueList({ issues }: { issues: Issue[] }) {
  const apply = useApplyFix();
  if (!issues.length)
    return (
      <div className="allclear">
        <Icon.check /> Ready to print
      </div>
    );
  return (
    <div className="issues">
      {issues.map((i) => {
        const I = SEV_ICON[i.severity];
        return (
          <div key={i.id + i.message} className={`issue ${i.severity}`}>
            <I />
            <div>
              <div className="msg">{i.message}</div>
              {i.detail && <div className="detail">{i.detail}</div>}
              {i.fix && (
                <button className="btn small" onClick={() => apply(i.fix!.action)}>
                  {i.fix.label}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function LabelSetup({ preferredLength }: { preferredLength?: number }) {
  const kindId = useStore((s) => s.kindId);
  const ks = useKindState();
  const setMedia = useStore((s) => s.setMedia);
  const patchKind = useStore((s) => s.patchKind);
  const def = kindById(kindId);
  const media = mediaById(ks.mediaId);
  const suggested = def.media.map(mediaById);
  const others = MEDIA.filter((m) => !def.media.includes(m.id));
  const describe = (m: (typeof MEDIA)[number]) => `${m.id} · ${m.name}${m.lengthMm ? `, ${m.widthMm} × ${m.lengthMm} mm` : ''}`;
  const canRotate = media.shape !== 'round' && media.lengthMm !== media.widthMm;
  return (
    <Section title="Label" aside={media.material === 'film' ? 'Film, water-resistant' : undefined}>
      <Field label="Roll">
        <select className="select" value={ks.mediaId} onChange={(e) => setMedia(e.target.value)}>
          <optgroup label={`Suggested for ${def.name.toLowerCase()}`}>
            {suggested.map((m) => (
              <option key={m.id} value={m.id}>
                {describe(m)}
              </option>
            ))}
          </optgroup>
          <optgroup label="Other rolls">
            {others.map((m) => (
              <option key={m.id} value={m.id}>
                {describe(m)}
              </option>
            ))}
          </optgroup>
        </select>
      </Field>
      {media.shape === 'continuous' && <TapePresets />}
      {media.shape === 'continuous' && (
        <Field label="Cut length" hint={preferredLength ? undefined : 'The printer cuts the tape after each label'}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="range" min={MIN_CONTINUOUS_MM} max={Math.min(MAX_CONTINUOUS_MM, 200)} value={ks.lengthMm} onChange={(e) => patchKind({ lengthMm: Number(e.target.value) })} style={{ flex: 1, accentColor: 'var(--accent)' }} aria-label="Cut length in millimetres" />
            <input className="input num" style={{ width: 64 }} type="number" min={MIN_CONTINUOUS_MM} max={MAX_CONTINUOUS_MM} value={ks.lengthMm} onChange={(e) => patchKind({ lengthMm: clampLength(Number(e.target.value) || MIN_CONTINUOUS_MM) })} aria-label="Cut length" />
            <span style={{ color: 'var(--ink-3)' }}>mm</span>
          </div>
          {preferredLength && preferredLength !== ks.lengthMm && (
            <button className="btn small" style={{ justifySelf: 'start', marginTop: 4 }} onClick={() => patchKind({ lengthMm: clampLength(preferredLength) })}>
              Fit to text: {preferredLength} mm
            </button>
          )}
        </Field>
      )}
      {canRotate && <Orientation media={media} lengthMm={ks.lengthMm} readAlong={ks.readAlong} onChange={(readAlong) => patchKind({ readAlong })} />}
    </Section>
  );
}

/**
 * The label as it leaves the printer: the slot at the bottom, the tape coming
 * out towards the reader, its first printed edge furthest away. The tape is the
 * same either way; only the text turns on it.
 */
function FeedGlyph({ along, across, readAlong }: { along: number; across: number; readAlong: boolean }) {
  const tapeW = 18;
  const tapeH = Math.round(Math.min(40, Math.max(12, (tapeW * along) / across)));
  const slotY = 50;
  const x = 32 - tapeW / 2;
  const y = slotY - tapeH;
  const cx = 32;
  const cy = y + tapeH / 2;
  return (
    <svg className="feed-glyph" width="88" height="82" viewBox="0 0 64 60" aria-hidden>
      {/* Printer front with its exit slot. */}
      <rect className="printer" x="10" y={slotY} width="44" height="9" rx="2.5" />
      {/* The label on the tape, coming out of the slot. */}
      <rect className="tape" x={x} y={y} width={tapeW} height={tapeH + 1.5} rx="0.5" />
      <line className="cut" x1={x - 2.5} y1={y} x2={x + tapeW + 2.5} y2={y} />
      <line className="slot" x1={x - 3} y1={slotY + 0.75} x2={x + tapeW + 3} y2={slotY + 0.75} />
      <text x={cx} y={cy} dy="0.36em" textAnchor="middle" transform={readAlong ? `rotate(90 ${cx} ${cy})` : undefined}>
        Ab
      </text>
    </svg>
  );
}

/** Which way the text runs on the tape, shown as the label coming out of the printer. */
function Orientation({ media, lengthMm, readAlong, onChange }: { media: (typeof MEDIA)[number]; lengthMm: number; readAlong: boolean; onChange: (readAlong: boolean) => void }) {
  const along = media.shape === 'continuous' ? lengthMm : media.lengthMm!;
  const across = media.widthMm;
  return (
    // A group of buttons, so not a <label> like Field: a click between them must not press the first.
    <div className="field">
      <span>Text direction</span>
      <div className="feed-choice" role="group" aria-label="Text direction">
        {[false, true].map((ra) => (
          <button key={String(ra)} type="button" aria-pressed={readAlong === ra} onClick={() => onChange(ra)}>
            <FeedGlyph along={along} across={across} readAlong={ra} />
            <span>{ra ? 'Along the tape' : 'Across the tape'}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const presetLabel = (p: { lengthMm: number; readAlong: boolean }) => `${p.lengthMm} mm · ${p.readAlong ? 'along' : 'across'}`;

/** Cut lengths and directions kept with the account, for any label on continuous tape. */
function TapePresets() {
  const ks = useKindState();
  const presets = useStore((s) => s.tapePresets);
  const patchKind = useStore((s) => s.patchKind);
  const keep = useStore((s) => s.keepTapePreset);
  const forget = useStore((s) => s.forgetTapePreset);
  const [error, setError] = useState<string | null>(null);
  const current = presets.find((p) => p.lengthMm === ks.lengthMm && p.readAlong === ks.readAlong);
  const run = (action: Promise<void>) => {
    setError(null);
    action.catch((e: Error) => setError(e.message));
  };
  return (
    // A group of buttons, so not a <label> like Field: a click between them must not press the first.
    <div className="field">
      <span>Presets</span>
      <div className="chips">
        {presets.map((p) => (
          <span key={p.id} className="preset">
            <button className="chip" aria-pressed={p === current} onClick={() => patchKind({ lengthMm: clampLength(p.lengthMm), readAlong: p.readAlong })}>
              {presetLabel(p)}
            </button>
            <button className="remove" title={`Forget ${presetLabel(p)}`} aria-label={`Forget preset ${presetLabel(p)}`} onClick={() => run(forget(p.id))}>
              <Icon.close />
            </button>
          </span>
        ))}
        {!current && (
          <button className="chip keep" onClick={() => run(keep())}>
            <Icon.plus /> Keep {presetLabel(ks)}
          </button>
        )}
      </div>
      {!presets.length && <div className="hint">Keep a cut length and direction to set both again in one click.</div>}
      {error && <div className="hint bad">{error}</div>}
    </div>
  );
}

function TypeSystems() {
  const ks = useKindState();
  const patchKind = useStore((s) => s.patchKind);
  return (
    <Section title="Type">
      <div className="typecards">
        {TYPE_SYSTEMS.map((t) => (
          <button key={t.id} className="typecard" aria-pressed={ks.typeSystemId === t.id} onClick={() => patchKind({ typeSystemId: t.id })}>
            <span className="aa" style={{ font: fontCss(t.roles.strong, 26) }}>
              Ag
            </span>
            <span>
              <b>{t.name}</b>
              <small>{t.description}</small>
            </span>
          </button>
        ))}
      </div>
    </Section>
  );
}

/** Who the label prints as, for this record or for the whole batch. */
function BrandChoice({ rec }: { rec: Rec }) {
  const def = kindById(useStore((s) => s.kindId));
  const { selection } = useKindState();
  const records = useRecords(def.id);
  const brands = useStore((s) => s.brands);
  const assign = useStore((s) => s.assignBrand);
  const set = useStore((s) => s.set);
  const brand = brandOf(brands, rec);
  if (!brand) return null;
  const inBatch = records.filter((r) => selection.includes(r.id));
  const others = inBatch.filter((r) => brandOf(brands, r) !== brand).length;
  return (
    <Section
      title="Brand identity"
      aside={
        <button className="btn ghost small" onClick={() => set('prefsOpen', true)}>
          Edit
        </button>
      }
    >
      <Field label="Prints as" hint={def.brandUse ?? `${def.name} labels don’t print it.`}>
        <select className="select" value={brand.id} onChange={(e) => assign([rec.id], e.target.value)}>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {brandName(b)}
            </option>
          ))}
        </select>
      </Field>
      {others > 0 && (
        <button className="btn small" style={{ justifySelf: 'start' }} onClick={() => assign(selection, brand.id)}>
          Use for all {inBatch.length} in this batch
        </button>
      )}
    </Section>
  );
}

export function Inspector({ items, activeIndex, activeRec, now }: { items: BatchItem[]; activeIndex: number; activeRec: Rec | null; now: Date }) {
  const kindId = useStore((s) => s.kindId);
  const ks = useKindState();
  const records = useRecords(kindId);
  const saveRecord = useStore((s) => s.saveRecord);
  const setOption = useStore((s) => s.setOption);
  const setActive = useStore((s) => s.setActive);
  const printers = useStore((s) => s.printers);
  const printerId = useStore((s) => s.printerId);
  const copies = useStore((s) => s.copies);
  const pdfMode = useStore((s) => s.pdfMode);
  const locale = useStore((s) => s.locale);
  const brands = useStore((s) => s.brands);
  const org = brandOf(brands, activeRec ?? undefined);
  const set = useStore((s) => s.set);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const def = kindById(kindId);
  const Editor = EDITORS[kindId];
  const active = items[activeIndex];
  const printer = printers.find((p) => p.id === printerId);

  const flagged = items.filter((i) => i.composed.issues.some((x) => x.severity === 'error' || x.severity === 'warn'));
  const errors = items.filter((i) => i.composed.issues.some((x) => x.severity === 'error')).length;
  const total = items.length * copies;
  const offline = printer?.status === 'offline';

  const print = async () => {
    if (!printer || !items.length) return;
    if (errors && !confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    setBusy(true);
    const recs = ks.selection.map((id) => records.find((r) => r.id === id)).filter(Boolean) as Rec[];
    // Open the tab now, while the click still counts as the person's; fill it when the PDF is ready.
    const tab = window.open('', '_blank');
    tab?.document.write('<title>Preparing labels…</title><p style="font:14px system-ui;color:#4b535d;padding:24px">Preparing the PDF…</p>');
    try {
      const job = await printBatch({ kindId, recs, ks, locale, brands, printer, copies, mode: pdfMode, now: new Date() });
      if (job.pdfUrl && tab) tab.location.href = job.pdfUrl;
      else tab?.close();
    } catch (e) {
      tab?.close();
      // Failures before the server answers (fonts, PDF writing) still belong in the queue.
      useStore.getState().upsertJob({ id: `local-${Date.now()}`, printerId: printer.id, printerName: printer.name, kind: kindId, title: 'Labels', total: 0, printed: 0, state: 'failed', error: `The PDF could not be made. ${(e as Error).message}`, createdAt: Date.now() });
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="inspector" aria-label="Label settings">
      <div className="scroll">
        {activeRec && Editor ? (
          <>
            <LeadingRecord key={activeRec.id} rec={activeRec} onChange={saveRecord} now={now} />
            <BrandChoice rec={activeRec} />
            <Editor rec={activeRec as never} options={ks.options as never} onChange={(r: Rec) => saveRecord(r)} setOption={(k: string, v: unknown) => setOption(k, v)} now={now} />
          </>
        ) : (
          <Section title={def.name}>
            <div style={{ color: 'var(--ink-3)' }}>Pick {/^[aeiou]/.test(entityById(def.entity).noun) ? 'an' : 'a'} {entityById(def.entity).noun} on the left, or add one.</div>
          </Section>
        )}
        <LabelSetup preferredLength={active?.composed.layout.preferredLengthMm} />
        <TypeSystems />
        <Section title="Preflight" aside={items.length > 1 ? `${items.length - flagged.length} of ${items.length} clean` : undefined}>
          {active && <IssueList issues={active.composed.issues} />}
          {items.length > 1 && flagged.length > 0 && (
            <div className="field">
              <span>Other labels in this batch</span>
              <div className="chips">
                {flagged
                  .filter((f) => f !== active)
                  .map((f) => (
                    <button key={f.id} className="chip" onClick={() => setActive(f.id)} title={f.composed.issues[0]?.message}>
                      <span className={`sev-dot ${f.composed.issues.some((x) => x.severity === 'error') ? 'error' : 'warn'}`} style={{ marginRight: 5 }} />
                      {f.title}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </Section>
      </div>
      <div className="print-bar">
        <div className="line">
          <div className="stepper" aria-label="Copies">
            <button onClick={() => set('copies', Math.max(1, copies - 1))} aria-label="Fewer copies">
              −
            </button>
            <span className="num" aria-live="polite">
              {copies}×
            </span>
            <button onClick={() => set('copies', Math.min(99, copies + 1))} aria-label="More copies">
              +
            </button>
          </div>
          <button className={`btn ${confirming ? 'warn' : 'primary'}`} style={confirming ? { flex: 1, height: 36 } : undefined} onClick={print} disabled={!items.length || busy || offline || !printer}>
            <Icon.printer />
            {confirming ? `Print anyway (${errors} with errors)` : `Print ${total} ${total === 1 ? 'label' : 'labels'}`}
          </button>
          <button
            className="btn icon"
            style={{ height: 36, width: 36 }}
            title="Download the 300 dpi print raster as PNG"
            aria-label="Download PNG"
            disabled={!activeRec || !org}
            onClick={() => activeRec && org && downloadPng({ kindId, rec: activeRec, ks, locale, org, printer, now })}
          >
            <Icon.download />
          </button>
        </div>
        <div className={`note${offline ? ' bad' : ''}`}>
          {offline
            ? `${printer?.name} is offline. Choose another printer at the top.`
            : printer
              ? `On ${printer.name} (${printer.model}) · ${printer.loadedMedia} loaded`
              : 'No printer'}
          {!offline && <> · <span className="kbd">⌘P</span></>}
        </div>
        <div className="pdf-mode">
          <Segmented
            label="PDF output"
            value={pdfMode}
            onChange={(v) => set('pdfMode', v)}
            options={[
              { value: 'raster', label: 'Exact dots' },
              { value: 'vector', label: 'Vector' },
            ]}
          />
          <span>{pdfMode === 'raster' ? 'The dots as previewed. Print at 100 %.' : 'Outlines; the driver sets the dots. Codes stay exact.'}</span>
        </div>
      </div>
    </aside>
  );
}
