import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import SignaturePad from '@/components/linen/SignaturePad';
import { api } from '@/utils/api';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { getErrorMessage } from '@/utils/request';

export const LINEN_ITEMS = [
  { key: 'duk_besar', label: 'Duk Besar Masuk' },
  { key: 'duk_kecil', label: 'Duk Kecil Masuk' },
  { key: 'duk_bolong', label: 'Duk Bolong Masuk' },
  { key: 'duk_sedang', label: 'Duk Sedang Masuk' },
  { key: 'jas_overlapping', label: 'Jas Overlapping Masuk' },
  { key: 'atasan_ok', label: 'Atasan Petugas OK Masuk' },
  { key: 'handuk_kecil', label: 'Handuk Tangan Kecil Masuk' },
];

const todayYmd = () => new Date().toISOString().slice(0, 10);

const buildInitialForm = (initialData) => {
  const base = {
    receipt_date: initialData?.receipt_date ? String(initialData.receipt_date).slice(0, 10) : todayYmd(),
    signature_data: initialData?.signature_data || '',
    officer_name: initialData?.officer_name || '',
    notes: initialData?.notes || '',
  };
  for (const item of LINEN_ITEMS) {
    const val = initialData?.[`${item.key}_in`];
    base[`${item.key}_in`] = val !== undefined && val !== null && Number(val) > 0 ? val : '';
  }
  return base;
};

export default function LinenReceiptModal({ open, onClose, initialData, onSuccess }) {
  const [form, setForm] = useState(() => buildInitialForm(initialData));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(buildInitialForm(initialData));
    }
  }, [open, initialData]);

  const handleQtyChange = (key, val) => {
    if (val === '') {
      setForm((prev) => ({ ...prev, [`${key}_in`]: '' }));
      return;
    }
    const num = Math.max(0, parseInt(val, 10) || 0);
    setForm((prev) => ({ ...prev, [`${key}_in`]: num }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.receipt_date) {
      toast.error('Tanggal Masuk wajib diisi');
      return;
    }
    const total = LINEN_ITEMS.reduce((sum, it) => sum + (Number(form[`${it.key}_in`]) || 0), 0);
    if (total === 0) {
      toast.error('Minimal satu jenis linen harus diisi jumlahnya (> 0)');
      return;
    }
    if (!form.signature_data) {
      toast.error('Paraf Petugas (tanda tangan digital) wajib diisi');
      return;
    }

    const payload = { ...form };
    for (const item of LINEN_ITEMS) {
      payload[`${item.key}_in`] = Number(form[`${item.key}_in`]) || 0;
    }

    setSaving(true);
    try {
      if (initialData?.id) {
        await api.put(API_ENDPOINTS.LINEN_RECEIPTS.DETAIL(initialData.id), payload);
        toast.success('Data penerimaan linen berhasil diperbarui');
      } else {
        await api.post(API_ENDPOINTS.LINEN_RECEIPTS.LIST, payload);
        toast.success('Penerimaan linen berhasil disimpan & masuk ke Kartu Stok Linen RS');
      }
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal menyimpan data penerimaan linen'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      size="lg"
      title={initialData?.id ? 'Edit Penerimaan Linen dari Laundry' : 'Catat Penerimaan Linen dari Laundry'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              1. Tanggal Masuk <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              required
              value={form.receipt_date}
              onChange={(e) => setForm((p) => ({ ...p, receipt_date: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Petugas Penerima
            </label>
            <input
              type="text"
              placeholder="Opsional (otomatis nama akun)"
              value={form.officer_name}
              onChange={(e) => setForm((p) => ({ ...p, officer_name: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <p className="text-xs font-semibold text-slate-700 mb-3">
            Jumlah Linen Masuk dari Laundry
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {LINEN_ITEMS.map((item, idx) => (
              <div key={item.key} className="flex items-center justify-between gap-2 bg-white rounded-lg border border-slate-200 px-3 py-2">
                <label className="text-xs font-medium text-slate-700">
                  {idx + 2}. {item.label}
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="0"
                  value={form[`${item.key}_in`]}
                  onChange={(e) => handleQtyChange(item.key, e.target.value)}
                  className="w-20 text-right rounded-md border border-slate-300 px-2 py-1 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            9. Paraf Petugas (Tanda Tangan Digital) <span className="text-rose-500">*</span>
          </label>
          <SignaturePad
            value={form.signature_data}
            onChange={(sig) => setForm((p) => ({ ...p, signature_data: sig }))}
            height={150}
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" loading={saving}>
            {initialData?.id ? 'Simpan Perubahan' : 'Simpan Penerimaan Linen'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
