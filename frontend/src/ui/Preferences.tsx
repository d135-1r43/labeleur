import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ENTITIES, hostOf, isUri, type EntityDef } from '../db/entities';
import { useDb } from '../db/store';
import { renderVector } from '../engine/render';
import { kindById } from '../kinds';
import type { KindId } from '../kinds/types';
import { compose } from '../state/compose';
import { brandName, brandOf, useStore } from '../state/store';
import type { Brand } from '../api/types';
import type { Bitmap } from '../engine/bitmap';
import { apiKeysApi, membersApi, type ApiKey, type Invitation, type Member } from '../api/http';
import { countryName, SUPPORTED_COUNTRIES } from '../kinds/address/address';
import { toDots } from '../engine/bitmap';
import { Field, TextInput } from './controls';
import { Icon } from './icons';

const PREVIEW = { w: 236, h: 132 };

/** The label this entity prints, set from its first record with the current settings. */
function MiniLabel({ kindId, entity }: { kindId: KindId; entity: EntityDef }) {
  const ks = useStore((s) => s.kinds[kindId]);
  const locale = useStore((s) => s.locale);
  const first = useDb((d) => d.collections[entity.id][0]);
  const org = useStore((s) => brandOf(s.brands, first));
  const ref = useRef<HTMLCanvasElement>(null);
  const composed = useMemo(() => {
    if (!org) return null;
    const rec = first ?? { id: 'preview', ...entity.blank() };
    return compose({ kindId, rec, ks, locale, org, now: new Date() });
  }, [kindId, entity, first, ks, locale, org]);
  const frame = composed?.frame;
  const scale = frame ? Math.min((PREVIEW.w - 24) / frame.wMm, (PREVIEW.h - 24) / frame.hMm, 4) : 1;
  const w = frame ? frame.wMm * scale : 0;
  const h = frame ? frame.hMm * scale : 0;

  useLayoutEffect(() => {
    const c = ref.current;
    if (!c || !composed) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const ctx = c.getContext('2d')!;
    ctx.scale(dpr, dpr);
    renderVector(ctx, composed.layout.ops, composed.frame, scale);
  }, [composed, w, h, scale]);

  if (!frame) return null;
  const radius = frame.shape === 'round' ? '50%' : frame.shape === 'continuous' ? '1px' : `${Math.min(6, 1.5 * scale)}px`;
  return (
    <figure className="mini">
      <canvas ref={ref} style={{ width: w, height: h, borderRadius: radius }} aria-hidden />
      <figcaption>
        {frame.media.id} · {frame.media.name}
      </figcaption>
    </figure>
  );
}

const LOGO_PREVIEW_H = 56;

/** The logo as the printer will print it: black dots, no greys. */
function LogoDots({ logo }: { logo?: Bitmap }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c || !logo) return;
    const h = Math.min(LOGO_PREVIEW_H * 2, logo.h);
    const w = Math.max(1, Math.round((logo.w * h) / logo.h));
    const bits = toDots(logo, w, h);
    c.width = w;
    c.height = h;
    const img = c.getContext('2d')!.createImageData(w, h);
    for (let i = 0; i < bits.length; i++) {
      const v = bits[i] ? 20 : 255;
      img.data.set([v, v, v, 255], i * 4);
    }
    c.getContext('2d')!.putImageData(img, 0, 0);
  }, [logo]);
  if (!logo) return <div className="logo-empty">No logo</div>;
  return <canvas ref={ref} className="logo-dots" style={{ height: LOGO_PREVIEW_H, aspectRatio: `${logo.w} / ${logo.h}` }} aria-label="The logo, as printed" />;
}

