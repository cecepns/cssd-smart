import React, { useState, useRef, useMemo } from 'react';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import {
  UploadCloud,
  FileSpreadsheet,
  Download,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Search,
  FileCheck,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Calendar,
  Layers,
  History,
  Wand2,
} from 'lucide-react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import { api } from '@/utils/api';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { formatDate, formatNumber } from '@/utils/format';
import { getErrorMessage } from '@/utils/request';
import {
  MAPPING_FIELDS,
  readExcelWorkbookRaw,
  buildBmhpImportRows,
} from '@/utils/bmhpExcelParser';

const BUDGET_OPTIONS = ['BLUD', 'APBD', 'DAK', 'BOK', 'HIBAH', 'Lainnya'];

export default function BmhpBulkImportModal({ open, onClose, onSuccess }) {
  const fileInputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);

  const [sheets, setSheets] = useState([]);
  const [activeMappingSheetIdx, setActiveMappingSheetIdx] = useState(0);
  const [showMapper, setShowMapper] = useState(false);
  const [overrides, setOverrides] = useState({});
  const [expandedRowKey, setExpandedRowKey] = useState(null);

  const [searchFilter, setSearchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Dynamic fiscal years generator (2024 to current + 4)
  const currentYear = new Date().getFullYear();
  const fiscalYearOptions = useMemo(() => {
    const years = [];
    for (let y = currentYear + 4; y >= 2024; y--) {
      years.push(String(y));
    }
    return years;
  }, [currentYear]);

  const [defaultFiscalYear, setDefaultFiscalYear] = useState(String(currentYear));
  const [defaultBudgetSource, setDefaultBudgetSource] = useState('BLUD');
  const [duplicateStrategy, setDuplicateStrategy] = useState('skip');

  // Quick Bulk Batch & ED helper state
  const [bulkBatchPrefix, setBulkBatchPrefix] = useState('');
  const [bulkExpiryDate, setBulkExpiryDate] = useState('');

  const handleClose = () => {
    if (loading) return;
    setFile(null);
    setSheets([]);
    setOverrides({});
    setExpandedRowKey(null);
    setShowMapper(false);
    setSearchFilter('');
    setStatusFilter('all');
    onClose();
  };

  // Download official Excel template
  const handleDownloadTemplate = () => {
    try {
      const templateData = [
        {
          'No': 1,
          'Kode Barang': 'BMHP-001',
          'Barcode': '899123456001',
          'Nama Barang *': 'Sterilization Flat Roll Pouch 75mm x 200m',
          'Kategori': 'Kemasan Steril',
          'Jenis Barang': 'Pouch Roll',
          'Spesifikasi': 'Medical paper 60gsm + laminated film, dual indicator steam & EO, 75mm x 200m',
          'Satuan': 'Rol',
          'Kemasan': 'Rol',
          'Isi Kemasan': 1,
          'Lokasi Penyimpanan': 'Gudang BMHP CSSD',
          'Tahun Anggaran *': defaultFiscalYear,
          'Sumber Anggaran *': 'BLUD',
          'Kode Rekening': '5.1.02.01.01',
          'Nomor Batch / Lot *': `BATCH-${defaultFiscalYear}-001`,
          'Tanggal Kadaluarsa (ED) *': '2029-04-30',
          'Jumlah Saldo Awal *': 50,
          'Harga Satuan (Rp)': 250000,
          'Stok Minimum': 10,
          'Catatan / Keterangan': `Saldo Awal Pembukuan BMHP ${defaultFiscalYear}`,
        },
        {
          'No': 2,
          'Kode Barang': 'BMHP-002',
          'Barcode': '899123456002',
          'Nama Barang *': 'Chemical Indicator Strip Class 4 (Steam)',
          'Kategori': 'Indikator Kimia & Biologi',
          'Jenis Barang': 'Strip Indikator',
          'Spesifikasi': 'Multi-variable internal indicator strip for steam sterilization (134C & 121C)',
          'Satuan': 'Box',
          'Kemasan': 'Box',
          'Isi Kemasan': 200,
          'Lokasi Penyimpanan': 'Gudang BMHP CSSD',
          'Tahun Anggaran *': defaultFiscalYear,
          'Sumber Anggaran *': 'BLUD',
          'Kode Rekening': '5.1.02.01.01',
          'Nomor Batch / Lot *': `LOT-${defaultFiscalYear.slice(-2)}05-B`,
          'Tanggal Kadaluarsa (ED) *': '2028-11-15',
          'Jumlah Saldo Awal *': 25,
          'Harga Satuan (Rp)': 175000,
          'Stok Minimum': 5,
          'Catatan / Keterangan': `Saldo Awal Pembukuan BMHP ${defaultFiscalYear}`,
        },
      ];

      const ws = XLSX.utils.json_to_sheet(templateData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Template Saldo Awal BMHP');
      XLSX.writeFile(wb, `Template_Bulk_Import_BMHP_CSSD_SMART_${defaultFiscalYear}.xlsx`);
      toast.success('Format Template Excel berhasil diunduh!');
    } catch (err) {
      toast.error('Gagal mengunduh template Excel: ' + getErrorMessage(err));
    }
  };

  // Parse workbook (supports multi-sheet & multi-row header Buku Bantu CSSD)
  const parseExcelFile = (uploadedFile) => {
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt.target.result;
        const parsedSheets = readExcelWorkbookRaw(buffer, {
          defaultFiscalYear,
          defaultBudgetSource,
        });

        if (!parsedSheets || parsedSheets.length === 0) {
          toast.error('File Excel kosong atau tidak memiliki tabel data yang terbaca.');
          setSheets([]);
          setOverrides({});
          return;
        }

        setSheets(parsedSheets);
        setActiveMappingSheetIdx(0);
        setOverrides({});
        setExpandedRowKey(null);

        const activeCount = parsedSheets.filter((s) => s.selected).length;
        const { rows } = buildBmhpImportRows(parsedSheets, {
          defaultFiscalYear,
          defaultBudgetSource,
        });

        const totalDailyCols = parsedSheets.reduce((acc, s) => Math.max(acc, s.dailyColumns.length), 0);
        if (rows.length === 0) {
          setShowMapper(true);
          toast('Silakan periksa pemetaan kolom agar Nama Barang terbaca sesuai format Excel Anda.', { icon: 'ℹ️' });
        } else {
          setShowMapper(false);
          toast.success(
            `${rows.length} item BMHP (${activeCount} sheet${totalDailyCols > 0 ? `, ${totalDailyCols} kolom harian` : ''}) berhasil dibaca!`,
            { duration: 4000 }
          );
        }
      } catch (err) {
        toast.error('Gagal membaca file Excel: ' + getErrorMessage(err));
        setSheets([]);
      }
    };
    reader.readAsArrayBuffer(uploadedFile);
  };

  const handleFileChange = (e) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;
    if (!selectedFile.name.match(/\.(xlsx|xls|csv)$/i)) {
      toast.error('Harap pilih file Excel berformat .xlsx, .xls, atau .csv');
      return;
    }
    setFile(selectedFile);
    parseExcelFile(selectedFile);
    e.target.value = '';
  };

  const handleDragOver = (e) => e.preventDefault();
  const handleDrop = (e) => {
    e.preventDefault();
    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) {
      if (!droppedFile.name.match(/\.(xlsx|xls|csv)$/i)) {
        toast.error('Harap pilih file Excel berformat .xlsx, .xls, atau .csv');
        return;
      }
      setFile(droppedFile);
      parseExcelFile(droppedFile);
    }
  };

  const toggleSheetSelection = (sheetIdx) => {
    setSheets((prev) =>
      prev.map((s, idx) => (idx === sheetIdx ? { ...s, selected: !s.selected } : s))
    );
  };

  const handleUpdateMapping = (sheetIdx, fieldKey, colIdxVal) => {
    const parsedCol = colIdxVal === '' ? null : Number(colIdxVal);
    setSheets((prev) =>
      prev.map((s, idx) =>
        idx === sheetIdx ? { ...s, mapping: { ...s.mapping, [fieldKey]: parsedCol } } : s
      )
    );
  };

  const handleApplyMappingToAllSheets = () => {
    const sourceSheet = sheets[activeMappingSheetIdx];
    if (!sourceSheet) return;
    const sourceColNames = {};
    Object.entries(sourceSheet.mapping || {}).forEach(([k, colIdx]) => {
      if (colIdx !== null && colIdx !== undefined) {
        const colObj = sourceSheet.columns.find((c) => c.colIdx === colIdx);
        if (colObj) sourceColNames[k] = colObj.fullLabel.toLowerCase();
      }
    });

    setSheets((prev) =>
      prev.map((s, idx) => {
        if (idx === activeMappingSheetIdx) return s;
        const nextMap = { ...s.mapping };
        Object.entries(sourceColNames).forEach(([k, labelLower]) => {
          const matched = s.columns.find((c) => c.fullLabel.toLowerCase() === labelLower);
          if (matched) nextMap[k] = matched.colIdx;
        });
        return { ...s, mapping: nextMap };
      })
    );
    toast.success('Pemetaan kolom diterapkan ke semua sheet yang memiliki nama kolom sama!');
  };

  // Compute consolidated preview rows dynamically
  const { rows: parsedRows } = useMemo(() => {
    if (sheets.length === 0) return { rows: [], rawProcessedCount: 0 };
    return buildBmhpImportRows(sheets, {
      defaultFiscalYear,
      defaultBudgetSource,
      overrides,
    });
  }, [sheets, defaultFiscalYear, defaultBudgetSource, overrides]);

  // Inline edit handler for Batch/Lot, ED, Fiscal Year, Budget Source
  const handleRowOverride = (groupKey, field, value) => {
    setOverrides((prev) => ({
      ...prev,
      [groupKey]: {
        ...(prev[groupKey] || {}),
        [field]: value,
      },
    }));
  };

  // Quick Bulk Fill Batch & ED (Opsional: tidak wajib diisi jika barang tidak memiliki ED)
  const handleApplyBulkBatchEd = () => {
    const batchVal = bulkBatchPrefix.trim();
    if (!batchVal && !bulkExpiryDate) {
      toast('Batch/Lot dan ED bersifat opsional. Anda dapat langsung melanjutkan proses import tanpa mengisinya.', {
        icon: 'ℹ️',
      });
      return;
    }
    setOverrides((prev) => {
      const next = { ...prev };
      parsedRows.forEach((r) => {
        const cur = next[r.groupKey] || {};
        const patch = { ...cur };
        if (batchVal && !r.batch_no) {
          patch.batch_no = batchVal;
        }
        if (bulkExpiryDate && !r.expiry_date) {
          patch.expiry_date = bulkExpiryDate;
        }
        next[r.groupKey] = patch;
      });
      return next;
    });
    toast.success('Batch/Lot dan ED berhasil diterapkan ke baris yang masih kosong!');
  };

  // Filtered rows for preview table
  const filteredRows = useMemo(() => {
    return parsedRows.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (searchFilter) {
        const query = searchFilter.toLowerCase();
        return (
          r.name.toLowerCase().includes(query) ||
          (r.code || '').toLowerCase().includes(query) ||
          (r.specification || '').toLowerCase().includes(query) ||
          (r.batch_no || '').toLowerCase().includes(query) ||
          r.fiscal_year.includes(query) ||
          r.budget_source.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }, [parsedRows, statusFilter, searchFilter]);

  // Summary statistics
  const stats = useMemo(() => {
    const validOrWarn = parsedRows.filter((r) => r.status !== 'error');
    return {
      total: parsedRows.length,
      ready: validOrWarn.length,
      error: parsedRows.filter((r) => r.status === 'error').length,
      totalIn: validOrWarn.reduce((sum, r) => sum + (r.total_in || 0), 0),
      totalOut: validOrWarn.reduce((sum, r) => sum + (r.total_out || 0), 0),
      totalStock: validOrWarn.reduce((sum, r) => sum + (r.calculated_stock ?? r.initial_stock ?? 0), 0),
      totalTxs: validOrWarn.reduce((sum, r) => sum + (r.transactions?.length || 0), 0),
    };
  }, [parsedRows]);

  // Submit bulk import
  const handleImportSubmit = async () => {
    const readyRows = parsedRows.filter((r) => r.status !== 'error');
    if (readyRows.length === 0) {
      toast.error('Tidak ada baris data valid yang dapat diimport.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        items: readyRows,
        default_fiscal_year: defaultFiscalYear,
        default_budget_source: defaultBudgetSource,
        duplicate_strategy: duplicateStrategy,
      };

      const res = await api.post(API_ENDPOINTS.BMHP_ITEMS.BULK_IMPORT, payload);
      const data = res.data;

      toast.success(
        data.message ||
          `Sukses! ${data.data?.imported_count || readyRows.length} data BMHP & riwayat transaksi berhasil diimport.`,
        { duration: 5000 }
      );

      if (onSuccess) onSuccess(data.data);
      handleClose();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Terjadi kesalahan saat memproses bulk import'));
    } finally {
      setLoading(false);
    }
  };

  const activeMappingSheet = sheets[activeMappingSheetIdx] || sheets[0];

  return (
    <Modal open={open} onClose={handleClose} size="full" title="Bulk Import Excel BMHP & Buku Bantu CSSD">
      <div className="flex flex-col h-full space-y-3 text-slate-800">
        {/* 1. TOP HEADER & ACTION BUTTONS */}
        <div className="rounded-2xl border border-blue-200/90 bg-gradient-to-r from-blue-900 via-indigo-900 to-[#002D85] p-3.5 text-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 text-white shadow-2xs">
                <FileSpreadsheet size={16} />
              </span>
              <h2 className="text-sm font-black uppercase tracking-wide text-white">
                Bulk Import Buku Bantu CSSD & Saldo Awal BMHP
              </h2>
              <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                Multi-Sheet & Pengeluaran Harian
              </span>
            </div>
            <p className="text-[11px] text-blue-200/90 leading-relaxed max-w-3xl">
              Mendukung langsung file Excel <strong>Buku Bantu CSSD (Januari–Oktober / Harian Tgl 1–31)</strong> maupun Template Standar. Otomatis menghitung <strong>Saldo = Penerimaan − Pengeluaran Harian</strong> serta memasukkan data ke <strong>Master Data, Stok Keseluruhan, dan Kartu Stok BMHP</strong> sesuai tanggal transaksi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-300/40 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 transition shadow-2xs"
            >
              <Download size={14} className="text-amber-300" />
              <span>Template Standar (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-blue-950 hover:from-amber-300 hover:to-amber-400 transition shadow-sm"
            >
              <UploadCloud size={14} />
              <span>{file ? 'Ganti File Excel' : 'Pilih File Excel'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>

        {/* 2. DEFAULT FISCAL YEAR, BUDGET SOURCE & DUPLICATE STRATEGY */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 text-xs">
          <div>
            <label className="block text-[10px] font-extrabold uppercase text-slate-600 mb-1">
              Tahun Anggaran Default
            </label>
            <div className="flex items-center gap-1">
              <select
                value={defaultFiscalYear}
                onChange={(e) => setDefaultFiscalYear(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 px-2 text-xs font-bold text-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              >
                {fiscalYearOptions.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
              <input
                type="text"
                value={defaultFiscalYear}
                onChange={(e) => setDefaultFiscalYear(e.target.value)}
                className="w-20 rounded-lg border border-slate-300 bg-white py-1.5 px-1.5 text-xs font-mono font-bold text-blue-900"
                title="Tahun custom (mis. 2026, 2027)"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-extrabold uppercase text-slate-600 mb-1">
              Sumber Anggaran Default
            </label>
            <select
              value={defaultBudgetSource}
              onChange={(e) => setDefaultBudgetSource(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 px-2 text-xs font-bold text-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            >
              <option value="BLUD">BLUD (Badan Layanan Umum Daerah)</option>
              <option value="APBD">APBD (Anggaran Pendapatan & Belanja Daerah)</option>
              <option value="DAK">DAK (Dana Alokasi Khusus)</option>
              <option value="BOK">BOK (Bantuan Operasional Kesehatan)</option>
              <option value="HIBAH">HIBAH / Bantuan</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-extrabold uppercase text-slate-600 mb-1">
              Pencegahan Duplikasi & Double Counting
            </label>
            <select
              value={duplicateStrategy}
              onChange={(e) => setDuplicateStrategy(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 px-2 text-xs font-bold text-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            >
              <option value="skip">Lewati Duplikat (Cegah Double Count)</option>
              <option value="update">Perbarui Data Batch & Riwayat (Replace)</option>
              <option value="add">Tambahkan Transaksi ke Batch yang Ada</option>
            </select>
          </div>
        </div>

        {/* 3. DROPZONE OR PARSED WORKSPACE */}
        {sheets.length === 0 ? (
          <div
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-blue-300 bg-blue-50/40 p-8 text-center hover:bg-blue-50/70 hover:border-blue-500 transition cursor-pointer my-2"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-sm text-blue-600 mb-3 border border-blue-200">
              <UploadCloud size={30} />
            </div>
            <h3 className="text-sm font-black text-slate-800">
              Seret & Letakkan File Excel Buku Bantu CSSD di sini, atau Klik untuk Memilih
            </h3>
            <p className="text-xs text-slate-500 max-w-lg mt-1">
              Format <strong>.xlsx, .xls, .csv</strong>. Header bertingkat, sheet bulanan (Januari–Oktober), dan kolom pengeluaran harian (1–31) akan otomatis dideteksi. Batch/Lot dan ED dapat diisi langsung di tabel preview.
            </p>
          </div>
        ) : (
          <>
            {/* 3A. SHEET SELECTOR & COLUMN MAPPER TOGGLE */}
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-2.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 font-extrabold text-indigo-950 text-[11px]">
                    <Layers size={13} /> Sheet Excel Terbaca ({sheets.filter((s) => s.selected).length}/{sheets.length}):
                  </span>
                  {sheets.map((s, idx) => (
                    <button
                      key={s.sheetName}
                      type="button"
                      onClick={() => toggleSheetSelection(idx)}
                      title={s.isSummaryHint ? 'Sheet rekap dinonaktifkan otomatis agar tidak double-counting dengan sheet bulanan' : 'Klik untuk aktifkan/nonaktifkan sheet'}
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold border transition ${
                        s.selected
                          ? 'bg-indigo-700 text-white border-indigo-700 shadow-2xs'
                          : 'bg-white text-slate-500 border-slate-300 line-through'
                      }`}
                    >
                      <span>{s.sheetName}</span>
                      {s.dailyColumns.length > 0 && (
                        <span className={`rounded px-1 text-[9px] ${s.selected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>
                          {s.dailyColumns.length}hr
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowMapper((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-2.5 py-1 text-[11px] font-bold text-indigo-900 hover:bg-indigo-100/70 transition"
                >
                  <SlidersHorizontal size={13} />
                  <span>{showMapper ? 'Tutup Pemetaan Kolom' : 'Sesuaikan Pemetaan Kolom'}</span>
                  {showMapper ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
              </div>

              {/* INTERACTIVE COLUMN MAPPER */}
              {showMapper && activeMappingSheet && (
                <div className="rounded-xl border border-indigo-200 bg-white p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-700">Pemetaan Kolom untuk Sheet:</span>
                      <select
                        value={activeMappingSheetIdx}
                        onChange={(e) => setActiveMappingSheetIdx(Number(e.target.value))}
                        className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-bold text-indigo-900"
                      >
                        {sheets.map((s, idx) => (
                          <option key={s.sheetName} value={idx}>
                            {s.sheetName} (Header baris {s.headerStart + 1}–{s.headerEnd + 1})
                          </option>
                        ))}
                      </select>
                      {activeMappingSheet.dailyColumns.length > 0 && (
                        <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          Terdeteksi {activeMappingSheet.dailyColumns.length} Kolom Tanggal Harian (1–31)
                        </span>
                      )}
                    </div>
                    {sheets.length > 1 && (
                      <button
                        type="button"
                        onClick={handleApplyMappingToAllSheets}
                        className="rounded-lg bg-indigo-50 border border-indigo-200 px-2.5 py-1 text-[10px] font-bold text-indigo-800 hover:bg-indigo-100"
                      >
                        Terapkan ke Semua Sheet
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                    {MAPPING_FIELDS.map((mf) => (
                      <div key={mf.key}>
                        <label className={`block text-[10px] font-bold mb-0.5 truncate ${mf.required ? 'text-rose-700' : 'text-slate-600'}`}>
                          {mf.label}
                        </label>
                        <select
                          value={activeMappingSheet.mapping?.[mf.key] ?? ''}
                          onChange={(e) => handleUpdateMapping(activeMappingSheetIdx, mf.key, e.target.value)}
                          className={`w-full rounded-lg border px-1.5 py-1 text-[11px] font-medium ${
                            activeMappingSheet.mapping?.[mf.key] !== null && activeMappingSheet.mapping?.[mf.key] !== undefined
                              ? 'border-emerald-300 bg-emerald-50/40 text-slate-900 font-semibold'
                              : 'border-slate-300 bg-white text-slate-400'
                          }`}
                        >
                          <option value="">-- Lewati --</option>
                          {activeMappingSheet.columns.map((c) => (
                            <option key={c.colIdx} value={c.colIdx}>
                              {c.fullLabel}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 4. SUMMARY STATS & QUICK BATCH/ED FILLER */}
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
              <div className="rounded-xl border border-slate-200 bg-white p-2 text-center shadow-2xs">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Item</span>
                <span className="text-base font-black text-slate-800">{formatNumber(stats.total)}</span>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-2 text-center shadow-2xs">
                <span className="text-[10px] font-extrabold text-emerald-700 uppercase block">Siap Import</span>
                <span className="text-base font-black text-emerald-700">{formatNumber(stats.ready)}</span>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-2 text-center shadow-2xs">
                <span className="text-[10px] font-extrabold text-sky-700 uppercase block">Total Masuk</span>
                <span className="text-base font-black text-sky-700">+{formatNumber(stats.totalIn)}</span>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-2 text-center shadow-2xs">
                <span className="text-[10px] font-extrabold text-amber-700 uppercase block">Keluar Harian</span>
                <span className="text-base font-black text-amber-700">-{formatNumber(stats.totalOut)}</span>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-2 text-center shadow-2xs">
                <span className="text-[10px] font-extrabold text-blue-700 uppercase block">Saldo Akhir</span>
                <span className="text-base font-black text-blue-800">{formatNumber(stats.totalStock)}</span>
              </div>
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-2 text-center shadow-2xs">
                <span className="text-[10px] font-extrabold text-indigo-700 uppercase block">Riwayat Kartu Stok</span>
                <span className="text-base font-black text-indigo-800">{formatNumber(stats.totalTxs)} Trx</span>
              </div>
            </div>

            {/* QUICK BULK BATCH/ED INPUT & SEARCH BAR */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/40 px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 font-extrabold text-amber-900 text-[11px]">
                  <Wand2 size={13} /> Isi Massal Batch/ED (Opsional):
                </span>
                <input
                  type="text"
                  placeholder="Nomor Batch / Lot Asli (Opsional)"
                  value={bulkBatchPrefix}
                  onChange={(e) => setBulkBatchPrefix(e.target.value)}
                  className="w-48 rounded-lg border border-amber-300 bg-white px-2 py-1 text-[11px] font-mono"
                />
                <div className="inline-flex items-center gap-1">
                  <Calendar size={12} className="text-amber-700" />
                  <input
                    type="date"
                    value={bulkExpiryDate}
                    onChange={(e) => setBulkExpiryDate(e.target.value)}
                    className="rounded-lg border border-amber-300 bg-white px-2 py-1 text-[11px]"
                    title="ED Default untuk baris yang belum memiliki ED"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleApplyBulkBatchEd}
                  className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-600 transition"
                >
                  Terapkan ke Daftar
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-52">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Cari nama, kode, batch..."
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white py-1 pl-7 pr-2 text-xs"
                  />
                </div>

                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-bold">
                  {[
                    { id: 'all', label: `Semua (${stats.total})` },
                    { id: 'valid', label: 'Valid' },
                    { id: 'warning', label: 'Peringatan' },
                    { id: 'error', label: `Eror (${stats.error})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className={`rounded-md px-2 py-0.5 transition ${
                        statusFilter === tab.id ? 'bg-blue-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 5. PREVIEW TABLE WITH INLINE EDITABLE BATCH/LOT & ED */}
            <div className="flex-1 overflow-auto rounded-xl border border-slate-200 bg-white shadow-2xs max-h-[340px]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-gradient-to-r from-slate-100 to-blue-50/60 text-[10px] font-black uppercase tracking-wider text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-2 text-center w-9">No</th>
                    <th className="py-2 px-2 w-20">Status</th>
                    <th className="py-2 px-2 min-w-[210px]">Nama Barang, Kode & Spesifikasi</th>
                    <th className="py-2 px-2 w-24">Satuan & Harga</th>
                    <th className="py-2 px-2 w-28">Thn & Sumber</th>
                    <th className="py-2 px-2 w-36">Input Batch / Lot</th>
                    <th className="py-2 px-2 w-36">Input ED</th>
                    <th className="py-2 px-2 text-right w-16">Masuk</th>
                    <th className="py-2 px-2 text-right w-16">Keluar</th>
                    <th className="py-2 px-2 text-right w-20">Saldo</th>
                    <th className="py-2 px-2 text-center w-20">Riwayat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-8 text-center text-slate-400 italic">
                        Tidak ada baris data yang cocok dengan filter
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => {
                      const isExpanded = expandedRowKey === row.groupKey;
                      return (
                        <React.Fragment key={row.groupKey}>
                          <tr
                            className={`hover:bg-blue-50/30 transition ${
                              row.status === 'error'
                                ? 'bg-rose-50/40'
                                : row.status === 'warning'
                                  ? 'bg-amber-50/20'
                                  : ''
                            }`}
                          >
                            <td className="py-1.5 px-2 text-center font-mono text-[10px] text-slate-500">
                              {row.rowNumber}
                            </td>
                            <td className="py-1.5 px-2">
                              {row.status === 'valid' && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 text-emerald-800 px-1.5 py-0.5 text-[9px] font-bold">
                                  <CheckCircle2 size={10} /> Valid
                                </span>
                              )}
                              {row.status === 'warning' && (
                                <button
                                  type="button"
                                  onClick={() => setExpandedRowKey(isExpanded ? null : row.groupKey)}
                                  className="inline-flex items-center gap-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-800 px-1.5 py-0.5 text-[9px] font-bold cursor-pointer transition"
                                  title={row.warnings.join(' | ')}
                                >
                                  <AlertTriangle size={10} /> Catatan
                                </button>
                              )}
                              {row.status === 'error' && (
                                <button
                                  type="button"
                                  onClick={() => setExpandedRowKey(isExpanded ? null : row.groupKey)}
                                  className="inline-flex items-center gap-0.5 rounded bg-rose-100 hover:bg-rose-200 text-rose-800 px-1.5 py-0.5 text-[9px] font-bold cursor-pointer transition"
                                  title={row.errors.join(' | ')}
                                >
                                  <AlertCircle size={10} /> Eror
                                </button>
                              )}
                            </td>
                            <td className="py-1.5 px-2">
                              <div className="font-bold text-slate-900 leading-tight">{row.name || '-'}</div>
                              <div className="text-[10px] text-slate-500 line-clamp-1">
                                {row.code && <span className="font-mono text-blue-900 font-bold mr-1">[{row.code}]</span>}
                                {row.specification || row.category}
                              </div>
                              {row.errors.length > 0 && (
                                <div className="text-[9px] font-bold text-rose-600 mt-0.5">{row.errors.join(' • ')}</div>
                              )}
                            </td>
                            <td className="py-1.5 px-2">
                              <div className="text-[11px] font-bold text-slate-700">{row.unit_label}</div>
                              <div className="text-[10px] font-mono text-slate-500">
                                {row.unit_price ? `Rp ${formatNumber(row.unit_price)}` : '-'}
                              </div>
                            </td>
                            <td className="py-1.5 px-2">
                              <div className="flex flex-col gap-1">
                                <input
                                  type="text"
                                  value={row.fiscal_year}
                                  onChange={(e) => handleRowOverride(row.groupKey, 'fiscal_year', e.target.value)}
                                  className="w-16 rounded border border-blue-200 bg-blue-50/70 px-1 py-0.5 text-[10px] font-mono font-bold text-blue-900"
                                  title="Tahun Anggaran"
                                />
                                <input
                                  type="text"
                                  list="bmhp-budget-options"
                                  value={row.budget_source}
                                  onChange={(e) => handleRowOverride(row.groupKey, 'budget_source', e.target.value)}
                                  className="w-24 rounded border border-indigo-200 bg-indigo-50/70 px-1 py-0.5 text-[10px] font-bold text-indigo-900"
                                  title="Sumber Anggaran"
                                />
                              </div>
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="text"
                                value={row.batch_no || ''}
                                placeholder="Input Batch/Lot..."
                                onChange={(e) => handleRowOverride(row.groupKey, 'batch_no', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-mono text-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="date"
                                value={row.expiry_date || ''}
                                onChange={(e) => handleRowOverride(row.groupKey, 'expiry_date', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-1.5 py-1 text-[11px] text-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                              />
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono text-[11px] font-bold text-sky-700">
                              {row.opening_stock > 0 && !row.has_movements
                                ? formatNumber(row.opening_stock)
                                : row.total_in > 0
                                  ? `+${formatNumber(row.total_in)}`
                                  : '0'}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono text-[11px] font-bold text-amber-700">
                              {row.total_out > 0 ? `-${formatNumber(row.total_out)}` : '0'}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono text-xs font-black text-emerald-800">
                              {formatNumber(row.calculated_stock)}
                            </td>
                            <td className="py-1.5 px-2 text-center">
                              {row.transactions?.length > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => setExpandedRowKey(isExpanded ? null : row.groupKey)}
                                  className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-800 hover:bg-indigo-100"
                                >
                                  <History size={10} />
                                  <span>{row.transactions.length}</span>
                                </button>
                              ) : (
                                <span className="text-[10px] text-slate-400">Saldo Awal</span>
                              )}
                            </td>
                          </tr>

                          {/* EXPANDABLE TRANSACTION HISTORY PREVIEW */}
                          {isExpanded && row.transactions?.length > 0 && (
                            <tr className="bg-slate-50">
                              <td colSpan={11} className="px-4 py-2.5 border-b border-indigo-100">
                                <div className="text-[11px] font-bold text-indigo-950 mb-1.5 flex items-center justify-between">
                                  <span>
                                    Rincian Riwayat Transaksi Kartu Stok — {row.name} ({row.transactions.length} transaksi)
                                  </span>
                                  {row.opening_stock > 0 && (
                                    <span className="text-slate-600">Saldo Awal: {formatNumber(row.opening_stock)}</span>
                                  )}
                                </div>
                                <div className="max-h-40 overflow-auto rounded-lg border border-slate-200 bg-white">
                                  <table className="w-full text-[11px]">
                                    <thead className="bg-slate-100 text-[10px] uppercase text-slate-600">
                                      <tr>
                                        <th className="py-1 px-2 text-left">Tanggal</th>
                                        <th className="py-1 px-2 text-left">Jenis</th>
                                        <th className="py-1 px-2 text-right">Jumlah</th>
                                        <th className="py-1 px-2 text-left">Keterangan</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {row.transactions.map((tx, tIdx) => (
                                        <tr key={tIdx}>
                                          <td className="py-1 px-2 font-mono">{formatDate(tx.trx_date)}</td>
                                          <td className="py-1 px-2">
                                            <span
                                              className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                                                tx.type === 'MASUK'
                                                  ? 'bg-sky-100 text-sky-800'
                                                  : 'bg-amber-100 text-amber-800'
                                              }`}
                                            >
                                              {tx.type}
                                            </span>
                                          </td>
                                          <td className="py-1 px-2 text-right font-mono font-bold">
                                            {tx.type === 'MASUK' ? `+${formatNumber(tx.quantity)}` : `-${formatNumber(tx.quantity)}`}
                                          </td>
                                          <td className="py-1 px-2 text-slate-600">{tx.notes}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
              <datalist id="bmhp-budget-options">
                {BUDGET_OPTIONS.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </div>
          </>
        )}

        {/* 6. FOOTER */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-2 border-t border-slate-200">
          <div className="text-xs text-slate-500">
            {parsedRows.length > 0 ? (
              <span>
                File: <strong className="text-slate-800">{file?.name}</strong> • Siap import{' '}
                <strong className="text-emerald-700">{formatNumber(stats.ready)}</strong> item BMHP ({formatNumber(stats.totalTxs)} transaksi ke Master Data, Stok & Kartu Stok).
              </span>
            ) : (
              <span>Pilih file Excel Buku Bantu CSSD atau template standar untuk melihat preview & mengisi Batch/ED.</span>
            )}
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <Button variant="secondary" onClick={handleClose} disabled={loading}>
              Batal
            </Button>
            <Button
              variant="primary"
              onClick={handleImportSubmit}
              disabled={loading || stats.ready === 0}
              loading={loading}
              icon={FileCheck}
            >
              <span>Import {formatNumber(stats.ready)} Data BMHP</span>
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
