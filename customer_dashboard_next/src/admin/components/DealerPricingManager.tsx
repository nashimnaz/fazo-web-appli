'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus, Edit2, Trash2, Search, CheckCircle2, XCircle,
  Users, Package, IndianRupee, RefreshCw, AlertCircle
} from 'lucide-react';
import AdminModal from './AdminModal';
import ConfirmDialog from './ConfirmDialog';
import { useToast } from './Toast';
import {
  adminDealersService,
  adminService,
  dealerPricingService,
} from '../services/adminService';
import type {
  DealerApplication,
  DealerProductPriceItem,
  Product,
} from '../types/admin';

interface DealerPricingManagerProps {
  /** When provided (e.g. inside DealerDetailPage), locks management to that dealer */
  fixedDealerId?: string;
  fixedDealerLabel?: string;
}

const fmtCurrency = (v: string | number | null | undefined) => {
  if (v === null || v === undefined || v === '') return '—';
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(n);
};

function extractApiError(err: any, fallback: string): string {
  const data = err?.response?.data;
  if (!data) return err?.message || fallback;
  const errors = data?.error?.details || data?.errors || data;
  if (typeof errors === 'object' && errors !== null) {
    const msgs: string[] = [];
    for (const [k, v] of Object.entries(errors)) {
      if (['success', 'message', 'code'].includes(k)) continue;
      if (Array.isArray(v) && v.length > 0) msgs.push(String(v[0]));
      else if (typeof v === 'string' && v.trim()) msgs.push(v);
    }
    if (msgs.length > 0) return msgs.join(' ');
  }
  return data?.error?.message || data?.message || err?.message || fallback;
}