function LogoField({ brand }: { brand: Brand }) {
  const hasLogo = !!brand.logo;
  const setLogo = useStore((s) => s.setLogo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = (file: File | null) => {
    setBusy(true);
    setError(null);
    setLogo(brand.id, file)
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(false));
  };
  return (
    <div className="logo-field">
      <LogoDots logo={brand.logo} />
      <div className="logo-actions">
        <label className={`btn small${busy ? ' disabled' : ''}`}>
          {hasLogo ? 'Replace logo' : 'Upload logo'}
          <input
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml"
            hidden
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) run(file);
            }}
          />
        </label>
        {hasLogo && (
          <button className="btn ghost small" disabled={busy} onClick={() => run(null)}>
            Remove
          </button>
        )}
        <small className={error ? 'bad' : undefined}>{error ?? 'Printed on case labels and asset tags. SVG or PNG, black on white works best; up to 2 MB.'}</small>
      </div>
    </div>
  );
}

const countries = [...SUPPORTED_COUNTRIES].sort((a, b) => countryName(a, 'en').localeCompare(countryName(b, 'en')));

/** Name, address and logo of one brand identity. */
function BrandForm({ brand }: { brand: Brand }) {
  const edit = useStore((s) => s.editBrand);
  const makeDefault = useStore((s) => s.makeDefaultBrand);
  const remove = useStore((s) => s.removeBrand);
  const saveError = useStore((s) => s.brandError);
  const used = useDb((d) => Object.values(d.collections).reduce((n, recs) => n + recs.filter((r) => r.brandId === brand.id).length, 0));
  const fallback = useStore((s) => brandOf(s.brands));
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const a = brand.address;
  const setAddress = (patch: Partial<typeof a>) => edit(brand.id, { address: { ...a, ...patch } });
  const run = (action: Promise<void>) => {
    setBusy(true);
    setError(null);
    action.catch((e: Error) => setError(e.message)).finally(() => setBusy(false));
  };
  const line = [a.street && `${a.street} ${a.houseNumber ?? ''}`.trim(), [a.postalCode, a.city].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  return (
    <>
      <div className="row">
        <Field label="Name of the person, company or band">
          <TextInput value={brand.name} autoFocus={!brand.name} onChange={(v) => edit(brand.id, { name: v, address: { ...a, company: v || undefined } })} />
        </Field>
        <Field label="Country">
          <select className="select" value={a.country} onChange={(e) => setAddress({ country: e.target.value })}>
            {countries.map((c) => (
              <option key={c} value={c}>
                {countryName(c, 'en')}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="row street">
        <Field label="Street">
          <TextInput value={a.street} onChange={(v) => setAddress({ street: v || undefined })} />
        </Field>
        <Field label="No.">
          <TextInput value={a.houseNumber} onChange={(v) => setAddress({ houseNumber: v || undefined })} />
        </Field>
      </div>
      <div className="row pc">
        <Field label="Postcode">
          <TextInput value={a.postalCode} onChange={(v) => setAddress({ postalCode: v || undefined })} />
        </Field>
        <Field label="Town or city">
          <TextInput value={a.city} onChange={(v) => setAddress({ city: v || undefined })} />
        </Field>
      </div>
      {/* Not a <label> like Field: it holds several buttons. */}
      <div className="field">
        <span>Logo</span>
        <LogoField brand={brand} />
      </div>
      <p className="explain">
        {error || saveError ? <span className="bad">Not saved. {error ?? saveError}</span> : line ? <>Printed as: {[brand.name, line].filter(Boolean).join(' · ')}</> : 'No return address yet.'}
      </p>
      <div className="brand-actions">
        {brand.default ? (
          <small>The default: new labels get this identity.</small>
        ) : confirming ? (
          <>
            <small>{used ? `Its ${used === 1 ? 'label goes' : `${used} labels go`} to ${fallback ? brandName(fallback) : 'the default'}.` : 'No label uses it.'}</small>
            <button className="btn small danger" disabled={busy} onClick={() => run(remove(brand.id))}>
              Remove identity
            </button>
            <button className="btn ghost small" onClick={() => setConfirming(false)}>
              Keep
            </button>
          </>
        ) : (
          <>
            <small>{used === 1 ? '1 label uses it.' : `${used || 'No'} labels use it.`}</small>
            <button className="btn small" disabled={busy} onClick={() => run(makeDefault(brand.id))}>
              Make default
            </button>
            <button className="btn ghost small danger" onClick={() => setConfirming(true)}>
              Remove
            </button>
          </>
        )}
      </div>
    </>
  );
}

/** Who labels print as: any number of brand identities, one of them the default. */
function BrandsCard() {
  const brands = useStore((s) => s.brands);
  const create = useStore((s) => s.createBrand);
  // Opens on the identity of the label being worked on.
  const [openId, setOpenId] = useState(() => {
    const { kinds, kindId } = useStore.getState();
    const rec = useDb.getState().collections[kindById(kindId).entity].find((r) => r.id === kinds[kindId].activeId);
    return brandOf(brands, rec)?.id;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = brands.find((b) => b.id === openId) ?? brandOf(brands);
  if (!open) return null;
  const add = () => {
    setBusy(true);
    setError(null);
    create()
      .then(
        (b) => setOpenId(b.id),
        (e: Error) => setError(e.message),
      )
      .finally(() => setBusy(false));
  };
  return (
    <article className="sender-card">
      <div className="content">
        <div className="head">
          <span className="name">Brand identities</span>
          <small>Who your labels print as: yourself, your company, your band. Each has its own name, return address and logo; you choose one on every label.</small>
        </div>
        <div className="chips" role="group" aria-label="Brand identities">
          {brands.map((b) => (
            <button key={b.id} className="chip" aria-pressed={b === open} onClick={() => setOpenId(b.id)}>
              {brandName(b)}
              {b.default && brands.length > 1 && ' · default'}
            </button>
          ))}
          <button className="chip keep" disabled={busy} onClick={add}>
            <Icon.plus /> New identity
          </button>
        </div>
        {error && <p className="explain bad">{error}</p>}
        <BrandForm key={open.id} brand={open} />
      </div>
    </article>
  );
}

/** Who shares the account. Inviting someone turns it into an organisation in which everyone may do everything. */
function PeopleCard() {
  const org = useStore((s) => brandOf(s.brands));
  const me = useStore((s) => s.me);
  const set = useStore((s) => s.set);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const load = () =>
    membersApi.all().then(
      (r) => (setMembers(r.members), setInvitations(r.invitations)),
      (e: Error) => setMessage({ text: e.message, bad: true }),
    );
  useEffect(() => void load(), []);

  const run = (action: Promise<unknown>, done?: string) => {
    setBusy(true);
    setMessage(null);
    return action
      .then(() => {
        if (done) setMessage({ text: done });
        return load();
      })
      .catch((e: Error) => setMessage({ text: e.message, bad: true }))
      .finally(() => setBusy(false));
  };
  const invite = (e: React.FormEvent) => {
    e.preventDefault();
    const to = email.trim();
    if (!to) return;
    setBusy(true);
    setMessage(null);
    membersApi
      .invite(to)
      .then((i) => {
        setEmail('');
        setMessage(i.emailSent ? { text: `Invitation sent to ${i.email}.` } : { text: `The email to ${i.email} could not be sent. Copy the link and send it yourself.`, bad: true });
        if (me && !me.organisation) set('me', { ...me, organisation: true });
        return load();
      })
      .catch((e: Error) => setMessage({ text: e.message, bad: true }))
      .finally(() => setBusy(false));
  };
  /** Back on an account of their own: the app starts over with it. */
  const leave = (id: string) => {
    setBusy(true);
    membersApi.remove(id).then(
      () => window.location.replace('/'),
      (e: Error) => (setMessage({ text: e.message, bad: true }), setBusy(false)),
    );
  };
  const copy = (i: Invitation) =>
    navigator.clipboard.writeText(i.link).then(() => {
      setCopied(i.token);
      setTimeout(() => setCopied(null), 1500);
    });

  const alone = members !== null && members.length <= 1 && invitations.length === 0;
  const name = org?.name || 'your organisation';
  return (
    <article className="sender-card">
      <div className="content">
        <div className="head">
          <span className="name">People</span>
          <small>{alone ? 'Invite someone to work on your labels with you. Your account becomes an organisation, and everyone in it can do everything.' : `Everyone in ${name} works on the same records, brand identities and settings, and can do everything.`}</small>
        </div>
        {members && (
          <ul className="people" aria-label="Members and invitations">
            {members.map((m) => (
              <li key={m.id}>
                <span className="who">
                  <b>{m.name ?? m.email ?? 'Unnamed'}{m.you && ' (you)'}</b>
                  {m.name && m.email && <small>{m.email}</small>}
                </span>
                {m.founder && members.length > 1 && <span className="tag" title="The organisation's data was this account's">Founder</span>}
                {!m.founder && (
                  <button
                    className="btn ghost small danger"
                    disabled={busy}
                    onClick={() => (m.you ? leave(m.id) : void run(membersApi.remove(m.id), `${m.name ?? m.email} was removed.`))}
                  >
                    {m.you ? 'Leave' : 'Remove'}
                  </button>
                )}
              </li>
            ))}
            {invitations.map((i) => (
              <li key={i.token}>
                <span className="who">
                  <b>{i.email}</b>
                  <small>Invited by {i.invitedBy} · valid until {new Date(i.expiresAt).toLocaleDateString()}</small>
                </span>
                <span className="tag pending">Pending</span>
                <button className="btn ghost small" onClick={() => void copy(i)} aria-live="polite">
                  {copied === i.token ? (
                    <>
                      <Icon.check /> Copied
                    </>
                  ) : (
                    'Copy link'
                  )}
                </button>
                <button className="btn ghost small danger" disabled={busy} onClick={() => void run(membersApi.revoke(i.token))}>
                  Withdraw
                </button>
              </li>
            ))}
          </ul>
        )}
        <form className="invite-form" onSubmit={invite}>
          <input className="input" type="email" required placeholder="name@example.com" aria-label="Email address to invite" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn small primary" type="submit" disabled={busy || !email.trim()}>
            Invite
          </button>
        </form>
        <p className="explain">
          {message ? (
            <span className={message.bad ? 'bad' : undefined} role="status">
              {message.text}
            </span>
          ) : (
            'The invitation goes out by email; the link is valid for 14 days. Only someone new to Labeleur can join: they create their account from the link.'
          )}
        </p>
      </div>
    </article>
  );
}

/** Tells Claude Code (or another MCP client) how to reach this Labeleur's /mcp server. */
function AssistantCard() {
  const origin = window.location.origin;
  const command = `claude mcp add --transport http --client-id labeleur-mcp --callback-port 33418 labeleur ${origin}/mcp`;
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard.writeText(command).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  return (
    <article className="sender-card assistant-card">
      <div className="content">
        <div className="head">
          <span className="name">AI assistant</span>
          <small>Let Claude Code make and find labels for you: “Make a sign: Kitchen, staff only”</small>
        </div>
        <ol className="steps">
          <li>
            In a terminal, add Labeleur to Claude Code:
            <div className="command">
              <code className="num">{command}</code>
              <button className="btn ghost small" onClick={copy} aria-live="polite">
                {copied ? (
                  <>
                    <Icon.check /> Copied
                  </>
                ) : (
                  'Copy'
                )}
              </button>
            </div>
          </li>
          <li>
            In Claude Code, type <code>/mcp</code>, choose <b>labeleur</b>, then <b>Authenticate</b>. Sign in with your Labeleur account in the browser window that opens.
          </li>
          <li>Ask for what you need. Claude works with your records and answers with a link to each label: open it here to print.</li>
        </ol>
        <p className="explain">
          Other MCP clients: server <span className="num">{origin}/mcp</span> (Streamable HTTP), OAuth client <span className="num">labeleur-mcp</span>, redirect to <span className="num">http://localhost:33418/callback</span>.
        </p>
      </div>
    </article>
  );
}

/** Personal API keys, for services and scripts that work with Labeleur as you. */
function ApiKeysCard() {
  const [keys, setKeys] = useState<ApiKey[] | null>(null);
  const [name, setName] = useState('');
  const [fresh, setFresh] = useState<ApiKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () => apiKeysApi.all().then(setKeys, (e: Error) => setError(e.message));
  useEffect(() => void load(), []);

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    setBusy(true);
    setError(null);
    apiKeysApi
      .create(n)
      .then((k) => {
        setName('');
        setFresh(k);
        return load();
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(false));
  };
  const revoke = (k: ApiKey) => {
    setBusy(true);
    setError(null);
    apiKeysApi
      .revoke(k.id)
      .then(() => {
        if (fresh?.id === k.id) setFresh(null);
        return load();
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(false));
  };
  const copy = (key: string) =>
    navigator.clipboard.writeText(key).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  const used = (k: ApiKey) => (k.lastUsedAt ? `last used ${new Date(k.lastUsedAt).toLocaleString()}` : 'never used');

  return (
    <article className="sender-card api-keys-card">
      <div className="content">
        <div className="head">
          <span className="name">API keys</span>
          <small>For services and scripts that work with your records: they call the API or the MCP server as you.</small>
        </div>
        {fresh?.key && (
          <div className="fresh-key" role="status">
            <span>Copy the key for “{fresh.name}” now. It is not shown again.</span>
            <div className="command">
              <code className="num">{fresh.key}</code>
              <button className="btn ghost small" onClick={() => void copy(fresh.key!)} aria-live="polite">
                {copied ? (
                  <>
                    <Icon.check /> Copied
                  </>
                ) : (
                  'Copy'
                )}
              </button>
            </div>
          </div>
        )}
        {keys && keys.length > 0 && (
          <ul className="people" aria-label="API keys">
            {keys.map((k) => (
              <li key={k.id}>
                <span className="who">
                  <b>{k.name}</b>
                  <small>
                    <span className="num">{k.prefix}…</span> · made {new Date(k.createdAt).toLocaleDateString()} · {used(k)}
                  </small>
                </span>
                <button className="btn ghost small danger" disabled={busy} onClick={() => revoke(k)}>
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        )}
        <form className="invite-form" onSubmit={create}>
          <input className="input" maxLength={80} required placeholder="What is it for? e.g. oc2 bridge" aria-label="Name of the new key" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn small primary" type="submit" disabled={busy || !name.trim()}>
            Make key
          </button>
        </form>
        <p className="explain">
          {error ? (
            <span className="bad">{error}</span>
          ) : (
            <>
              Send it as <span className="num">Authorization: Bearer lbl_…</span> to <span className="num">{window.location.origin}/api</span> or <span className="num">/mcp</span>. A key sees what you see; revoke it when it is no longer needed.
            </>
          )}
        </p>
      </div>
    </article>
  );
}

function EntityCard({ entity, lastOn }: { entity: EntityDef; lastOn: boolean }) {
  const prefs = useStore((s) => s.entities[entity.id]);
  const setEntity = useStore((s) => s.setEntity);
  const records = useDb((d) => d.collections[entity.id]);
  const reset = useDb((d) => d.reset);
  const [confirmReset, setConfirmReset] = useState(false);
  const kindId = entity.kinds[0];
  const labelName = entity.kinds.map((k) => kindById(k).name).join(', ');
  const linked = records.filter((r) => r.uri).length;
  const urlValid = !prefs.baseUrl || isUri(prefs.baseUrl);
  const example = records.find((r) => r.uri && prefs.baseUrl && r.uri.startsWith(prefs.baseUrl))?.uri ?? (prefs.baseUrl && urlValid ? `${prefs.baseUrl}…` : null);
  const count = `${records.length} ${records.length === 1 ? entity.noun : entity.plural}`;
  const system = prefs.name || hostOf(prefs.baseUrl);

  return (
    <article className={`entity-card${prefs.enabled ? '' : ' off'}`} aria-labelledby={`entity-${entity.id}`}>
      <div className="preview">
        <MiniLabel kindId={kindId} entity={entity} />
      </div>
      <div className="content">
        <label className="toggle head">
          <span className="label">
            <span id={`entity-${entity.id}`} className="name">
              {labelName}
            </span>
            <small>
              {prefs.enabled ? (
                <>
                  Prints {entity.name.toLowerCase()} · {count}
                  {prefs.baseUrl && records.length > 0 && <>, {linked === records.length ? 'all linked' : `${records.length - linked} not linked`}</>}
                </>
              ) : (
                <>Hidden from the sidebar. The {count} stay saved.</>
              )}
            </small>
          </span>
          <input type="checkbox" checked={prefs.enabled} disabled={lastOn} onChange={(e) => setEntity(entity.id, { enabled: e.target.checked })} />
          <span className="switch" aria-hidden title={lastOn ? 'One label type always stays on' : undefined} />
        </label>

        {prefs.enabled && (
          <>
            <div className="row system">
              <Field label="Leading system" hint="Owns these records">
                <TextInput value={prefs.name} placeholder={entity.system.name || 'e.g. CRM'} onChange={(v) => setEntity(entity.id, { name: v })} />
              </Field>
              <Field label="Record links start with" hint={!urlValid ? 'Not a complete address. Start with https://' : undefined}>
                <TextInput className="input num" value={prefs.baseUrl} invalid={!urlValid} placeholder="https://…" spellCheck={false} onChange={(v) => setEntity(entity.id, { baseUrl: v.trim() })} />
              </Field>
            </div>
            <p className="explain">
              {example ? (
                <>
                  Each {entity.noun} links to its original in {system}, for example
                  <span className="example num" title={example}>
                    {example}
                  </span>
                </>
              ) : (
                <>No leading system: {entity.name.toLowerCase()} live only in Labeleur.</>
              )}
            </p>
            <div className="actions">
              {confirmReset ? (
                <>
                  <span>Replace all {count} with the samples?</span>
                  <button className="btn small danger" onClick={() => (reset(entity.id), setConfirmReset(false))}>
                    Replace
                  </button>
                  <button className="btn ghost small" onClick={() => setConfirmReset(false)}>
                    Keep mine
                  </button>
                </>
              ) : (
                <button className="btn ghost small" onClick={() => setConfirmReset(true)}>
                  Restore sample {entity.plural}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </article>
  );
}

export function Preferences() {
  const open = useStore((s) => s.prefsOpen);
  const set = useStore((s) => s.set);
  const entities = useStore((s) => s.entities);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const onCount = ENTITIES.filter((e) => entities[e.id].enabled).length;
  return (
    <dialog ref={ref} className="prefs" aria-labelledby="prefs-title" onClose={() => set('prefsOpen', false)} onClick={(e) => e.target === ref.current && set('prefsOpen', false)}>
      <header>
        <h2 id="prefs-title">Preferences</h2>
        <button className="btn icon ghost" aria-label="Close" onClick={() => set('prefsOpen', false)}>
          <Icon.close />
        </button>
      </header>
      {open && (
        <div className="body">
          <BrandsCard />
          <PeopleCard />
          <AssistantCard />
          <ApiKeysCard />
          <div className="intro">
            <h3>Label types</h3>
            <p>Switch on the labels you print. Each one prints from its own list of records, which Labeleur keeps a copy of. Where those records are really maintained, in your CRM or inventory, is the leading system. Every record links back to it.</p>
            <ol className="flow" aria-label="How records flow">
              <li>Leading system</li>
              <li>Labeleur copy</li>
              <li>Printed label</li>
            </ol>
          </div>
          {ENTITIES.map((e) => (
            <EntityCard key={e.id} entity={e} lastOn={onCount === 1 && entities[e.id].enabled} />
          ))}
        </div>
      )}
      <footer>
        <span className="meta">Saved to your account as you type</span>
        <button className="btn primary" onClick={() => set('prefsOpen', false)}>
          Done
        </button>
      </footer>
    </dialog>
  );
}
