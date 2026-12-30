/** A post on its way to the blog: what goes, what goes with it, and what is looked at first. */

export interface GoingPost {
  uuid: string;
  title: string;
  status: 'draft' | 'scheduled' | 'published' | 'unpublished';
  address: string | null;
  says?: string | null;
  audience?: string | null;
  /** First seen by readers. */
  since: string | null;
  at: string | null;
  /** Its day came, and something kept it back. */
  held: string | null;
  email: {
    uuid: string;
    subject: string;
    people: number;
    went: { status: string; at: string | null } | null;
    goes_with: boolean;
    /** Why the email could not leave now. */
    stops: string | null;
  };
}

/** A sentence nobody licensed may say, and where it stands. */
export interface NotToSay {
  path: number[] | null;
  /** A detail of the post (`title`), when it does not stand on the page. */
  field: string | null;
  words: string;
  rule: string;
}

export interface Finding {
  source: string;
  severity: 'block' | 'warn' | 'info';
  rule: string;
  message: string;
  excerpt?: string | null;
  suggestion?: string | null;
  part?: string | { key?: string } | null;
  /** Another page of the same sign-up page, when it stands there. */
  page?: string | null;
}

export interface BeforeTheBlog {
  numbers: { all: number; with_page: number; pages: string[] };
  links: { all: number; broken: string[]; unsure: string[] };
  said: NotToSay[];
  findings: Finding[];
  ready: boolean;
  google: {
    address: string | null;
    title: string;
    line: string;
    limits: { title_max: number; meta_min: number; meta_max: number };
    asked: { words: string; title: boolean; start: boolean; text: boolean }[];
  };
}

/** The page says each of these in its own words; a rule it does not know keeps the service's. */
const SAID: Record<string, { name: string; says?: string }> = {
  empty_body: { name: 'Nothing is written yet', says: 'Add a part, and write in it' },
  'readiness.title': { name: 'It has no title yet', says: 'Call it what somebody would type to find it' },
  'readiness.answer_length': { name: 'The short answer is not the right length', says: '15 to 60 words. Google and the assistants quote it' },
  'readiness.author': { name: 'Nobody is named as its writer', says: 'A named person is trusted more' },
  'readiness.facts_dated': { name: 'A number has no day to look at it again', says: 'Fees and times change. Give each one a day' },
  'readiness.no_check_markers': { name: 'A number is still to look up', says: 'It is marked in the words' },
  'readiness.meta_length': { name: 'The line in Google is too short or too long', says: 'Google cuts it, or writes its own' },
  'readiness.reader_questions': { name: 'Fewer than three questions are answered', says: 'Google likes to show them' },
  'readiness.next_step': { name: 'Nothing is offered at the end', says: 'Somebody who read it to the end wants to know what now' },
  'readiness.category': { name: 'It has no subject', says: 'People look through the blog by subject' },
  no_form: { name: 'There is nowhere to sign up', says: 'Add the form where people leave their address' },
  'page.slug': { name: 'It has no address yet', says: 'Where our sign-up pages live is not set' },
  'page.deliverable_kind': { name: 'The file they get is missing', says: 'The page promises one, and there is nothing to send' },
  'page.ends_at': { name: 'Its last day has passed', says: 'Choose a later one, or none' },
  'email.open_check': { name: 'Something is still to look up', says: 'It is marked in the words' },
  'layout.verify_marker': { name: 'A number is still to look up', says: 'It is marked in the words' },
};

/** What a finding asks for, as the person who writes it would say it. */
export function saidOf(f: Finding): { name: string; says?: string } {
  const words = f.excerpt ? `“${f.excerpt.length > 90 ? `${f.excerpt.slice(0, 88).trimEnd()}…` : f.excerpt}”` : undefined;
  if (f.rule === 'layout.unfilled' || f.rule === 'layout.sample') return { name: 'The template’s own words still stand there', says: words };
  if (f.rule === 'page_not_ready') return { name: `The page ${/^"(.+)" is/.exec(f.message)?.[1] ?? ''} is not ready yet`.replace('  ', ' '), says: 'Mark it ready, or hide it' };
  if (f.rule === 'layout.sample_heading') return { name: 'A title is still the template’s', says: words };
  if (f.rule === 'layout.verify_note') return { name: 'Something is still to look up', says: f.excerpt?.replace(/^VERIFY\s*:?\s*/i, '') || undefined };

  return SAID[f.rule] ?? { name: f.message, says: f.suggestion ?? undefined };
}

/** Other words in place of a sentence, or nothing in its place. Null: it does not stand there in one piece. */
export function swapSentence(html: string, sentence: string, instead: string | null): string | null {
  const safe = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rich = /<[a-z]/i.test(html);
  for (const words of rich ? [safe(sentence), sentence, safe(sentence).replace(/'/g, '&#39;').replace(/"/g, '&quot;')] : [sentence]) {
    const at = html.indexOf(words);
    if (at < 0) continue;
    const before = html.slice(0, at);
    const after = html.slice(at + words.length);
    const put = instead === null ? '' : rich ? safe(instead.trim()) : instead.trim();
    // Taken out, it leaves neither two spaces nor an empty paragraph.
    if (put === '') return `${before.replace(/ $/, '')}${after}`.replace(/<(p|li)(\s[^>]*)?>\s*<\/\1>/g, '');

    return `${before}${put}${after}`;
  }

  return null;
}
