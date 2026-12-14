import { createContext, useContext, useState, type CSSProperties, type ReactNode } from 'react';

import { cut, googleText, headed, linkedinArticleBlocks, linkedinPostText, list, markdownBlocks, readMinutes, str, type ArticleBlock } from './compose';

/**
 * The four destination previews, drawn 1:1 from the reference studio's frames (liFrame, gbpFrame, liArt, the Medium
 * story) with its editor-side cut-offs: LinkedIn shows 210 characters before "...see more", Google 80 before "More".
 * Presentational only: the fields in, the destination's look out. The brand is the product's own (never a name here).
 */

export type FrameWidth = 'desktop' | 'mobile';

export interface FrameBrand {
  name: string;
  /** A square logo the product serves (https); absent: the name's initial on the accent. */
  logo?: string | null;
  accent?: string;
}

export interface FrameProps {
  fields: Record<string, unknown>;
  brand: FrameBrand;
  width?: FrameWidth;
}

const MOBILE = 375;
const ACCENT = '#625FFB';

/** Each channel's frame, by its kind (pml-kit `ChannelChecks` / `LayoutDefinition::CHANNEL_KINDS`). Defined after the frames below. */
export type ChannelKind = 'linkedin_post' | 'linkedin_article' | 'google_post' | 'medium';

export const CHANNEL_KINDS: readonly ChannelKind[] = ['linkedin_post', 'linkedin_article', 'google_post', 'medium'];

export function isChannelKind(kind: string): kind is ChannelKind {
  return (CHANNEL_KINDS as readonly string[]).includes(kind);
}

function Shell({ bg, width, max, children }: { bg: string; width: FrameWidth; max: number; children: ReactNode }) {
  return (
    <div style={{ background: bg, padding: 18 }} data-width={width}>
      <div style={{ maxWidth: width === 'mobile' ? MOBILE : max, margin: '0 auto' }}>{children}</div>
    </div>
  );
}

function Avatar({ brand, size, round }: { brand: FrameBrand; size: number; round: boolean }) {
  const box: CSSProperties = { width: size, height: size, borderRadius: round ? '50%' : 8, flex: 'none', overflow: 'hidden', display: 'grid', placeItems: 'center', background: brand.accent || ACCENT, color: '#fff', fontWeight: 800, fontSize: Math.round(size * 0.42) };

  return brand.logo ? <img src={brand.logo} alt="" width={size} height={size} style={{ ...box, background: '#fff', objectFit: 'contain' }} /> : <div style={box} aria-hidden>{(brand.name || '?').charAt(0).toUpperCase()}</div>;
}

function Picture({ fields, ratio, placeholder }: { fields: Record<string, unknown>; ratio: string; placeholder: string }) {
  const url = str(fields, 'image_url');
  const style: CSSProperties = { display: 'block', width: '100%', aspectRatio: ratio, objectFit: 'cover', border: 0 };

  return url ? (
    <img src={url} alt={str(fields, 'image_alt')} style={style} />
  ) : (
    <div style={{ ...style, background: 'linear-gradient(135deg,#1E1B7B,#625FFB 60%,#A5A8FA)', color: '#fff', fontSize: 12, padding: 12, boxSizing: 'border-box' }}>{placeholder}</div>
  );
}

/** The feed text with the destination's expander. */
/**
 * A frame drawn as a still picture (a template card's thumbnail, which is itself a button): "More" and the links draw as
 * text, so a card never holds a button or a link inside its own button (invalid HTML, and a hydration error).
 */
const StillContext = createContext(false);

export function StillFrame({ children }: { children: ReactNode }) {
  return <StillContext.Provider value>{children}</StillContext.Provider>;
}

/** A frame's link: a real link in a live frame, its look alone in a still one. */
function FrameLink({ href, style, children }: { href: string | undefined; style: CSSProperties; children: ReactNode }) {
  if (useContext(StillContext)) return <span style={style}>{children}</span>;

  return (
    <a href={href} target="_blank" rel="noopener noreferrer" style={style}>
      {children}
    </a>
  );
}

