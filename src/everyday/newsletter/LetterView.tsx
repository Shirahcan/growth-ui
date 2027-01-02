import { useCallback, useRef, useState } from 'react';
import { Chips } from '../parts';
import type { Letter } from './types';

type Look = 'computer' | 'phone' | 'words';
const START = 160;
/** How wide the email is laid out in each look, whatever the window it is looked at in. */
const WIDE = { computer: 640, phone: 375 };

/** On a phone the email is first shown as a phone gets it. */
const firstLook = (): Look =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 767px)').matches ? 'phone' : 'computer';

/**
 * The email as it arrives. Its links do not lead anywhere from here, and nothing in it can run.
 *
 * It is laid out at the width of the look and then made smaller to fit, as a mail app does: laid out at the width of this
 * window, "On a computer" looked like the phone on a phone, and an email with columns was cut on its right side.
 */
export function LetterView({ letter }: { letter: Letter }) {
  const [look, setLook] = useState<Look>(firstLook);
  // A page is never shorter than its frame, so the frame starts small and grows to what is in it.
  const [tall, setTall] = useState(START);
  /** What the email itself takes, where that is more than the look gives it. */
  const [needs, setNeeds] = useState(0);
  const [room, setRoom] = useState(0);
  const watching = useRef<ResizeObserver | null>(null);

  const measured = useCallback((box: HTMLDivElement | null) => {
    watching.current?.disconnect();
    if (!box) return;
    setRoom(box.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    watching.current = new ResizeObserver(() => setRoom(box.clientWidth));
    watching.current.observe(box);
  }, []);

  const change = (to: Look) => {
    if (to === look) return;
    setTall(START);
    setNeeds(0);
    setLook(to);
  };
  const width = look === 'words' ? 0 : Math.max(WIDE[look], needs, look === 'computer' ? room : 0);
  const size = room > 0 && width > room ? room / width : 1;

  return (
    <div className="ge-letter">
      <Chips<Look> label="How to look at it" value={look} onChange={change} options={[{ value: 'computer', label: 'On a computer' }, { value: 'phone', label: 'On a phone' }, ...(letter.text ? [{ value: 'words' as const, label: 'In plain words' }] : [])]} />
      <div className={`ge-letter-of${look === 'phone' ? ' ge-letter-phone' : ''}`}>
        <div className="ge-letter-head">
          <span className="ge-soft">From {letter.from}</span>
          <b>{letter.subject || 'Without a subject'}</b>
          {letter.preheader ? <span className="ge-soft">{letter.preheader}</span> : null}
        </div>
        {look === 'words' ? <p className="ge-words ge-letter-words" tabIndex={0}>{letter.text}</p> : (
          <div ref={measured} className="ge-letter-room" style={{ height: Math.ceil(tall * size) }}>
            <iframe
              key={look}
              title={look === 'phone' ? 'The email on a phone' : 'The email on a computer'}
              sandbox="allow-same-origin"
              srcDoc={letter.html}
              className="ge-letter-frame"
              style={{ width, height: tall, transform: size < 1 ? `scale(${size})` : undefined }}
              onLoad={(e) => {
                const page = e.currentTarget.contentDocument;
                // A link would open inside this small frame.
                page?.addEventListener('click', (click) => click.preventDefault());
                setNeeds(page?.documentElement.scrollWidth ?? 0);
                setTall(Math.min(6000, Math.max(START, page?.documentElement.scrollHeight ?? 480)));
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
