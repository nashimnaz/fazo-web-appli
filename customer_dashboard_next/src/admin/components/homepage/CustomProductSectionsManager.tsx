'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { api } from '@/lib/api';
import { CustomSectionCarousel, type CustomSectionSettings } from '@/components/store/CustomProductSections';
import type { ShowcaseProductItem } from '@/components/store/ShowcaseProductCard';

type Section = CustomSectionSettings & {
  status: 'draft' | 'published';
  is_enabled: boolean;
  display_order: number;
  selected_count?: number;
  updated_at?: string;
};
type Product = { id: string; name: string; sku: string; eligible?: boolean };
type Option = { id: string; name: string };
type Page<T> = { data: T[]; meta?: { total_pages: number } };
type Detail = Section & { products: Product[]; preview: ShowcaseProductItem[] };

const endpoint = 'homepage/custom-product-sections/manage/';
const palettes = [
  ['#F6FCF7', 'Very light green'], ['#E8F5F4', 'Light teal'],
  ['#FFFFFF', 'White'], ['#FEF9E7', 'Light yellow'],
] as const;
const placements = [
  ['daily-offers', 'After Daily Offers'], ['new-arrivals', 'After New Arrivals'],
  ['showcases', 'After Special Offers'], ['end', 'Before Why Shop With Us'],
] as const;
const field = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
const button = 'rounded-lg border border-slate-300 px-3 py-2 text-sm enabled:hover:bg-slate-100 disabled:opacity-40';
const primary = 'rounded-lg bg-[#006670] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40';
const blank: Section = {
  id: '', title: '', subtitle: '', slug: '', background_color: '#FFFFFF',
  placement: 'showcases', is_enabled: true, status: 'draft', display_order: 0,
};