function Expandable({ text, at, more, moreColor, empty }: { text: string; at: number; more: string; moreColor: string; empty: string }) {
  const still = useContext(StillContext);
  const [open, setOpen] = useState(false);
  const { shown, more: cutOff } = cut(text, at);

  if (text === '') return <span style={{ color: '#666' }}>{empty}</span>;

  return (
    <>
      {open ? text : shown}
      {cutOff && !open ? (
        <>
          {more === 'More' ? '… ' : ' '}
          {still ? (
            <span style={{ color: moreColor }}>{more}</span>
          ) : (
            <button type="button" onClick={() => setOpen(true)} style={{ border: 0, background: 'none', padding: 0, color: moreColor, font: 'inherit', cursor: 'pointer', outline: 'none' }}>
              {more}
            </button>
          )}
        </>
      ) : null}
    </>
  );
}

const REACTIONS = (
  <div style={{ display: 'flex', justifyContent: 'space-around', borderTop: '1px solid #E0DFDC', padding: '10px 6px', fontSize: 13, fontWeight: 600, color: '#666' }}>
    <span>👍 Like</span>
    <span>💬 Comment</span>
    <span>🔁 Repost</span>
    <span>➤ Send</span>
  </div>
);

function FeedCard({ brand, text, children }: { brand: FrameBrand; text: string; children?: ReactNode }) {
  return (
    <div style={{ background: '#fff', borderRadius: 10, border: '1px solid #E0DFDC', overflow: 'hidden' }}>
      <div style={{ display: 'flex', gap: 10, padding: '14px 16px 6px', alignItems: 'center' }}>
        <Avatar brand={brand} size={48} round={false} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 14, color: '#191919' }}>{brand.name}</div>
          <div style={{ fontSize: 12, color: '#666' }}>Company page</div>
          <div style={{ fontSize: 12, color: '#666' }}>Now · 🌐</div>
        </div>
      </div>
      <div style={{ padding: '6px 16px 12px', fontSize: 14, lineHeight: 1.5, color: '#191919', whiteSpace: 'pre-line' }}>
        <Expandable text={text} at={210} more="…see more" moreColor="#666" empty="Your post shows here." />
      </div>
      {children}
      {REACTIONS}
    </div>
  );
}

/** LinkedIn feed post: the first 210 characters before "...see more", then the picture and the reactions. */
export function LinkedInPostFrame({ fields, brand, width = 'desktop' }: FrameProps) {
  return (
    <Shell bg="#F3F2EF" width={width} max={555}>
      <div style={{ fontFamily: 'Inter,Arial,sans-serif' }}>
        <FeedCard brand={brand} text={linkedinPostText(fields)}>
          <Picture fields={fields} ratio="1.91/1" placeholder="Cover image" />
        </FeedCard>
      </div>
    </Shell>
  );
}

function ArticleBody({ blocks, size, color, family }: { blocks: ArticleBlock[]; size: number; color: string; family?: string }) {
  return (
    <>
      {blocks.map((b, i) =>
        b.kind === 'h2' ? (
          <h2 key={i} style={{ fontFamily: 'Inter,Arial,sans-serif', fontSize: family ? 24 : 22, lineHeight: 1.3, color, margin: family ? '38px 0 10px' : '28px 0 10px', fontWeight: 700 }}>{b.text}</h2>
        ) : b.kind === 'ul' ? (
          <ul key={i} style={{ fontFamily: family, fontSize: size, lineHeight: 1.7, color, margin: '0 0 22px', paddingLeft: 26 }}>
            {(b.items ?? []).map((t, j) => <li key={j}>{t}</li>)}
          </ul>
        ) : (
          <p key={i} style={{ fontFamily: family, fontSize: size, lineHeight: 1.7, color, margin: family ? '0 0 22px' : '0 0 16px' }}>{b.text}</p>
        ),
      )}
    </>
  );
}

const today = () => new Date().toLocaleDateString('en-CA', { day: 'numeric', month: 'long', year: 'numeric' });

