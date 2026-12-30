import { useGrowth } from '../../GrowthProvider';
import { useEveryday, usePlace, useRead, type Place } from '../host';
import { Bones, Card, Go, Mid, NotLoaded, Pill, Row, Rows } from '../parts';
import { count, number, quoted, when } from '../words';

interface Counts {
  offers: { count: number; example: string | null };
  stories: { count: number; usable: number };
  authors: number;
  subjects: { count: number; examples: string[] };
  pages: number;
  arrives: { overall: string; at: string } | null;
}

export const useBackToMadeOf = () => ({ label: 'What our writing is made of', href: useEveryday().href('made_of') });

/** Everything that is kept once, and stands in all we write. */
export function MadeOf() {
  const { href } = useEveryday();
  const { words } = useGrowth();
  const { data, failed, again } = useRead<{ made_of: Counts }>('everyday/made-of');
  usePlace('What our writing is made of', 'Change it once here, and it changes everywhere', { label: 'Templates', href: href('templates') });
  if (data === null) return failed ? <NotLoaded what="This page" again={again} /> : <Mid><Bones what="what our writing is made of" cards={2} /></Mid>;
  const m = data.made_of;
  // No colon: the hidden words are read apart from "Open", so a colon stands alone between two spaces.
  const open = (to: Place, what: string) => <Go look="text" to={href(to)}>Open<span className="ge-hidden"> {what}</span></Go>;
  const stories = m.stories.count === 0 ? 'None yet. Each needs a yes in writing' : `${number(m.stories.count)}. ${m.stories.usable === 0 ? 'None can be used yet' : `${number(m.stories.usable)} can be used`}`;

  return (
    <Mid>
      <Card>
        <Rows label="What our writing is made of">
          <Row name="What we offer at the end of a post" says={m.offers.count === 0 ? 'Nothing yet' : `${number(m.offers.count)}${m.offers.example ? `, for example ${quoted(m.offers.example)}` : ''}`}>{open('offers', 'What we offer at the end of a post')}</Row>
          <Row name="Stories of clients" says={stories}>{open('stories', 'Stories of clients')}</Row>
          <Row name="Who writes" says={m.authors === 0 ? 'Nobody yet' : `${count(m.authors, 'name', 'names')} under our posts`}>{open('authors', 'Who writes')}</Row>
          <Row name="Subjects of the blog" says={m.subjects.count === 0 ? 'None yet' : `${number(m.subjects.count)}${m.subjects.examples.length > 0 ? `, for example ${m.subjects.examples.map(quoted).join(' and ')}` : ''}`}>{open('subjects', 'Subjects of the blog')}</Row>
          <Row name="Welcome emails" says="What somebody new gets by itself">{open('welcome', 'Welcome emails')}</Row>
          <Row name="Our name, logo and colours" says="On every post, email and picture">{open('brand', 'Our name, logo and colours')}</Row>
          <Row name={`Official pages ${words.assistant} reads`} says={m.pages === 0 ? 'None yet' : `${number(m.pages)}, by itself all day`}>{open('sources', 'Official pages')}</Row>
          <Row
            name="Do our emails arrive?"
            says={m.arrives === null ? 'Not looked at yet' : `Looked at ${when(m.arrives.at)}`}
            pill={m.arrives === null ? null : m.arrives.overall === 'green' ? <Pill tone="good">Good</Pill> : <Pill tone="act">{m.arrives.overall === 'red' ? 'Some may not' : 'Something to look at'}</Pill>}
          >{open('arrives', 'Do our emails arrive?')}</Row>
        </Rows>
      </Card>
      <Card title="Set in Settings">
        <Rows label="Set in Settings">
          <Row wide name="How many emails a day, our postal address, what people can choose to hear about" says="Newsletters and posts"><Go to={href('letter_settings')}>Open Settings</Go></Row>
        </Rows>
      </Card>
    </Mid>
  );
}
