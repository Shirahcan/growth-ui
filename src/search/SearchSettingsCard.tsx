import { useEffect, useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { unwrap, type Envelope } from '../plan/types';
import { Button, Card, Field, INPUT, LoadError, Loading } from '../ui/primitives';

interface SearchSettings {
  property: string | null;
  site_urls: string[];
  configured: boolean;
  last_day: string | null;
}

/**
 * Where the product's Google search numbers come from (shared growth infra, 2026-12-16): its Search Console property
 * and the addresses that are its own pages. Settings an admin owns, so a new domain is fixed here, without a deploy.
 */
export function SearchSettingsCard() {
  const { request, notify, onError, canEdit } = useGrowth();
  const [settings, setSettings] = useState<SearchSettings | null>(null);
  const [property, setProperty] = useState('');
  const [urls, setUrls] = useState('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    request<Envelope<{ settings: SearchSettings }>>('GET', 'search/settings')
      .then((b) => {
        if (!live) return;
        const s = unwrap(b).settings;
        setSettings(s);
        setProperty(s.property ?? '');
        setUrls(s.site_urls.join('\n'));
      })
      .catch((e) => {
        if (!live) return;
        setFailed(true);
        onError(e);
      });

    return () => {
      live = false;
    };
  }, [request, onError]);

  async function save() {
    setSaving(true);
    try {
      const site_urls = urls.split(/[\n,]+/).map((u) => u.trim()).filter(Boolean);
      const s = unwrap(await request<Envelope<{ settings: SearchSettings }>>('PUT', 'search/settings', { property: property.trim(), site_urls })).settings;
      setSettings(s);
      notify('Saved. The numbers fill in on the next daily read.');
    } catch (e) {
      onError(e);
    } finally {
      setSaving(false);
    }
  }

  if (failed && !settings) return <LoadError message="The Google search settings could not be loaded." />;
  if (!settings) return <Loading />;

  return (
    <Card>
      <div className="gr-stack">
        <div>
          <h2 className="gr-section-title">Google search</h2>
          <p className="gr-hint">
            {settings.configured
              ? settings.last_day ? `Connected. Google's figures up to ${settings.last_day}.` : 'Connected. The first figures arrive after the next daily read.'
              : 'Not set up yet: the Search page shows nothing until both fields are filled in.'}
          </p>
        </div>
        <Field label="Search Console property" hint={'A domain property ("sc-domain:shirah.co") or a URL-prefix one.'}>
          {(id) => <input id={id} className={INPUT} value={property} disabled={!canEdit} onChange={(e) => setProperty(e.target.value)} />}
        </Field>
        <Field label="This site's addresses" hint="One per line: the start of every address that is one of this site's pages.">
          {(id) => <textarea id={id} className={INPUT} rows={3} value={urls} disabled={!canEdit} onChange={(e) => setUrls(e.target.value)} />}
        </Field>
        {canEdit ? <div><Button tone="primary" disabled={saving || !property.trim() || !urls.trim()} onClick={() => void save()}>{saving ? 'Saving…' : 'Save'}</Button></div> : null}
      </div>
    </Card>
  );
}