const DealerPricingManager: React.FC<DealerPricingManagerProps> = ({
  fixedDealerId,
  fixedDealerLabel,
}) => {
  const toast = useToast();

  const [entries, setEntries] = useState<DealerProductPriceItem[]>([]);
  const [dealers, setDealers] = useState<DealerApplication[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterDealer, setFilterDealer] = useState<string>(fixedDealerId || '');
  const [search, setSearch] = useState('');

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<DealerProductPriceItem | null>(null);
  const [formDealer, setFormDealer] = useState<string>(fixedDealerId || '');
  const [formProduct, setFormProduct] = useState<string>('');
  const [formPrice, setFormPrice] = useState<string>('');
  const [formActive, setFormActive] = useState<boolean>(true);
  const [formNotes, setFormNotes] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DealerProductPriceItem | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [entriesRes, productsRes, dealersRes] = await Promise.all([
        dealerPricingService.getAll(fixedDealerId ? { dealer: fixedDealerId } : undefined),
        adminService.getProducts({ page_size: 250 }),
        fixedDealerId
          ? Promise.resolve({ success: true, data: [] as DealerApplication[] })
          : adminDealersService.getAll({ status: 'approved', page_size: 200 }),
      ]);

      const rawEntries = (entriesRes as any)?.data?.results ?? entriesRes?.data ?? [];
      setEntries(Array.isArray(rawEntries) ? rawEntries : []);

      const rawProducts = (productsRes as any)?.data?.results ?? productsRes?.data ?? [];
      setProducts(Array.isArray(rawProducts) ? rawProducts : []);

      if (!fixedDealerId) {
        const rawDealers = (dealersRes as any)?.data?.results ?? dealersRes?.data ?? [];
        setDealers(Array.isArray(rawDealers) ? rawDealers : []);
      }
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load dealer pricing data.'));
    } finally {
      setLoading(false);
    }
  }, [fixedDealerId, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (fixedDealerId) {
      setFilterDealer(fixedDealerId);
      setFormDealer(fixedDealerId);
    }
  }, [fixedDealerId]);

  const selectedProductObj = useMemo(
    () => products.find((p) => String(p.id) === String(formProduct)),
    [products, formProduct]
  );

  const filteredEntries = useMemo(() => {
    return entries.filter((item) => {
      if (!fixedDealerId && filterDealer && String(item.dealer) !== String(filterDealer)) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          (item.dealer_name || '').toLowerCase().includes(q) ||
          (item.dealer_email || '').toLowerCase().includes(q) ||
          (item.dealer_company || '').toLowerCase().includes(q) ||
          (item.product_name || '').toLowerCase().includes(q) ||
          (item.product_sku || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [entries, filterDealer, fixedDealerId, search]);

  const openCreateModal = () => {
    setEditingEntry(null);
    setFormDealer(fixedDealerId || filterDealer || '');
    setFormProduct('');
    setFormPrice('');
    setFormActive(true);
    setFormNotes('');
    setShowModal(true);
  };

  const openEditModal = (entry: DealerProductPriceItem) => {
    setEditingEntry(entry);
    setFormDealer(String(entry.dealer));
    setFormProduct(String(entry.product));
    setFormPrice(String(entry.dealer_price));
    setFormActive(Boolean(entry.is_active));
    setFormNotes(entry.notes || '');
    setShowModal(true);
  };

  const handleSave = async () => {
    const targetDealer = fixedDealerId || formDealer;
    if (!targetDealer) {
      toast.error('Please select a dealer account.');
      return;
    }
    if (!formProduct) {
      toast.error('Please select a product.');
      return;
    }
    const priceNum = Number(formPrice);
    if (!formPrice.trim() || !Number.isFinite(priceNum) || priceNum < 0) {
      toast.error('Enter a valid non-negative dealer price.');
      return;
    }
    const maxSelling = Number(
      editingEntry?.product_selling_price ?? selectedProductObj?.pricing?.selling_price ?? 0
    );
    if (maxSelling > 0 && priceNum > maxSelling) {
      toast.error(`Dealer price cannot exceed selling price (${fmtCurrency(maxSelling)}).`);
      return;
    }

    setSaving(true);
    try {
      const normalizedPrice = priceNum.toFixed(2);
      if (editingEntry) {
        const res = await dealerPricingService.update(editingEntry.id, {
          dealer_price: normalizedPrice,
          is_active: formActive,
          notes: formNotes.trim(),
        });
        if (!res.success || !res.data) {
          throw new Error(res.message || 'Update failed');
        }
        toast.success(`Updated price for ${res.data.product_name}`);
      } else {
        const duplicate = entries.find(
          (e) =>
            String(e.dealer) === String(targetDealer) &&
            String(e.product) === String(formProduct)
        );
        if (duplicate) {
          toast.error('This dealer already has a custom price for this product. Edit the existing row instead.');
          setSaving(false);
          return;
        }
        const res = await dealerPricingService.create({
          dealer: targetDealer,
          product: formProduct,
          dealer_price: normalizedPrice,
          is_active: formActive,
          notes: formNotes.trim(),
        });
        if (!res.success || !res.data) {
          throw new Error(res.message || 'Creation failed');
        }
        toast.success(`Saved dealer price (${fmtCurrency(normalizedPrice)})`);
      }
      setShowModal(false);
      await loadData();
    } catch (err: any) {
      toast.error(extractApiError(err, 'Failed to save dealer-specific price.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (entry: DealerProductPriceItem) => {
    try {
      const res = await dealerPricingService.toggleActive(entry.id);
      if (res.success && res.data) {
        setEntries((prev) => prev.map((e) => (e.id === entry.id ? res.data! : e)));
        toast.success(res.data.is_active ? 'Dealer price activated.' : 'Dealer price deactivated.');
      }
    } catch (err: any) {
      toast.error(extractApiError(err, 'Failed to toggle active status.'));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await dealerPricingService.remove(deleteTarget.id);
      if (res.success !== false) {
        setEntries((prev) => prev.filter((e) => e.id !== deleteTarget.id));
        toast.success('Dealer-specific price removed.');
      }
    } catch (err: any) {
      toast.error(extractApiError(err, 'Failed to delete dealer price.'));
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dealer, company, product, SKU..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-[#005B63] outline-none"
            />
          </div>

          {!fixedDealerId && (
            <select
              value={filterDealer}
              onChange={(e) => setFilterDealer(e.target.value)}
              className="text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 outline-none text-slate-700 focus:border-[#005B63] cursor-pointer min-w-[210px]"
            >
              <option value="">All Approved Dealers</option>
              {dealers.map((d) => (
                <option key={d.applicant_id} value={d.applicant_id}>
                  {d.company_name || d.applicant_name} ({d.applicant_email})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="p-2 text-slate-500 hover:text-[#005B63] bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#005B63] hover:bg-[#00464C] rounded-xl transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Add Dealer Price
          </button>
        </div>
      </div>

      {/* Info Banner */}
      <div className="bg-teal-50/70 border border-teal-200/70 rounded-xl px-4 py-2.5 flex items-center gap-2 text-xs text-teal-900">
        <AlertCircle className="w-4 h-4 text-[#005B63] shrink-0" />
        <span>
          Custom dealer prices override the global default dealer price strictly for that approved dealer account across website, mobile app, cart, and checkout.
          {fixedDealerLabel ? ` Showing prices for ${fixedDealerLabel}.` : ''}
        </span>
      </div>

      {/* Entries Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-400 font-medium">
            Loading dealer-specific pricing rules...
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <IndianRupee className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">No custom dealer prices configured</p>
            <p className="text-xs text-slate-400">
              Add a dealer-specific product price to assign custom wholesale pricing for an approved dealer.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {!fixedDealerId && <th className="py-3 px-4">Dealer</th>}
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Retail Selling</th>
                  <th className="py-3 px-4">Default Dealer</th>
                  <th className="py-3 px-4">Custom Dealer Price</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredEntries.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                    {!fixedDealerId && (
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-800">
                          {item.dealer_company || item.dealer_name}
                        </p>
                        <p className="text-[11px] text-slate-400">{item.dealer_email}</p>
                      </td>
                    )}
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-800">{item.product_name}</p>
                      <p className="text-[11px] text-slate-400 font-mono">SKU: {item.product_sku}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-semibold">
                      {fmtCurrency(item.product_selling_price)}
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {fmtCurrency(item.default_dealer_price)}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-black text-[#005B63] text-sm">
                        {fmtCurrency(item.dealer_price)}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(item)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer border ${
                          item.is_active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {item.is_active ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" /> Active
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3 h-3" /> Inactive
                          </>
                        )}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="p-1.5 text-slate-400 hover:text-[#005B63] hover:bg-[#005B63]/10 rounded-lg cursor-pointer"
                          title="Edit Price"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title="Delete Price"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {showModal && (
        <AdminModal
          isOpen={showModal}
          onClose={() => setShowModal(false)}
          title={editingEntry ? 'Edit Dealer-Specific Price' : 'Assign Dealer-Specific Price'}
          size="md"
          footer={
            <>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="px-5 py-2 text-xs font-bold text-white bg-[#005B63] hover:bg-[#00464C] rounded-xl cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Saving...' : editingEntry ? 'Update Price' : 'Save Price'}
              </button>
            </>
          }
        >
          <div className="space-y-4">
            {!fixedDealerId && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Approved Dealer *
                </label>
                <div className="relative">
                  <Users className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <select
                    value={formDealer}
                    disabled={Boolean(editingEntry)}
                    onChange={(e) => setFormDealer(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl bg-white disabled:bg-slate-50"
                  >
                    <option value="">Select approved dealer...</option>
                    {dealers.map((d) => (
                      <option key={d.applicant_id} value={d.applicant_id}>
                        {d.company_name || d.applicant_name} ({d.applicant_email})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Product *
              </label>
              <div className="relative">
                <Package className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <select
                  value={formProduct}
                  disabled={Boolean(editingEntry)}
                  onChange={(e) => setFormProduct(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl bg-white disabled:bg-slate-50"
                >
                  <option value="">Select product...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku}) — Retail {fmtCurrency(p.pricing?.selling_price)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {(selectedProductObj || editingEntry) && (
              <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-100 text-[11px]">
                <div>
                  <span className="text-slate-400 block">MRP</span>
                  <span className="font-bold text-slate-700">
                    {fmtCurrency(
                      editingEntry?.product_mrp ?? selectedProductObj?.pricing?.mrp
                    )}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Selling Price</span>
                  <span className="font-bold text-slate-800">
                    {fmtCurrency(
                      editingEntry?.product_selling_price ?? selectedProductObj?.pricing?.selling_price
                    )}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Default Dealer</span>
                  <span className="font-bold text-[#005B63]">
                    {fmtCurrency(
                      editingEntry?.default_dealer_price ?? selectedProductObj?.pricing?.dealer_price
                    )}
                  </span>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Custom Dealer Price (GST Inclusive, ₹) *
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">
                  ₹
                </span>
                <input
                  type="number"
                  min={0}
                  step={0.01}
                  value={formPrice}
                  onChange={(e) => setFormPrice(e.target.value)}
                  placeholder="e.g. 850.00"
                  className="w-full pl-7 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-[#005B63] outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Notes (Optional)
              </label>
              <input
                type="text"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="e.g. Q4 bulk contract rate"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-[#005B63] outline-none"
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={formActive}
                onChange={(e) => setFormActive(e.target.checked)}
                className="w-4 h-4 accent-[#005B63]"
              />
              <span className="text-xs font-semibold text-slate-700">
                Active (apply this price immediately for this dealer)
              </span>
            </label>
          </div>
        </AdminModal>
      )}

      {deleteTarget && (
        <ConfirmDialog
          isOpen={Boolean(deleteTarget)}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => void handleConfirmDelete()}
          title="Remove Dealer-Specific Price"
          message={`Remove custom price (${fmtCurrency(deleteTarget.dealer_price)}) for ${deleteTarget.product_name}? The dealer will fall back to default dealer pricing or retail price.`}
          confirmLabel="Remove Price"
          variant="danger"
        />
      )}
    </div>
  );
};

export default DealerPricingManager;