function errorText(error: unknown, fallback: string) {
  return (error as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;
}

async function allOptions(endpointUrl: string, signal: AbortSignal): Promise<Option[]> {
  const list: Option[] = [];
  for (let page = 1;; page++) {
    const { data } = await api.get<Page<Option>>(endpointUrl, { params: { page, page_size: 100 }, signal });
    list.push(...data.data);
    if (page >= (data.meta?.total_pages ?? 1)) return list;
  }
}

export default function CustomProductSectionsManager() {
  const [sections, setSections] = useState<Section[]>([]);
  const [sectionPage, setSectionPage] = useState(1);
  const [sectionPages, setSectionPages] = useState(1);
  const [draft, setDraft] = useState<Section | null>(null);
  const [manualSlug, setManualSlug] = useState(false);
  const [selected, setSelected] = useState<Product[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [brands, setBrands] = useState<Option[]>([]);
  const [categories, setCategories] = useState<Option[]>([]);
  const [filters, setFilters] = useState({ search: '', brand: '', category: '', page: 1 });
  const [productPages, setProductPages] = useState(1);
  const [dragged, setDragged] = useState<string | null>(null);
  const [preview, setPreview] = useState<ShowcaseProductItem[] | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Section | null>(null);
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadSections = useCallback(async (page: number, signal?: AbortSignal) => {
    try {
      const { data } = await api.get<Page<Section>>(endpoint, { params: { page }, signal });
      setSections(data.data);
      setSectionPages(data.meta?.total_pages ?? 1);
    } catch (err) {
      if (!signal?.aborted) setError(errorText(err, 'Could not load custom sections.'));
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadSections(sectionPage, controller.signal);
    return () => controller.abort();
  }, [loadSections, sectionPage]);

  const editing = draft !== null;
  useEffect(() => {
    if (!editing) return;
    const controller = new AbortController();
    Promise.all([allOptions('brands/', controller.signal), allOptions('categories/', controller.signal)])
      .then(([brandOptions, categoryOptions]) => {
        setBrands(brandOptions);
        setCategories(categoryOptions);
      }).catch(() => { if (!controller.signal.aborted) setCatalogError('Could not load brand and category filters.'); });
    return () => controller.abort();
  }, [editing]);

  useEffect(() => {
    if (!editing) return;
    const controller = new AbortController();
    setSearching(true);
    setProducts([]);
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get<Page<Product>>('products/', {
          params: { ...filters, page_size: 24, skip_track: 1 },
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setProducts(data.data);
          setProductPages(data.meta?.total_pages ?? 1);
          setCatalogError('');
        }
      } catch {
        if (!controller.signal.aborted) setCatalogError('Could not load products.');
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [editing, filters]);

  function start(section: Section, items: Product[] = []) {
    setDraft(section);
    setManualSlug(Boolean(section.id));
    setSelected(items);
    setPreview(null);
    setCatalogError('');
    setError('');
    setNotice('');
  }

  async function open(section: Section) {
    setBusy(true);
    try {
      const { data } = await api.get<{ data: Detail }>(`${endpoint}${section.id}/`);
      start(data.data, data.data.products);
    } catch (err) {
      setError(errorText(err, 'Could not open this section.'));
    } finally { setBusy(false); }
  }

  function change(values: Partial<Section>) {
    setDraft((previous) => previous ? { ...previous, ...values } : previous);
    setPreview(null);
  }

  function changeSelection(items: Product[]) {
    setSelected(items);
    setPreview(null);
  }

  function move(id: string, position: number) {
    const ordered = [...selected];
    const origin = ordered.findIndex((product) => product.id === id);
    if (origin < 0 || position === origin || position < 0 || position >= ordered.length) return;
    const [item] = ordered.splice(origin, 1);
    ordered.splice(position, 0, item);
    changeSelection(ordered);
  }

  async function save() {
    if (!draft) return;
    setBusy(true);
    setError('');
    const { title, subtitle, slug, background_color, is_enabled, status, placement, display_order } = draft;
    const payload = { title, subtitle, slug, background_color, is_enabled, status, placement, display_order,
      product_ids: selected.map(({ id }) => id) };
    try {
      if (draft.id) await api.patch(`${endpoint}${draft.id}/`, payload);
      else await api.post(endpoint, payload);
      setDraft(null);
      setNotice(status === 'published' && is_enabled ? 'Section published.' : 'Section saved.');
      await loadSections(sectionPage);
    } catch (err) {
      setError(errorText(err, 'Could not save the custom section.'));
    } finally { setBusy(false); }
  }

  async function showPreview() {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post<{ data: ShowcaseProductItem[] }>(`${endpoint}preview/`, {
        product_ids: selected.map(({ id }) => id),
      });
      setPreview(data.data);
    } catch (err) {
      setError(errorText(err, 'Could not preview the section.'));
    } finally { setBusy(false); }
  }

  async function remove() {
    if (!deleteTarget) return;
    setBusy(true);
    setError('');
    try {
      await api.delete(`${endpoint}${deleteTarget.id}/`);
      setDeleteTarget(null);
      setNotice('Section deleted.');
      if (sections.length === 1 && sectionPage > 1) setSectionPage(sectionPage - 1);
      else await loadSections(sectionPage);
    } catch (err) {
      setError(errorText(err, 'Could not delete the section.'));
    } finally { setBusy(false); }
  }

  const updateFilter = (key: 'search' | 'brand' | 'category', value: string) =>
    setFilters((previous) => ({ ...previous, [key]: value, page: 1 }));
  const selectedIds = new Set(selected.map(({ id }) => id));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-slate-900">Custom Product Sections</h2>
        {!draft && <button className={primary} disabled={busy} onClick={() => start(blank)}>Add New Section</button>}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
      {!draft ? (
        <>
          {sections.length === 0 ? <p className="text-sm text-slate-600">No custom sections yet.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead><tr className="border-b text-slate-700">
                  {['Heading', 'Products', 'Background', 'Status', 'Visibility', 'Position', 'Collection URL', 'Updated', 'Actions'].map((heading) => <th key={heading} className="p-2">{heading}</th>)}
                </tr></thead>
                <tbody>{sections.map((section) => (
                  <tr className="border-b" key={section.id}>
                    <td className="p-2 font-medium">{section.title}</td><td className="p-2">{section.selected_count}</td>
                    <td className="whitespace-nowrap p-2"><span className="mr-2 inline-block h-4 w-4 rounded border align-middle" style={{ backgroundColor: section.background_color }} />{palettes.find(([value]) => value === section.background_color)?.[1]}</td>
                    <td className="p-2 capitalize">{section.status}</td><td className="p-2">{section.is_enabled ? 'Enabled' : 'Disabled'}</td>
                    <td className="p-2">{placements.find(([value]) => value === section.placement)?.[1]} · {section.display_order}</td>
                    <td className="p-2">/collections/{section.slug}</td><td className="whitespace-nowrap p-2">{section.updated_at ? new Date(section.updated_at).toLocaleDateString() : ''}</td>
                    <td className="whitespace-nowrap p-2"><button className={button} disabled={busy} onClick={() => open(section)}>Edit</button> <button className={button} disabled={busy} onClick={() => setDeleteTarget(section)}>Delete</button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          {sectionPages > 1 && <Pager page={sectionPage} pages={sectionPages} setPage={setSectionPage} />}
        </>
      ) : (
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <fieldset disabled={busy} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm font-medium">Heading<input className={field} required maxLength={160} value={draft.title} onChange={(event) => {
                const title = event.target.value;
                change(manualSlug ? { title } : { title, slug: title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') });
              }} /></label>
              <label className="grid gap-1 text-sm font-medium">Subtitle<input className={field} maxLength={280} value={draft.subtitle} onChange={(event) => change({ subtitle: event.target.value })} /></label>
              <label className="grid gap-1 text-sm font-medium">Collection slug<input className={field} maxLength={180} pattern="[A-Za-z0-9_\-]*" value={draft.slug} onChange={(event) => { setManualSlug(true); change({ slug: event.target.value }); }} /></label>
              <label className="grid gap-1 text-sm font-medium">Publication<select className={field} value={draft.status} onChange={(event) => change({ status: event.target.value as Section['status'] })}><option value="draft">Draft</option><option value="published">Published</option></select></label>
              <label className="grid gap-1 text-sm font-medium">Homepage position<select className={field} value={draft.placement} onChange={(event) => change({ placement: event.target.value as Section['placement'] })}>{placements.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label className="grid gap-1 text-sm font-medium">Order at this position<input type="number" min={0} step={1} className={field} value={draft.display_order} onChange={(event) => change({ display_order: Math.max(0, event.target.valueAsNumber || 0) })} /></label>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={draft.is_enabled} onChange={(event) => change({ is_enabled: event.target.checked })} /> Enable homepage visibility</label>
            <fieldset className="flex flex-wrap gap-2">
              <legend className="mb-2 text-sm font-semibold">Background color</legend>
              {palettes.map(([color, label]) => (
                <label key={color} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm" style={{ backgroundColor: color }}>
                  <input type="radio" name="background_color" value={color} checked={draft.background_color === color} onChange={() => change({ background_color: color })} />{label}
                </label>
              ))}
            </fieldset>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2 rounded-xl border p-3">
                <h3 className="font-semibold">Product catalog</h3>
                <input type="search" aria-label="Search by name or SKU" placeholder="Search by name or SKU" className={`w-full ${field}`} value={filters.search} onChange={(event) => updateFilter('search', event.target.value)} />
                <div className="flex flex-wrap gap-2">
                  <select aria-label="Category" className={field} value={filters.category} onChange={(event) => updateFilter('category', event.target.value)}><option value="">All categories</option>{categories.map((option) => <option value={option.id} key={option.id}>{option.name}</option>)}</select>
                  <select aria-label="Brand" className={field} value={filters.brand} onChange={(event) => updateFilter('brand', event.target.value)}><option value="">All brands</option>{brands.map((option) => <option value={option.id} key={option.id}>{option.name}</option>)}</select>
                </div>
                {catalogError && <p role="alert" className="text-sm text-red-700">{catalogError}</p>}
                {searching ? <p className="text-sm">Loading products…</p> : products.length === 0 && <p className="text-sm">No products found.</p>}
                <ul className="max-h-64 divide-y overflow-auto">{products.map((product) => (
                  <li key={product.id}><label className="flex items-center gap-2 py-2 text-sm">
                    <input type="checkbox" checked={selectedIds.has(product.id)} onChange={(event) => changeSelection(event.target.checked ? [...selected, product] : selected.filter(({ id }) => id !== product.id))} />
                    <span>{product.name} <span className="text-slate-500">({product.sku})</span></span>
                  </label></li>
                ))}</ul>
                <Pager page={filters.page} pages={productPages} setPage={(page) => setFilters({ ...filters, page })} />
              </div>
              <div className="rounded-xl border p-3">
                <h3 className="font-semibold">Selected products ({selected.length})</h3>
                <p className="mb-2 text-xs text-slate-600">Drag products or use the arrows to reorder them.</p>
                <ol className="max-h-96 divide-y overflow-auto">{selected.map((product, index) => (
                  <li key={product.id} draggable onDragStart={(event) => { event.dataTransfer.setData('text/plain', product.id); setDragged(product.id); }}
                    onDragEnd={() => setDragged(null)} onDragOver={(event) => { if (dragged) event.preventDefault(); }}
                    onDrop={(event) => { event.preventDefault(); if (dragged) move(dragged, index); setDragged(null); }}
                    className="flex items-center gap-2 py-2 text-sm">
                    <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-slate-500" />
                    <span className="flex-1">{product.name}{product.eligible === false && <span className="block text-xs text-amber-700">Currently ineligible</span>}</span>
                    <button type="button" className={button} aria-label={`Move ${product.name} up`} disabled={index === 0} onClick={() => move(product.id, index - 1)}><ArrowUp className="h-4 w-4" /></button>
                    <button type="button" className={button} aria-label={`Move ${product.name} down`} disabled={index === selected.length - 1} onClick={() => move(product.id, index + 1)}><ArrowDown className="h-4 w-4" /></button>
                    <button type="button" className={button} onClick={() => changeSelection(selected.filter(({ id }) => id !== product.id))}>Remove</button>
                  </li>
                ))}</ol>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={primary}>Save section</button>
              <button type="button" className={button} onClick={showPreview}>Preview</button>
              <button type="button" className={button} onClick={() => setDraft(null)}>Cancel</button>
            </div>
          </fieldset>
          {preview && <CustomSectionCarousel section={{ settings: draft, products: preview }} preview />}
        </form>
      )}
      {deleteTarget && (
        <div role="alertdialog" aria-label="Confirm section deletion" className="rounded-lg border border-red-200 p-4">
          <p className="mb-3 text-sm">Delete “{deleteTarget.title}” and remove its collection page? Catalog products will remain available.</p>
          <button className={button} disabled={busy} onClick={remove}>Delete section</button>{' '}
          <button className={button} disabled={busy} onClick={() => setDeleteTarget(null)}>Cancel</button>
        </div>
      )}
    </div>
  );
}

function Pager({ page, pages, setPage }: { page: number; pages: number; setPage: (page: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center gap-2 text-sm">
      <button type="button" className={button} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page} of {pages}</span>
      <button type="button" className={button} disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
    </div>
  );
}
