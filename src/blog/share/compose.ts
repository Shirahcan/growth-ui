/**
 * The channel pieces as their destination receives them: what "Copy post text" / "Copy article" puts on the
 * clipboard, and what the frames draw. Pure: the same fields always give the same words.
 */

type Fields = Record<string, unknown>;

export function str(f: Fields, key: string): string {
  const v = f[key];

  return typeof v === 'string' ? v.trim() : '';
}

export function list<T = unknown>(f: Fields, key: string): T[] {
  const v = f[key];

  return Array.isArray(v) ? (v as T[]) : [];
}

export interface HeadedPart {
  heading: string;
  body: string;
}

export function headed(f: Fields, key: string): HeadedPart[] {
  return list<Partial<HeadedPart>>(f, key)
    .filter((p) => p && typeof p === 'object')
    .map((p) => ({ heading: String(p.heading ?? '').trim(), body: String(p.body ?? '').trim() }))
    .filter((p) => p.heading !== '' || p.body !== '');
}

/** The [VERIFY ...] marker the author settles before posting. */
export const VERIFY = /\[VERIFY[^\]]*\]/i;

/** The LinkedIn feed post, in reading order: hook, pain, scenario, insights, data point, where the product fits, question, hashtags. */
export function linkedinPostText(f: Fields): string {
  const data = str(f, 'data_stat') ? `${str(f, 'data_stat')}${str(f, 'data_source') ? ` (Source: ${str(f, 'data_source')})` : ''}` : '';
  const insights = headed(f, 'insights').map((i) => (i.heading ? `${i.heading}\n${i.body}` : i.body));

  return [str(f, 'hook'), str(f, 'pain'), str(f, 'scenario'), ...insights, data, str(f, 'portify'), str(f, 'question'), str(f, 'hashtags')]
    .filter((s) => s !== '')
    .join('\n\n');
}

/** The Google Business update: its text (the button and link are the profile's own fields). */
export function googleText(f: Fields): string {
  return str(f, 'text');
}

export interface ArticleBlock {
  kind: 'h2' | 'p' | 'ul';
  text: string;
  items?: string[];
}

/** The LinkedIn article's body blocks: hook, problem, sections, then the product and the question. */
export function linkedinArticleBlocks(f: Fields): ArticleBlock[] {
  const paras = (text: string): ArticleBlock[] => text.split(/\n{2,}/).map((t) => t.trim()).filter(Boolean).map((t) => ({ kind: 'p' as const, text: t }));
  const out: ArticleBlock[] = [...paras(str(f, 'hook')), ...paras(str(f, 'problem'))];
  for (const s of headed(f, 'sections')) {
    if (s.heading) out.push({ kind: 'h2', text: s.heading });
    out.push(...paras(s.body));
  }

  return out;
}

/** A Medium story's Markdown (## subheadings, "- " bullets, paragraphs) as blocks. Nothing else is interpreted. */
export function markdownBlocks(md: string): ArticleBlock[] {
  const out: ArticleBlock[] = [];
  for (const chunk of md.split(/\n{2,}/)) {
    const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
    const first = lines[0];
    if (first === undefined) continue;
    if (lines.every((l) => /^[-*]\s+/.test(l))) {
      out.push({ kind: 'ul', text: '', items: lines.map((l) => l.replace(/^[-*]\s+/, '')) });
    } else if (/^#{1,3}\s+/.test(first)) {
      out.push({ kind: 'h2', text: first.replace(/^#{1,3}\s+/, '') });
      if (lines.length > 1) out.push({ kind: 'p', text: lines.slice(1).join(' ') });
    } else {
      out.push({ kind: 'p', text: lines.join(' ') });
    }
  }

  return out;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function blocksHtml(blocks: ArticleBlock[]): string {
  return blocks
    .map((b) => (b.kind === 'h2' ? `<h2>${esc(b.text)}</h2>` : b.kind === 'ul' ? `<ul>${(b.items ?? []).map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : `<p>${esc(b.text)}</p>`))
    .join('');
}

function blocksText(blocks: ArticleBlock[]): string {
  return blocks.map((b) => (b.kind === 'ul' ? (b.items ?? []).map((i) => `- ${i}`).join('\n') : b.text)).join('\n\n');
}

export interface RichCopy {
  html: string;
  text: string;
}

/** "Copy article" for a LinkedIn article: formatted text with headings, takeaways, the product, the question, the link and tags. */
export function linkedinArticleCopy(f: Fields): RichCopy {
  const blocks = linkedinArticleBlocks(f);
  const take = list<string>(f, 'takeaways').filter((t) => typeof t === 'string' && t.trim() !== '');
  const tail: ArticleBlock[] = [str(f, 'portify'), str(f, 'question')].filter(Boolean).map((t) => ({ kind: 'p' as const, text: t }));
  const link = str(f, 'source_url');
  const takeBlocks: ArticleBlock[] = take.length ? [{ kind: 'h2', text: 'Key takeaways' }, { kind: 'ul', text: '', items: take }] : [];
  const all = [...blocks, ...takeBlocks, ...tail];
  const linkHtml = link ? `<p>Read the full guide: <a href="${esc(link)}">${esc(link)}</a></p>` : '';
  const tags = str(f, 'hashtags');

  return {
    html: `<h1>${esc(str(f, 'headline'))}</h1>${blocksHtml(all)}${linkHtml}${tags ? `<p>${esc(tags)}</p>` : ''}`,
    text: [str(f, 'headline'), blocksText(all), link ? `Read the full guide: ${link}` : '', tags].filter(Boolean).join('\n\n'),
  };
}

/** "Copy article" for Medium: the title, subtitle, story and the canonical link note. */
export function mediumCopy(f: Fields): RichCopy {
  const blocks = markdownBlocks(str(f, 'body'));

  return {
    html: `<h1>${esc(str(f, 'title'))}</h1>${str(f, 'subtitle') ? `<h3>${esc(str(f, 'subtitle'))}</h3>` : ''}${blocksHtml(blocks)}`,
    text: [str(f, 'title'), str(f, 'subtitle'), blocksText(blocks)].filter(Boolean).join('\n\n'),
  };
}

/** The reference's cut: the first `at` characters, then the expander. */
export function cut(text: string, at: number): { shown: string; more: boolean } {
  return text.length > at ? { shown: text.slice(0, at), more: true } : { shown: text, more: false };
}

/** Rough read time, as LinkedIn shows it on the article card (230 words a minute). */
export function readMinutes(text: string): number {
  const words = text.trim() === '' ? 0 : text.trim().split(/\s+/).length;

  return Math.max(1, Math.round(words / 230));
}
