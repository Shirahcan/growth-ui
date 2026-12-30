import { createContext, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { useGrowth } from '../GrowthProvider';
import { FloatingMenu } from '../ui/FloatingMenu';
import { GrowthPortal } from '../ui/GrowthPortal';

/** The few pieces every everyday page is made of. Their looks are the `ge-*` classes at the end of styles.css. */

export type Tone = 'plain' | 'good' | 'act' | 'new';

export function Card({ title, says, children, level = 2 }: { title?: string; says?: ReactNode; children?: ReactNode; level?: 1 | 2 }) {
  const id = useId();
  const H = level === 1 ? 'h1' : 'h2';

  return (
    <section className="ge-card" aria-labelledby={title ? id : undefined}>
      {title ? <H id={id} className="ge-h">{title}</H> : null}
      {says ? <p className="ge-sub">{says}</p> : null}
      {children}
    </section>
  );
}

export function Rows({ children, label }: { children: ReactNode; label?: string }) {
  return <ul className="ge-rows" aria-label={label}>{children}</ul>;
}

/** At the end of a line the rest stands behind three dots. Anywhere else (a card, a page) it is a button with words. */
const OnALine = createContext(false);

export function AtTheEndOfALine({ children }: { children: ReactNode }) {
  return <OnALine.Provider value>{children}</OnALine.Provider>;
}

export function Row({ name, says, pill, children, wide = false }: { name: ReactNode; says?: ReactNode; pill?: ReactNode; children?: ReactNode; /** Its button stands under the words on a phone. */ wide?: boolean }) {
  return (
    <li className={`ge-row${wide ? ' ge-row-wide' : ''}`}>
      <div className="ge-grow">
        {pill}
        <b>{name}</b>
        {says ? <span className="ge-soft">{says}</span> : null}
      </div>
      <AtTheEndOfALine>{children}</AtTheEndOfALine>
    </li>
  );
}

export function Pill({ tone = 'plain', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`ge-pill ge-${tone}`}>{children}</span>;
}

export function Say({ title, tone, children }: { title?: string; tone?: 'warn' | 'ok'; children?: ReactNode }) {
  return (
    <div className={`ge-say${tone ? ` ge-say-${tone}` : ''}`} role={tone === 'warn' ? 'alert' : undefined}>
      {title ? <b>{title}</b> : null}
      {children}
    </div>
  );
}

/** A few numbers side by side, each with its words. Null: it is not known, and says so. */
export function Numbers({ items }: { items: { n: number | string | null; says: string }[] }) {
  return (
    <dl className="ge-nums">
      {items.map((i) => <div key={i.says}><dt>{i.says}</dt><dd>{i.n === null ? 'Not known' : typeof i.n === 'string' ? i.n : i.n.toLocaleString('en-US')}</dd></div>)}
    </dl>
  );
}

type Look = 'go' | 'line' | 'danger' | 'text';

export function Press({ look = 'line', busy = false, children, ...rest }: { look?: Look; busy?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...rest} disabled={rest.disabled || busy} aria-busy={busy || undefined} className={look === 'text' ? 'ge-text' : `ge-btn ge-btn-${look}`}>
      {children}
    </button>
  );
}

/** The same look for something that leads to another page. */
export function Go({ look = 'line', to, children }: { look?: Look; to: string; children: ReactNode }) {
  const { Link } = useGrowth();

  return <Link href={to} className={look === 'text' ? 'ge-text' : `ge-btn ge-btn-${look}`}>{children}</Link>;
}

export function Acts({ children }: { children: ReactNode }) {
  return <div className="ge-acts">{children}</div>;
}

