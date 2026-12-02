'use client';

import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { api, getAbsoluteImageUrl } from '@/lib/api';
import { ComboDealsCarousel, type HomepageCombo } from '@/components/store/HomepageComboDeals';

interface Settings {
  enabled: boolean;
  limit: number;
  combo_ids: string[] | null;
}

interface Configuration {
  settings: Settings;
  selected: HomepageCombo[];
  featured: HomepageCombo[];
}

const endpoint = 'homepage/combo-deals/settings/';
const button = 'rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium enabled:hover:bg-slate-100 disabled:opacity-40';

export default function HomepageComboManager() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [known, setKnown] = useState<Record<string, HomepageCombo>>({});
  const [featured, setFeatured] = useState<HomepageCombo[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<HomepageCombo[]>([]);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api.get<{ data: Configuration }>(endpoint, { signal: controller.signal }).then(({ data }) => {
      const config = data.data;
      setSettings(config.settings);
      setFeatured(config.featured);
      setKnown(Object.fromEntries(config.selected.map((combo) => [combo.id, combo])));
    }).catch(() => {
      if (!controller.signal.aborted) setError('Could not load homepage combo settings.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  const manual = settings?.combo_ids != null;
  useEffect(() => {
    if (!manual) return;
    const controller = new AbortController();
    setSearching(true);
    setSearchError(false);
    setResults([]);
    const timer = window.setTimeout(async () => {
      try {
        const { data } = await api.get<{ data: HomepageCombo[] }>(endpoint, {
          params: { search: query.trim() }, signal: controller.signal,
        });
        if (!controller.signal.aborted) setResults(data.data);
      } catch {
        if (!controller.signal.aborted) setSearchError(true);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [manual, query]);

  if (loading) return <p role="status">Loading combo settings…</p>;
  if (!settings) return <p role="alert" className="text-red-700">{error}</p>;

  const ids = settings.combo_ids ?? [];
  const shown = (manual ? ids.flatMap((id) => known[id] ? [known[id]] : []) : featured).slice(0, settings.limit);
  const update = (values: Partial<Settings>) => {
    setNotice('');
    setError('');
    setSettings({ ...settings, ...values });
  };

  const move = (index: number, offset: number) => {
    const ordered = [...ids];
    [ordered[index], ordered[index + offset]] = [ordered[index + offset], ordered[index]];
    update({ combo_ids: ordered });
  };

  const publish = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const { data } = await api.put<{ data: Settings }>(endpoint, settings);
      setSettings(data.data);
      setNotice('Homepage combo settings published.');
    } catch (err) {
      const response = err as { response?: { data?: { combo_ids?: string[] } } };
      setError(response.response?.data?.combo_ids?.[0] ?? 'Could not publish homepage combo settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Homepage Combo Deals</h2>
        <p className="text-sm text-slate-600">Manage the carousel below the homepage promotional banner.</p>
      </div>
      <fieldset disabled={saving} className="space-y-5">
        <div className="flex flex-wrap items-end gap-4">
          <label className="flex items-center gap-2 self-center text-sm font-medium">
            <input type="checkbox" checked={settings.enabled} onChange={(event) => update({ enabled: event.target.checked })} />
            Show on homepage
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Selection
            <select className={button} value={manual ? 'manual' : 'featured'} onChange={(event) => update({ combo_ids: event.target.value === 'manual' ? [] : null })}>
              <option value="featured">Featured combos automatically</option>
              <option value="manual">Select combos manually</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Maximum displayed
            <input className={button} type="number" min={1} max={24} value={settings.limit} onChange={(event) => update({ limit: event.target.valueAsNumber || 0 })} />
          </label>
        </div>
        {manual && (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-4">
              <label className="grid gap-2 text-sm font-semibold">
                Find existing combos
                <input className={button} type="search" placeholder="Search by title or slug" value={query} onChange={(event) => setQuery(event.target.value)} />
              </label>
              {searching && <p role="status" className="mt-3 text-sm">Searching…</p>}
              {searchError && <p role="alert" className="mt-3 text-sm text-red-700">Search failed. Update the search to retry.</p>}
              {!searching && !searchError && results.length === 0 && <p className="mt-3 text-sm text-slate-600">No eligible combos found.</p>}
              <ul className="mt-2 max-h-64 divide-y divide-slate-100 overflow-auto">
                {results.map((combo) => (
                  <li key={combo.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    {combo.image && <img src={getAbsoluteImageUrl(combo.image)} alt="" className="h-10 w-10 shrink-0 object-contain" />}
                    <span className="flex-1">{combo.title}</span>
                    <button type="button" className={button} aria-label={`Add ${combo.title}`} disabled={ids.includes(combo.id) || ids.length >= 100}
                      onClick={() => { setKnown({ ...known, [combo.id]: combo }); update({ combo_ids: [...ids, combo.id] }); }}>
                      <Plus className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-semibold">Selected combos</h3>
              {ids.length === 0 && <p className="mt-2 text-sm text-slate-600">Select combos to set their homepage order.</p>}
              <ol className="mt-2 max-h-72 divide-y divide-slate-100 overflow-auto">
                {ids.map((id, index) => (
                  <li key={id} className="flex items-center gap-1 py-2 text-sm">
                    <span className="flex-1">{known[id]?.title ?? 'Unavailable combo'}</span>
                    <button type="button" className={button} aria-label="Move up" disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp className="h-4 w-4" /></button>
                    <button type="button" className={button} aria-label="Move down" disabled={index === ids.length - 1} onClick={() => move(index, 1)}><ArrowDown className="h-4 w-4" /></button>
                    <button type="button" className={button} aria-label="Remove from homepage" onClick={() => update({ combo_ids: ids.filter((value) => value !== id) })}><X className="h-4 w-4" /></button>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
        <div className="flex gap-2">
          <button type="button" className={button} aria-expanded={preview} onClick={() => setPreview(!preview)}>{preview ? 'Hide preview' : 'Preview'}</button>
          <button type="button" className="rounded-lg bg-[#006670] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40" disabled={saving || settings.limit < 1 || settings.limit > 24} onClick={publish}>
            {saving ? 'Publishing…' : 'Save and publish'}
          </button>
        </div>
      </fieldset>
      {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {preview && (
        <div className="overflow-hidden rounded-xl border border-slate-200">
          {settings.enabled && shown.length > 0 ? <ComboDealsCarousel combos={shown} preview /> : (
            <p className="p-4 text-sm text-slate-600">{settings.enabled ? 'No eligible combos are selected.' : 'The section is hidden.'}</p>
          )}
        </div>
      )}
    </div>
  );
}
