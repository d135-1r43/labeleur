import { Fragment, useEffect, useState } from 'react';
import { LEGAL, LEGAL_PATHS, showsLegal, type LegalLang, type LegalPageId } from '../legal';
import { Segmented } from './controls';
import { Mark } from './icons';

/** Makes the web and mail addresses in a text clickable. */
function Linked({ text }: { text: string }) {
  return text.split(/(https:\/\/[^\s]+|[\w.]+@[\w-]+\.\w+)/).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part.startsWith('https:') ? part : `mailto:${part}`}>
        {part.replace('https://', '')}
      </a>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

/** Links to the legal pages, on installations that have them. */
export function LegalLinks({ className, role, newTab }: { className?: string; role?: string; newTab?: boolean }) {
  if (!showsLegal(location.hostname)) return null;
  const target = newTab ? { target: '_blank', rel: 'noopener' } : {};
  return (
    <>
      <a className={className} role={role} href={LEGAL_PATHS.imprint} {...target}>
        Impressum
      </a>
      <a className={className} role={role} href={LEGAL_PATHS.privacy} {...target}>
        Datenschutz
      </a>
    </>
  );
}

/** /impressum and /datenschutz: open to everyone, signed in or not. */
export function LegalPage({ page }: { page: LegalPageId }) {
  const [lang, setLang] = useState<LegalLang>(() => (navigator.language.toLowerCase().startsWith('de') ? 'de' : 'en'));
  const { title, intro, sections } = LEGAL[page][lang];
  useEffect(() => {
    document.title = `${title} · Labeleur`;
  }, [title]);
  return (
    <div className="lp">
      <header className="lp-nav">
        <a className="brand" href="/" aria-label="Labeleur">
          <Mark />
          Labeleur
        </a>
        <Segmented
          label="Sprache / Language"
          value={lang}
          onChange={setLang}
          options={[
            { value: 'de', label: 'Deutsch' },
            { value: 'en', label: 'English' },
          ]}
        />
      </header>
      <main>
        <article className="lp-legal" lang={lang}>
          <h1>{title}</h1>
          {intro && <p>{intro}</p>}
          {sections.map((s) => (
            <section key={s.title}>
              <h2>{s.title}</h2>
              {s.text.map((t) => (
                <p key={t}>
                  <Linked text={t} />
                </p>
              ))}
              {s.list && (
                <ul>
                  {s.list.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </article>
      </main>
      <footer className="lp-footer">
        <a href="/">Labeleur</a>
        <nav>
          <LegalLinks />
        </nav>
      </footer>
    </div>
  );
}
