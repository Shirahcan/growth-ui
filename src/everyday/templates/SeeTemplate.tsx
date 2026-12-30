import { useState } from 'react';
import { canBeDrawn, TemplateWhole } from '../../blog/TemplateCards';
import { useGrowth } from '../../GrowthProvider';
import { asOfDate, type TemplateRow } from '../../templates/useTemplates';
import { useEveryday, usePlace } from '../host';
import { usePress } from '../people/Windows';
import { Acts, Bones, Card, Chips, Go, Mid, NotLoaded, Press, Say } from '../parts';
import { FOR_WHAT, TemplateDots, usedBy, usePicture, useShelf, WriteWith } from './pieces';

/** One template whole, as a reader gets it. Nothing is started by looking at it. */
export function SeeTemplate({ templateKey }: { templateKey: string }) {
  const { href } = useEveryday();
  const inUse = useShelf();
  const away = useShelf(true);
  const [width, setWidth] = useState<'desktop' | 'mobile'>('desktop');
  const here = inUse.rows?.find((t) => t.key === templateKey) ?? away.rows?.find((t) => t.key === templateKey) ?? null;
  const back = { label: 'Templates', href: href('templates') };
  usePlace(here?.name ?? 'A template', here ? `A template for ${FOR_WHAT[here.kind]}. Nothing is started by looking at it` : undefined, back);

  if (here === null) {
    if (inUse.failed || away.failed) return <NotLoaded what="The template" says="It is safe." again={() => { inUse.again(); away.again(); }} />;
    if (inUse.rows === null || away.rows === null) return <Bones what="the template" cards={2} />;

    return <Mid><Card title="This template is not here" says="It may have been made in another place, or its address is not right."><Acts><Go look="go" to={back.href}>All templates</Go></Acts></Card></Mid>;
  }
  const same = here.status === 'retired' ? [] : (inUse.rows ?? []).filter((t) => t.kind === here.kind);
  const at = same.findIndex((t) => t.key === here.key);
  const next = (by: number) => (same.length > 1 ? same[(at + by + same.length) % same.length] : undefined);

  return <Seen key={here.key} template={here} before={next(-1)} after={next(1)} width={width} onWidth={setWidth} onChanged={() => { inUse.again(); away.again(); }} />;
}

function Seen({ template: t, before, after, width, onWidth, onChanged }: { template: TemplateRow; before?: TemplateRow; after?: TemplateRow; width: 'desktop' | 'mobile'; onWidth: (w: 'desktop' | 'mobile') => void; onChanged: () => void }) {
  const { canEdit, request, notify } = useGrowth();
  const { href, go } = useEveryday();
  const picture = usePicture(t);
  const { busy, press } = usePress();
  const used = usedBy(t);
  const away = t.status === 'retired';

  return (
    <div className="ge-stack">
      <div className="ge-see-top">
        {before ? <Press aria-label={`The template before: ${before.name}`} onClick={() => go(href('template', before.key))}><span aria-hidden="true">←</span></Press> : null}
        <Chips label="How wide" value={width} onChange={onWidth} options={[{ value: 'desktop', label: 'Computer' }, { value: 'mobile', label: 'Phone' }]} />
        {after ? <Press aria-label={`The next template: ${after.name}`} onClick={() => go(href('template', after.key))}><span aria-hidden="true">→</span></Press> : null}
        {away ? null : <TemplateDots template={t} open={false} onAway={() => go(href('templates'))} />}
      </div>
      <Card>
        {away ? <Say title="It is put away">Nobody can start with it. What was written with it stays.</Say> : null}
        <p className="ge-sub" style={{ margin: 0 }}>
          {t.library?.description ? `${t.library.description} ` : ''}
          {used ? `Used by ${used}. A change here is for new ones; the ${used} ${t.used === 1 ? 'stays as it is' : 'stay as they are'}.` : t.used === 0 ? 'Nothing was written with it yet.' : ''}
          {t.library?.examples_as_of ? ` Its numbers were right on ${asOfDate(t.library.examples_as_of)}: look at them before you use them.` : ''}
        </p>
        <Acts>
          {away ? (canEdit ? <Press look="go" busy={busy} onClick={() => void press(async () => {
            await request('POST', `layouts/${encodeURIComponent(t.key)}/restore`);
            notify(`${t.name} is back.`);
            onChanged();
          })}>Bring it back</Press> : null) : (
            <>
              <WriteWith template={t} />
              {canEdit ? <Go to={href('template_edit', t.key)}>Change the template</Go> : null}
              {canEdit ? <Go look="text" to={href('template_new', `copy:${t.key}`)}>Make a copy</Go> : null}
            </>
          )}
        </Acts>
      </Card>
      {picture === undefined ? <Bones what="what a reader gets" /> : canBeDrawn(picture)
        ? <div className={`ge-whole ge-whole-${t.kind === 'email' || t.kind === 'post' || t.kind === 'page' ? t.kind : 'channel'}`}><TemplateWhole name={t.name} preview={picture} width={width} /></div>
        : <Card title="I cannot draw it just now" says="It is safe. You can still open it to see its parts."><Acts><Go to={href('template_edit', t.key)}>Open it</Go></Acts></Card>}
    </div>
  );
}