export function Chips<T extends string>({ label, value, options, onChange }: { label: string; value: T | null; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <div className="ge-chips" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} className={`ge-chip${o.value === value ? ' ge-on' : ''}`} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Big choices: each a card with what it means. `many`: more than one may be taken. A choice with `to` is a way on. */
export function Picks<T extends string>({ label, options, taken = [], many = false, onTake }: {
  label: string;
  options: { value: T; label: string; says?: string; to?: string; off?: boolean }[];
  taken?: T[];
  many?: boolean;
  onTake?: (value: T) => void;
}) {
  const { Link } = useGrowth();
  const words = (o: { label: string; says?: string }) => <><b>{o.label}</b>{o.says ? <span className="ge-soft">{o.says}</span> : null}</>;

  return (
    <div className="ge-picks" role="group" aria-label={label}>
      {options.map((o) => {
        const on = taken.includes(o.value);
        if (o.to) return <Link key={o.value} href={o.to} className="ge-pick">{words(o)}</Link>;

        return (
          <button key={o.value} type="button" role={many ? 'checkbox' : 'radio'} aria-checked={on} disabled={o.off} className={`ge-pick${on ? ' ge-on' : ''}`} onClick={() => onTake?.(o.value)}>
            {words(o)}
          </button>
        );
      })}
    </div>
  );
}

export function Field({ label, need = false, hint, refused, children }: { label: string; need?: boolean; hint?: ReactNode; refused?: string | null; children: (id: string) => ReactNode }) {
  const id = useId();

  return (
    <div className="ge-field-of">
      <label htmlFor={id} className="ge-label">
        {label}
        {need ? <span className="ge-star" title="Needed"> *</span> : null}
      </label>
      {children(id)}
      {refused ? <p className="ge-refused" role="alert">{refused}</p> : hint ? <p className="ge-sub">{hint}</p> : null}
    </div>
  );
}

export const FIELD = 'ge-field';

export function Steps({ at, of }: { at: number; of: number }) {
  return <div className="ge-steps" role="img" aria-label={`Step ${at} of ${of}`}>{Array.from({ length: of }, (_, i) => <i key={i} className={i < at ? 'ge-on' : ''} />)}</div>;
}

export interface DotsItem {
  label: string;
  to?: string;
  act?: () => void;
  red?: boolean;
  hidden?: boolean;
}

/**
 * What else can be done with something. Three dots at the end of a line; on a card or a page a white button that says "More", because
 * dots by themselves there look like a mistake and say nothing (owner, 30 December 2026). One thing left there is a button with its own name.
 */
export function Dots({ about, items }: { about: string; items: DotsItem[] }) {
  const { Link } = useGrowth();
  const line = useContext(OnALine);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const shown = [...items.filter((i) => !i.hidden && !i.red), ...items.filter((i) => !i.hidden && i.red)];
  if (shown.length === 0) return null;
  const only = shown.length === 1 ? shown[0] : undefined;
  if (!line && only) {
    if (only.to) return <Go to={only.to}>{only.label}</Go>;

    return <button type="button" className={`ge-btn ge-btn-line${only.red ? ' ge-red' : ''}`} onClick={() => only.act?.()}>{only.label}</button>;
  }

  return (
    <>
      <button ref={button} type="button" className={line ? 'ge-dots' : 'ge-btn ge-btn-line'} aria-label={`More for: ${about}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {line
          ? <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden><circle cx="12" cy="5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="19" r="1.8" /></svg>
          : 'More'}
      </button>
      <FloatingMenu anchor={button} open={open} onClose={() => setOpen(false)}>
        {shown.map((i) => i.to
          ? <span key={i.label} role="menuitem" className="ge-menu-item"><Link href={i.to}>{i.label}</Link></span>
          : <button key={i.label} type="button" role="menuitem" className={`ge-menu-item${i.red ? ' ge-red' : ''}`} onClick={() => { setOpen(false); i.act?.(); }}>{i.label}</button>)}
      </FloatingMenu>
    </>
  );
}

/** A question in front of the page: its words scroll on a short screen, its buttons stay. */
export function Win({ title, says, onClose, children, acts }: { title: string; says?: ReactNode; onClose: () => void; children?: ReactNode; acts: ReactNode }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    document.addEventListener('keydown', esc);
    // The portal draws a moment later.
    const frame = requestAnimationFrame(() => box.current?.focus());

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', esc);
      before?.focus?.();
    };
  }, []);

  return (
    <GrowthPortal>
      <div className="ge-veil" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id} className="ge-win">
          <div className="ge-win-words">
            <h2 id={id} className="ge-h">{title}</h2>
            {says ? <p className="ge-sub">{says}</p> : null}
            {children}
          </div>
          <div className="ge-win-acts">{acts}</div>
        </div>
      </div>
    </GrowthPortal>
  );
}

export function Bones({ what, cards = 1 }: { what: string; cards?: number }) {
  return (
    <div className="ge-stack" role="status" aria-label={`Loading ${what}`}>
      {Array.from({ length: cards }, (_, i) => <div key={i} className="ge-card" aria-hidden="true"><div className="ge-bone" style={{ width: `${70 - i * 10}%`, marginTop: 0 }} /><div className="ge-bone" /><div className="ge-bone" style={{ width: '80%' }} /></div>)}
    </div>
  );
}

export function NotLoaded({ what, says = 'What we wrote and planned is safe.', again }: { what: string; says?: string; again: () => void }) {
  return <Card title={`${what} did not load`} says={says}><Acts><Press look="go" onClick={again}>Try again</Press></Acts></Card>;
}

export const Mid = ({ children }: { children: ReactNode }) => <div className="ge-mid">{children}</div>;
