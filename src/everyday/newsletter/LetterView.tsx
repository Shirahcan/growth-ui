import { useState } from 'react';
import { Chips } from '../parts';
import type { Letter } from './types';

type Look = 'computer' | 'phone' | 'words';
const START = 160;

/** The email as it arrives. Its links do not lead anywhere from here, and nothing in it can run. */
export function LetterView({ letter }: { letter: Letter }) {
  const [look, setLook] = useState<Look>('computer');
  // A page is never shorter than its frame, so the frame starts small and grows to what is in it.
  const [tall, setTall] = useState(START);

  return (
    <div className="ge-letter">
      <Chips<Look> label="How to look at it" value={look} onChange={(l) => { if (l !== look) setTall(START); setLook(l); }} options={[{ value: 'computer', label: 'On a computer' }, { value: 'phone', label: 'On a phone' }, ...(letter.text ? [{ value: 'words' as const, label: 'In plain words' }] : [])]} />
      <div className={`ge-letter-of${look === 'phone' ? ' ge-letter-phone' : ''}`}>
        <div className="ge-letter-head">
          <span className="ge-soft">From {letter.from}</span>
          <b>{letter.subject || 'Without a subject'}</b>
          {letter.preheader ? <span className="ge-soft">{letter.preheader}</span> : null}
        </div>
        {look === 'words' ? <p className="ge-words ge-letter-words" tabIndex={0}>{letter.text}</p> : (
          <iframe
            key={look}
            title={look === 'phone' ? 'The email on a phone' : 'The email on a computer'}
            sandbox="allow-same-origin"
            srcDoc={letter.html}
            className="ge-letter-frame"
            style={{ height: tall }}
            onLoad={(e) => {
              const page = e.currentTarget.contentDocument;
              // A link would open inside this small frame.
              page?.addEventListener('click', (click) => click.preventDefault());
              setTall(Math.min(6000, Math.max(START, page?.documentElement.scrollHeight ?? 480)));
            }}
          />
        )}
      </div>
    </div>
  );
}
