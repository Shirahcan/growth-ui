import { useGrowth } from '../../GrowthProvider';
import { number } from '../words';

/** How much of each, the longest first: a name, its number, and a line as long as its share of the longest. */
export function Bars({ label, items }: { label: string; items: { key: string; name: string; n: number; to?: string }[] }) {
  const { Link } = useGrowth();
  const most = Math.max(1, ...items.map((i) => i.n));

  return (
    <ul className="ge-bars" aria-label={label}>
      {items.map((i) => (
        <li key={i.key}>
          <span className="ge-grow">{i.to ? <Link href={i.to} className="ge-link">{i.name}</Link> : i.name}</span>
          <b>{number(i.n)}</b>
          <div className="ge-bar" aria-hidden="true"><i style={{ width: `${Math.round((i.n / most) * 100)}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