/** LinkedIn article: the share post with its article card in the feed, then the article page itself. */
export function LinkedInArticleFrame({ fields, brand, width = 'desktop' }: FrameProps) {
  const blocks = linkedinArticleBlocks(fields);
  const take = list<string>(fields, 'takeaways').filter((t) => typeof t === 'string' && t.trim() !== '');
  const words = [str(fields, 'hook'), str(fields, 'problem'), ...headed(fields, 'sections').map((s) => s.body)].join(' ');
  const P = (t: string) => <p style={{ fontSize: 17, lineHeight: 1.7, color: '#191919', margin: '0 0 16px' }}>{t}</p>;

  return (
    <div style={{ fontFamily: 'Inter,Arial,sans-serif', display: 'grid', gap: 18 }}>
      <Shell bg="#F3F2EF" width={width} max={555}>
        <FeedCard brand={brand} text={str(fields, 'share')}>
          <div style={{ margin: '0 14px 12px', border: '1px solid #E2E8F0', borderRadius: 8, overflow: 'hidden', background: '#F8FAFC' }}>
            <Picture fields={fields} ratio="16/9" placeholder="Cover image" />
            <div style={{ padding: '10px 14px' }}>
              <b style={{ fontSize: 14, color: '#0F172A' }}>{str(fields, 'headline') || 'Article headline'}</b>
              <div style={{ fontSize: 12, color: '#64748B' }}>{brand.name} on LinkedIn · {readMinutes(words)} min read</div>
            </div>
          </div>
        </FeedCard>
      </Shell>
      <div style={{ background: '#fff', padding: '0 0 40px' }}>
        <div style={{ maxWidth: width === 'mobile' ? MOBILE : 744, margin: '0 auto' }}>
          <Picture fields={fields} ratio="16/9" placeholder="Cover image" />
          <div style={{ padding: '24px 22px 0' }}>
            <h1 style={{ fontSize: width === 'mobile' ? 26 : 34, lineHeight: 1.25, color: '#191919', margin: '0 0 18px' }}>{str(fields, 'headline') || 'Article headline'}</h1>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 24 }}>
              <Avatar brand={brand} size={48} round />
              <div>
                <b style={{ fontSize: 15, color: '#191919' }}>{brand.name}</b>
                <div style={{ fontSize: 13, color: '#666' }}>{today()}</div>
              </div>
            </div>
            <ArticleBody blocks={blocks} size={17} color="#191919" />
            {take.length ? (
              <div style={{ background: '#F3F2EF', borderRadius: 8, padding: '16px 20px', margin: '24px 0' }}>
                <b style={{ fontSize: 16, color: '#191919' }}>Key takeaways</b>
                <ul style={{ margin: '8px 0 0', paddingLeft: 20, fontSize: 16, lineHeight: 1.7 }}>{take.map((t, i) => <li key={i}>{t}</li>)}</ul>
              </div>
            ) : null}
            {str(fields, 'portify') ? P(str(fields, 'portify')) : null}
            {str(fields, 'question') ? P(str(fields, 'question')) : null}
            {str(fields, 'source_url') ? (
              <p style={{ fontSize: 17, margin: '0 0 16px' }}>
                Read the full guide: <FrameLink href={str(fields, 'source_url')} style={{ color: '#0A66C2', fontWeight: 600 }}>{str(fields, 'source_url')}</FrameLink>
              </p>
            ) : null}
            <p style={{ fontSize: 15, color: '#0A66C2' }}>{str(fields, 'hashtags')}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Google Business Profile update: 80 characters before "More", then the pill button. */
