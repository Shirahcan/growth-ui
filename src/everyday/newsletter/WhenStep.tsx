import { useState } from 'react';
import { useRead } from '../host';
import { Acts, Field, FIELD, Picks, Press, Say } from '../parts';
import { moment } from '../words';

/** `now`, or the moment it leaves. */
export type Leaves = 'now' | string;

const two = (n: number) => String(n).padStart(2, '0');
const dateOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const hourSaid = (h: number, m = 0) => `${h % 12 === 0 ? 12 : h % 12}:${two(m)} ${h % 24 < 12 ? 'AM' : 'PM'}`;
const TIMES = Array.from({ length: 48 }, (_, i) => ({ value: `${two(Math.floor(i / 2))}:${i % 2 ? '30' : '00'}`, label: hourSaid(Math.floor(i / 2), i % 2 ? 30 : 0) }));

export const today = () => dateOf(new Date());

/** A stored moment as the two fields read it. */
export const dayHourOf = (iso: string | null): { date: string; time: string } => {
  if (iso === null) return { date: '', time: '09:00' };
  const d = new Date(iso);

  return { date: dateOf(d), time: `${two(d.getHours())}:${two(d.getMinutes())}` };
};

/** The moment they say, by the clock of whoever reads this page; null while no day is chosen. */
export const momentOf = (date: string, time: string): Date | null => {
  const at = date === '' ? null : new Date(`${date}T${time}:00`);

  return at === null || Number.isNaN(at.getTime()) ? null : at;
};

export function DayHour({ date, time, refused, onChange }: { date: string; time: string; refused?: string | null; onChange: (date: string, time: string) => void }) {
  const [first] = useState(today);

  return (
    <div className="ge-pair">
      <Field label="Day" need refused={refused}>{(id) => <input id={id} type="date" className={FIELD} min={first} value={date} onChange={(e) => onChange(e.target.value, time)} />}</Field>
      <Field label="Hour" need>{(id) => <select id={id} className={FIELD} value={time} onChange={(e) => onChange(date, e.target.value)}>{TIMES.some((t) => t.value === time) ? null : <option value={time}>{hourSaid(Number(time.slice(0, 2)), Number(time.slice(3)))}</option>}{TIMES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>}</Field>
    </div>
  );
}

/** The two hours in a row with the most first opens, in the clock of whoever reads this page. */
export function bestHours(utc: Record<string, number>, now = new Date()): { from: string; to: string } | null {
  const here = Array<number>(24).fill(0);
  for (const [h, n] of Object.entries(utc)) here[new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), Number(h))).getHours()]! += n;
  const pair = here.map((n, h) => n + here[(h + 1) % 24]!);
  const most = Math.max(...pair);
  if (most === 0) return null;
  const from = pair.indexOf(most);

  return { from: hourSaid(from), to: hourSaid((from + 2) % 24) };
}

export function WhenStep({ leaves, onLeaves, onDone, onBack }: { leaves: Leaves | null; onLeaves: (l: Leaves) => void; onDone: () => void; onBack: () => void }) {
  const opens = useRead<{ letters: number; hours: Record<string, number> }>('everyday/opens-by-hour');
  const [kind, setKind] = useState<'now' | 'day' | null>(leaves === null ? null : leaves === 'now' ? 'now' : 'day');
  const [{ date, time }, setDay] = useState(() => dayHourOf(leaves === 'now' ? null : leaves));
  const [refused, setRefused] = useState<string | null>(null);
  const best = opens.data && opens.data.letters > 0 ? bestHours(opens.data.hours) : null;
  const at = momentOf(date, time);

  function goOn() {
    if (kind === 'now') onLeaves('now');
    else if (at === null) return setRefused('Choose a day.');
    else if (at.getTime() < Date.now()) return setRefused('That time has passed. Choose a later one.');
    else onLeaves(at.toISOString());
    onDone();
  }

  return (
    <>
      <h2 className="ge-h">When?</h2>
      <Picks label="When" taken={kind ? [kind] : []} onTake={(k) => { setKind(k); setRefused(null); }} options={[
        { value: 'now', label: 'Now', says: 'It leaves 10 minutes after you press' },
        { value: 'day', label: 'On a day', says: kind === 'day' && at !== null ?`${moment(at.toISOString())}, by your clock` : 'You choose the day and the hour' },
      ]} />
      {kind === 'day' ? <DayHour date={date} time={time} refused={refused} onChange={(d, t) => { setDay({ date: d, time: t }); setRefused(null); }} /> : null}
      {best ? <Say>{opens.data?.letters === 1 ? 'The last one was' : `The last ${opens.data?.letters === 3 ? 'three' : 'two'} were`} opened most between {best.from} and {best.to}, by your clock.</Say> : null}
      <Acts><Press look="go" disabled={kind === null} onClick={goOn}>Go on</Press><Press look="text" onClick={onBack}>Go back</Press></Acts>
    </>
  );
}
