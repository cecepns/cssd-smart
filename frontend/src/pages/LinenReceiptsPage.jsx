import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  Plus,
  Search,
  Printer,
  FileSpreadsheet,
  FileText,
  Edit2,
  Trash2,
  ClipboardList,
  History,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import Button from '@/components/ui/Button';
import LinenReceiptModal from '@/components/linen/LinenReceiptModal';
import { api } from '@/utils/api';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { getErrorMessage } from '@/utils/request';
import {
  LINEN_COLUMNS,
  getMonthLabel,
  printLinenStockCard,
  exportLinenStockCardExcel,
  exportLinenStockCardWord,
} from '@/utils/linenExport';

const MONTHS = [
  { value: 1, label: 'Januari' },
  { value: 2, label: 'Februari' },
  { value: 3, label: 'Maret' },
  { value: 4, label: 'April' },
  { value: 5, label: 'Mei' },
  { value: 6, label: 'Juni' },
  { value: 7, label: 'Juli' },
  { value: 8, label: 'Agustus' },
  { value: 9, label: 'September' },
  { value: 10, label: 'Oktober' },
  { value: 11, label: 'November' },
  { value: 12, label: 'Desember' },
];

export default function LinenReceiptsPage() {
  const now = new Date();
  const [activeTab, setActiveTab] = useState('stock-card');
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());

  // History list state
  const [rows, setRows] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Stock card state
  const [stockRows, setStockRows] = useState([]);
  const [loadingCard, setLoadingCard] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchList = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await api.get(API_ENDPOINTS.LINEN_RECEIPTS.LIST, {
        params: { page, limit, search: debouncedSearch, month, year },
      });
      setRows(res.data?.data || []);
      setTotalPages(res.data?.pagination?.totalPages || 1);
      setTotal(res.data?.pagination?.total || 0);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memuat riwayat penerimaan linen'));
    } finally {
      setLoadingList(false);
    }
  }, [page, limit, debouncedSearch, month, year]);

  const fetchStockCard = useCallback(async () => {
    setLoadingCard(true);
    try {
      const res = await api.get(API_ENDPOINTS.LINEN_RECEIPTS.STOCK_CARD, {
        params: { month, year },
      });
      setStockRows(res.data?.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal memuat Kartu Stok Linen RS'));
    } finally {
      setLoadingCard(false);
    }
  }, [month, year]);

  const refreshAll = useCallback(() => {
    fetchList();
    fetchStockCard();
  }, [fetchList, fetchStockCard]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const handleDelete = (row) => {
    toast(
      (t) => (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-slate-800">
            Hapus data penerimaan linen tanggal {String(row.receipt_date).slice(0, 10)}?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => toast.dismiss(t.id)}
              className="px-2.5 py-1 text-xs rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={async () => {
                toast.dismiss(t.id);
                try {
                  await api.delete(API_ENDPOINTS.LINEN_RECEIPTS.DETAIL(row.id));
                  toast.success('Data penerimaan linen berhasil dihapus');
                  refreshAll();
                } catch (err) {
                  toast.error(getErrorMessage(err, 'Gagal menghapus data'));
                }
              }}
              className="px-2.5 py-1 text-xs rounded-md bg-rose-600 text-white hover:bg-rose-700"
            >
              Hapus
            </button>
          </div>
        </div>
      ),
      { duration: 6000 }
    );
  };

  const yearOptions = [];
  for (let y = now.getFullYear() + 2; y >= 2024; y--) yearOptions.push(y);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Penerimaan Linen</h1>
          <p className="text-sm text-slate-500">
            Pencatatan penerimaan linen dari Laundry & integrasi otomatis ke Kartu Stok Linen RS.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingRow(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Catat Penerimaan Linen
        </Button>
      </div>

      {/* Filter & Export Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('stock-card')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors ${
              activeTab === 'stock-card'
                ? 'bg-teal-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            Kartu Stok Linen RS
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors ${
              activeTab === 'history'
                ? 'bg-teal-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <History className="w-4 h-4" />
            Riwayat Penerimaan ({total})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={month}
            onChange={(e) => {
              setMonth(Number(e.target.value));
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
          >
            {MONTHS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>

          <select
            value={year}
            onChange={(e) => {
              setYear(Number(e.target.value));
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              if (!printLinenStockCard(stockRows, month, year)) {
                toast.error('Pop-up diblokir browser. Izinkan pop-up untuk mencetak / simpan PDF.');
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-white hover:bg-slate-900"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak / PDF
          </button>
          <button
            type="button"
            onClick={() => exportLinenStockCardExcel(stockRows, month, year)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => exportLinenStockCardWord(stockRows, month, year)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700"
          >
            <FileText className="w-3.5 h-3.5" />
            Word
          </button>
        </div>
      </div>

      {/* Tab 1: Kartu Stok Linen RS */}
      {activeTab === 'stock-card' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 overflow-x-auto">
          <div className="text-center font-bold text-slate-900 text-sm sm:text-base leading-snug mb-3">
            <div>KARTU STOCK LINEN UNIT</div>
            <div>RSUD SERPONG UTARA</div>
            <div>TAHUN {year}</div>
          </div>
          <div className="flex justify-between text-xs font-bold text-slate-800 mb-2 min-w-[960px]">
            <span>RUANGAN: INSTALASI CSSD</span>
            <span>BULAN : {getMonthLabel(month)}</span>
          </div>

          {loadingCard ? (
            <div className="py-12 text-center text-sm text-slate-500">Memuat Kartu Stok Linen...</div>
          ) : (
            <table className="w-full min-w-[960px] border-collapse text-[11px] text-center">
              <thead>
                <tr className="bg-slate-100 text-slate-900">
                  <th rowSpan={2} className="border border-slate-400 px-2 py-1.5 font-bold">
                    TANGGAL
                  </th>
                  {LINEN_COLUMNS.map((col) => (
                    <th key={col.key} colSpan={3} className="border border-slate-400 px-1.5 py-1 font-bold">
                      {col.title}
                    </th>
                  ))}
                  <th rowSpan={2} className="border border-slate-400 px-2 py-1.5 font-bold">
                    PARAF
                  </th>
                </tr>
                <tr className="bg-slate-50 text-slate-800">
                  {LINEN_COLUMNS.map((col) => (
                    <React.Fragment key={col.key}>
                      <th className="border border-slate-400 px-1 py-1 font-semibold">MASUK</th>
                      <th className="border border-slate-400 px-1 py-1 font-semibold">KELUAR</th>
                      <th className="border border-slate-400 px-1 py-1 font-semibold">SISA</th>
                    </React.Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {stockRows.length === 0 ? (
                  <tr>
                    <td colSpan={23} className="border border-slate-300 py-8 text-slate-500">
                      Belum ada data penerimaan linen pada bulan {getMonthLabel(month)} {year}.
                    </td>
                  </tr>
                ) : (
                  stockRows.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="border border-slate-300 px-2 py-1.5 whitespace-nowrap">
                        {String(r.receipt_date).slice(0, 10)}
                      </td>
                      {LINEN_COLUMNS.map((col) => (
                        <React.Fragment key={col.key}>
                          <td className="border border-slate-300 px-1 py-1.5">
                            {r[`${col.key}_in`] || ''}
                          </td>
                          <td className="border border-slate-300 px-1 py-1.5">
                            {r[`${col.key}_out`] || ''}
                          </td>
                          <td className="border border-slate-300 px-1 py-1.5 font-semibold text-slate-900">
                            {r[`${col.key}_sisa`] ?? 0}
                          </td>
                        </React.Fragment>
                      ))}
                      <td className="border border-slate-300 px-1 py-1">
                        {r.signature_data ? (
                          <img
                            src={r.signature_data}
                            alt="Paraf"
                            className="h-7 mx-auto object-contain"
                          />
                        ) : (
                          r.officer_name || '-'
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Tab 2: Riwayat Penerimaan */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari tanggal atau petugas..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <span>Tampilkan:</span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 px-2 py-1 text-sm"
              >
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-700 text-xs uppercase">
                <tr>
                  <th className="px-3 py-2.5">Tanggal</th>
                  <th className="px-3 py-2.5">Petugas</th>
                  <th className="px-3 py-2.5">Duk Besar</th>
                  <th className="px-3 py-2.5">Duk Kecil</th>
                  <th className="px-3 py-2.5">Duk Bolong</th>
                  <th className="px-3 py-2.5">Duk Sedang</th>
                  <th className="px-3 py-2.5">Jas Overlap</th>
                  <th className="px-3 py-2.5">Atasan OK</th>
                  <th className="px-3 py-2.5">Handuk Kecil</th>
                  <th className="px-3 py-2.5">Paraf</th>
                  <th className="px-3 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loadingList ? (
                  <tr>
                    <td colSpan={11} className="py-8 text-center text-slate-500">
                      Memuat data...
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-8 text-center text-slate-500">
                      Tidak ada data penerimaan linen.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-medium whitespace-nowrap">
                        {String(r.receipt_date).slice(0, 10)}
                      </td>
                      <td className="px-3 py-2.5">{r.officer_name || '-'}</td>
                      <td className="px-3 py-2.5">{r.duk_besar_in}</td>
                      <td className="px-3 py-2.5">{r.duk_kecil_in}</td>
                      <td className="px-3 py-2.5">{r.duk_bolong_in}</td>
                      <td className="px-3 py-2.5">{r.duk_sedang_in}</td>
                      <td className="px-3 py-2.5">{r.jas_overlapping_in}</td>
                      <td className="px-3 py-2.5">{r.atasan_ok_in}</td>
                      <td className="px-3 py-2.5">{r.handuk_kecil_in}</td>
                      <td className="px-3 py-2.5">
                        {r.signature_data ? (
                          <img src={r.signature_data} alt="Paraf" className="h-7 object-contain" />
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRow(r);
                            setModalOpen(true);
                          }}
                          className="p-1.5 text-slate-600 hover:text-teal-600 hover:bg-teal-50 rounded-lg"
                          title="Edit"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(r)}
                          className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                          title="Hapus"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-sm">
            <span className="text-slate-500">
              Halaman {page} dari {totalPages} (Total {total} data)
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-300 disabled:opacity-40 hover:bg-slate-100"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-slate-300 disabled:opacity-40 hover:bg-slate-100"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <LinenReceiptModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        initialData={editingRow}
        onSuccess={refreshAll}
      />
    </div>
  );
}