export function GoogleUpdateFrame({ fields, brand, width = 'desktop' }: FrameProps) {
  const kind = str(fields, 'kind') || 'update';
  const label = kind.charAt(0).toUpperCase() + kind.slice(1);
  const dated = kind !== 'update' && (str(fields, 'start') || str(fields, 'end'));

  return (
    <Shell bg="#F1F3F4" width={width} max={420}>
      <div style={{ fontFamily: 'Roboto,Arial,sans-serif', background: '#fff', borderRadius: 12, boxShadow: '0 1px 3px rgba(0,0,0,.2)', overflow: 'hidden' }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '12px 14px' }}>
          <Avatar brand={brand} size={40} round />
          <div>
            <div style={{ fontWeight: 600, fontSize: 14, color: '#202124' }}>{brand.name}</div>
            <div style={{ fontSize: 12, color: '#70757A' }}>{label} · Just now</div>
          </div>
        </div>
        <Picture fields={fields} ratio="4/3" placeholder="Photo" />
        {kind !== 'update' && str(fields, 'title') ? <b style={{ display: 'block', fontSize: 15, padding: '12px 14px 0', color: '#202124' }}>{str(fields, 'title')}</b> : null}
        {dated ? <div style={{ fontSize: 13, color: '#5F6368', padding: '2px 14px 0' }}>{[str(fields, 'start'), str(fields, 'end')].filter(Boolean).join(' to ')}</div> : null}
        <div style={{ padding: '12px 14px 6px', fontSize: 14, lineHeight: 1.55, color: '#202124', whiteSpace: 'pre-line' }}>
          <Expandable text={googleText(fields)} at={80} more="More" moreColor="#1A73E8" empty="Post text shows here." />
        </div>
        {str(fields, 'button') ? (
          <div style={{ padding: '6px 14px 14px' }}>
            <FrameLink href={str(fields, 'link') || undefined} style={{ display: 'inline-block', color: '#1A73E8', fontWeight: 600, fontSize: 14, textDecoration: 'none', border: '1px solid #DADCE0', borderRadius: 18, padding: '7px 16px', whiteSpace: 'nowrap' }}>
              {str(fields, 'button')}
            </FrameLink>
          </div>
        ) : null}
      </div>
    </Shell>
  );
}

/** Medium story: title, subtitle, byline, cover, the story in a serif, then its tags. */
export function MediumStoryFrame({ fields, brand, width = 'desktop' }: FrameProps) {
  const body = str(fields, 'body');
  const tags = list<string>(fields, 'tags').filter((t) => typeof t === 'string' && t.trim() !== '');
  const sans = 'Inter,Arial,sans-serif';

  return (
    <div style={{ background: '#fff', padding: '34px 22px 50px' }}>
      <div style={{ maxWidth: width === 'mobile' ? MOBILE : 680, margin: '0 auto' }}>
        <h1 style={{ fontFamily: sans, fontSize: width === 'mobile' ? 30 : 40, lineHeight: 1.2, letterSpacing: '-.02em', color: '#242424', margin: '0 0 12px', fontWeight: 800 }}>{str(fields, 'title') || 'Story title'}</h1>
        {str(fields, 'subtitle') ? <p style={{ fontFamily: sans, fontSize: 21, lineHeight: 1.5, color: '#6B6B6B', margin: '0 0 24px' }}>{str(fields, 'subtitle')}</p> : null}
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 26, fontFamily: sans, borderBottom: '1px solid #F2F2F2', paddingBottom: 18 }}>
          <Avatar brand={brand} size={44} round />
          <div>
            <div style={{ fontSize: 15, color: '#242424' }}><b>{brand.name}</b></div>
            <div style={{ fontSize: 14, color: '#6B6B6B' }}>{readMinutes(body)} min read · {today()}</div>
          </div>
        </div>
        {str(fields, 'image_url') ? <div style={{ marginBottom: 30 }}><Picture fields={fields} ratio="16/9" placeholder="" /></div> : null}
        <ArticleBody blocks={markdownBlocks(body)} size={20} color="#242424" family="Georgia,'Times New Roman',serif" />
        {tags.length ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 20, fontFamily: sans }}>
            {tags.map((t) => <span key={t} style={{ background: '#F2F2F2', borderRadius: 999, padding: '6px 14px', fontSize: 14, color: '#242424' }}>{t}</span>)}
          </div>
        ) : null}
      </div>
    </div>
  );
}
