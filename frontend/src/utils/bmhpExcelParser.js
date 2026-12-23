import * as XLSX from 'xlsx';

const MONTH_ALIASES = [
  { num: 1, label: 'Januari', keys: ['januari', 'january', 'jan'] },
  { num: 2, label: 'Februari', keys: ['februari', 'pebruari', 'february', 'feb'] },
  { num: 3, label: 'Maret', keys: ['maret', 'march', 'mar'] },
  { num: 4, label: 'April', keys: ['april', 'apr'] },
  { num: 5, label: 'Mei', keys: ['mei', 'may'] },
  { num: 6, label: 'Juni', keys: ['juni', 'june', 'jun'] },
  { num: 7, label: 'Juli', keys: ['juli', 'july', 'jul'] },
  { num: 8, label: 'Agustus', keys: ['agustus', 'agust', 'agu', 'agt', 'august', 'aug'] },
  { num: 9, label: 'September', keys: ['september', 'sept', 'sep'] },
  { num: 10, label: 'Oktober', keys: ['oktober', 'october', 'okt', 'oct'] },
  { num: 11, label: 'November', keys: ['november', 'nov'] },
  { num: 12, label: 'Desember', keys: ['desember', 'december', 'des', 'dec'] },
];

const MONTH_TEXT_TO_NUM = MONTH_ALIASES.reduce((acc, m) => {
  m.keys.forEach((k) => {
    acc[k] = m.num;
  });
  return acc;
}, {});

const SUMMARY_ROW_PREFIXES = [
  'jumlah',
  'total',
  'subtotal',
  'sub total',
  'grand total',
  'jumlah total',
  'jumlah keseluruhan',
  'jumlah penerimaan',
  'jumlah pengeluaran',
  'mengetahui',
  'kepala',
  'pengurus',
  'tangerang',
  'serpong',
];

export const MAPPING_FIELDS = [
  { key: 'name', label: 'Nama Barang *', required: true },
  { key: 'specification', label: 'Spesifikasi' },
  { key: 'unitName', label: 'Instalasi / Unit' },
  { key: 'basthpNo', label: 'Nomor BASTHP / BAST Mutasi' },
  { key: 'code', label: 'Kode Barang' },
  { key: 'accountCode', label: 'Kode Rekening' },
  { key: 'unitLabel', label: 'Satuan' },
  { key: 'unitPrice', label: 'Harga Satuan' },
  { key: 'fiscalYear', label: 'Tahun Perolehan / Anggaran' },
  { key: 'budgetSource', label: 'Sumber Penerimaan / Anggaran' },
  { key: 'openingStock', label: 'Saldo Awal / Sisa Lalu' },
  { key: 'qtyIn', label: 'Volume Penerimaan (Masuk)' },
  { key: 'dateIn', label: 'Tanggal Penerimaan / Transaksi' },
  { key: 'qtyOut', label: 'Total Pemakaian / Pengeluaran' },
  { key: 'qtyOutMutasi', label: 'Pengeluaran Mutasi UPT' },
  { key: 'qtyOutReklas', label: 'Pengeluaran Reklas BM' },
  { key: 'qtyOutExpired', label: 'Pengeluaran Expired' },
  { key: 'dateOut', label: 'Tgl Pengeluaran' },
  { key: 'excelBalance', label: 'Saldo Akhir (Pembanding)' },
  { key: 'batchNo', label: 'Batch / Lot (Jika Ada)' },
  { key: 'expiryDate', label: 'ED (Jika Ada)' },
  { key: 'category', label: 'Kategori' },
  { key: 'notes', label: 'Catatan / Keterangan' },
];

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function formatValidYmd(year, month, day) {
  const y = Number(year) || new Date().getFullYear();
  const m = Math.min(Math.max(Number(month) || 1, 1), 12);
  const maxDay = new Date(y, m, 0).getDate();
  const d = Math.min(Math.max(Number(day) || 1, 1), maxDay);
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

export function lastDayOfMonthYmd(year, month) {
  const y = Number(year) || new Date().getFullYear();
  const m = Math.min(Math.max(Number(month) || 1, 1), 12);
  const maxDay = new Date(y, m, 0).getDate();
  return `${y}-${pad2(m)}-${pad2(maxDay)}`;
}

/**
 * Parse angka format Indonesia (699.300,00 / Rp 1.250.000) maupun standar (1250000.50).
 */
export function parseIndonesianNumber(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;

  let str = String(val)
    .trim()
    .replace(/rp\.?/gi, '')
    .replace(/\s+/g, '');

  if (!str || str === '-' || str === '—') return 0;
  str = str.replace(/[^0-9.,-]/g, '');
  if (!str || str === '-') return 0;

  const hasComma = str.includes(',');
  const hasDot = str.includes('.');

  if (hasComma && hasDot) {
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      // Indonesia: 1.250.000,50
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      // US/UK: 1,250,000.50
      str = str.replace(/,/g, '');
    }
  } else if (hasComma) {
    // 1,250,000 vs 12,5
    if (/^-?\d{1,3}(,\d{3})+$/.test(str)) {
      str = str.replace(/,/g, '');
    } else {
      str = str.replace(/,/g, '.');
    }
  } else if (hasDot) {
    // 699.300 atau 1.250.000 -> pemisah ribuan
    if (/^-?\d{1,3}(\.\d{3})+$/.test(str)) {
      str = str.replace(/\./g, '');
    }
  }

  const parsed = parseFloat(str);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Parse tanggal Excel (serial Excel, Date, DD/MM/YYYY, DD Bulan YYYY, YYYY-MM-DD).
 */
export function parseExcelDate(val) {
  if (val === null || val === undefined || val === '') return null;

  if (typeof val === 'number' && val > 20000 && val < 80000) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${pad2(parsed.m)}-${pad2(parsed.d)}`;
    }
  }

  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const shifted = new Date(val.getTime() + 6 * 3600 * 1000);
    return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
  }

  const str = String(val).trim();
  if (!str || str === '-') return null;

  // YYYY-MM-DD atau YYYY/MM/DD
  const ymd = str.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (ymd) {
    return formatValidYmd(ymd[1], ymd[2], ymd[3]);
  }

  // DD/MM/YYYY atau DD-MM-YYYY
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const yr = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return formatValidYmd(yr, dmy[2], dmy[1]);
  }

  // "30 Oktober 2026" atau "5 Jan 26"
  const textMatch = str.toLowerCase().match(/(\d{1,2})\s+([a-z]+)\s+(\d{2,4})/);
  if (textMatch) {
    const mNum = MONTH_TEXT_TO_NUM[textMatch[2]];
    if (mNum) {
      const yr = textMatch[3].length === 2 ? `20${textMatch[3]}` : textMatch[3];
      return formatValidYmd(yr, mNum, textMatch[1]);
    }
  }

  // YYYY-MM (bulan & tahun saja -> tanggal 1 atau akhir bulan untuk ED)
  const ymOnly = str.match(/^(\d{4})[/-](\d{1,2})$/);
  if (ymOnly) {
    return formatValidYmd(ymOnly[1], ymOnly[2], 1);
  }

  return null;
}

export function detectMonthFromText(text) {
  if (!text) return null;
  const lower = String(text).toLowerCase();
  for (const m of MONTH_ALIASES) {
    for (const key of m.keys) {
      const re = new RegExp(`(^|[^a-z])${key}([^a-z]|$)`, 'i');
      if (re.test(lower)) {
        return { num: m.num, label: m.label };
      }
    }
  }
  return null;
}

export function detectYearFromText(text) {
  if (!text) return null;
  const match = String(text).match(/\b(202[0-9]|203[0-9])\b/);
  return match ? match[1] : null;
}

export function normalizeBudgetSource(raw, fallbackBudget = 'BLUD') {
  const txt = String(raw || '').trim();
  if (!txt) return fallbackBudget;
  const upper = txt.toUpperCase();
  if (upper.includes('BLUD')) return 'BLUD';
  if (upper.includes('APBD')) return 'APBD';
  if (upper.includes('DAK')) return 'DAK';
  if (upper.includes('BOK')) return 'BOK';
  if (upper.includes('HIBAH')) return 'HIBAH';
  if (upper.includes('SALDO AWAL')) return txt.slice(0, 50);
  return txt.slice(0, 50);
}

export function inferCategoryFromItem(name, spec) {
  const text = `${name || ''} ${spec || ''}`.toLowerCase();
  if (/pouch|reel|roll|rollan|stericlin|wrapping|crepe|kertas|kemasan|plastik/.test(text)) {
    return 'Kemasan Steril';
  }
  if (/indikator|indicator|bowie|spore|biologi|strip|tape|autoclave tape|attlest|attest/.test(text)) {
    return 'Indikator Kimia & Biologi';
  }
  if (/enzym|enzim|disinfektan|desinfektan|alkaline|detergent|sabun|cairan|alkohol|chlorine|peroxide|cidex|stabimed/.test(text)) {
    return 'Cairan & Desinfektan';
  }
  if (/masker|handscoon|sarung tangan|apron|apd|topi|shoe cover|kacamata|goggle/.test(text)) {
    return 'APD CSSD';
  }
  return 'Kemasan Steril';
}

function cleanHeaderKey(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanAlphaNum(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Bangun grid 2D dengan memperluas sel merge di baris-baris atas (area kop & header tabel).
 */
function buildExpandedHeaderGrid(ws, rawRows, scanLimit = 30) {
  const maxRows = Math.min(rawRows.length, scanLimit);
  const maxCols = rawRows.slice(0, maxRows).reduce((m, r) => Math.max(m, r.length), 0);
  const grid = Array.from({ length: maxRows }, (_, r) => {
    const row = new Array(maxCols).fill('');
    for (let c = 0; c < maxCols; c++) {
      const val = rawRows[r]?.[c];
      row[c] = val !== null && val !== undefined ? String(val).replace(/\s+/g, ' ').trim() : '';
    }
    return row;
  });

  const merges = ws['!merges'] || [];
  merges.forEach((m) => {
    if (m.s.r >= maxRows) return;
    const val = grid[m.s.r]?.[m.s.c];
    if (!val) return;
    const endR = Math.min(m.e.r, maxRows - 1);
    const endC = Math.min(m.e.c, maxCols - 1);
    for (let r = m.s.r; r <= endR; r++) {
      for (let c = m.s.c; c <= endC; c++) {
        if (!grid[r][c]) grid[r][c] = val;
      }
    }
  });

  return { grid, maxCols };
}

/**
 * Deteksi baris header utama dan kemungkinan sub-header di bawahnya (2-3 baris header Buku Bantu).
 */
function detectHeaderBounds(grid, rawRows) {
  const HEADER_KEYWORDS = [
    { kw: 'nama barang', score: 5 },
    { kw: 'nama persediaan', score: 5 },
    { kw: 'uraian barang', score: 5 },
    { kw: 'spesifikasi', score: 4 },
    { kw: 'kode barang', score: 4 },
    { kw: 'kode rekening', score: 4 },
    { kw: 'harga satuan', score: 4 },
    { kw: 'penerimaan', score: 3 },
    { kw: 'pengeluaran', score: 3 },
    { kw: 'saldo awal', score: 4 },
    { kw: 'saldo akhir', score: 4 },
    { kw: 'jumlah saldo awal', score: 5 },
    { kw: 'satuan', score: 2.5 },
    { kw: 'volume', score: 2 },
    { kw: 'saldo', score: 2 },
    { kw: 'masuk', score: 1.5 },
    { kw: 'keluar', score: 1.5 },
    { kw: 'sumber anggaran', score: 3 },
    { kw: 'tahun anggaran', score: 3 },
    { kw: 'batch', score: 2 },
    { kw: 'uraian', score: 2 },
  ];

  let bestRow = 0;
  let bestScore = -1;

  for (let r = 0; r < grid.length; r++) {
    const rowCells = grid[r].map((c) => cleanHeaderKey(c));
    const uniqueNonEmpty = new Set(rowCells.filter(Boolean));
    if (uniqueNonEmpty.size < 2) continue;

    let score = 0;
    const matchedKws = new Set();
    uniqueNonEmpty.forEach((cell) => {
      HEADER_KEYWORDS.forEach(({ kw, score: pts }) => {
        if (cell.includes(kw) && !matchedKws.has(kw)) {
          matchedKws.add(kw);
          score += pts;
        }
      });
    });

    if (score > bestScore) {
      bestScore = score;
      bestRow = r;
    }
  }

  // Jika skor di baris terbaik sangat kecil, fallback baris non-kosong pertama
  if (bestScore <= 1) {
    bestRow = rawRows.findIndex((r) => r.filter((c) => String(c || '').trim() !== '').length >= 2);
    if (bestRow < 0) bestRow = 0;
  }

  // Cari indeks kolom Nama Barang pada bestRow agar tidak salah mengira baris data sebagai sub-header
  const bestRowCells = grid[bestRow] || [];
  const nameColIdx = bestRowCells.findIndex((c) => {
    const lc = cleanHeaderKey(c);
    return lc.includes('nama barang') || lc.includes('nama persediaan') || lc.includes('uraian barang') || lc === 'uraian' || lc === 'nama';
  });

  // Cek apakah baris di bawah bestRow merupakan sub-header (mis. Volume / Harga / 1..31)
  let headerStart = bestRow;
  let headerEnd = bestRow;

  const isSubHeaderRow = (rIdx) => {
    if (rIdx >= rawRows.length) return false;
    const cells = (rawRows[rIdx] || []).map((c) => String(c ?? '').trim());
    const nonEmpty = cells.filter(Boolean);
    if (nonEmpty.length === 0) return false;

    // Jika sel di kolom Nama Barang terisi teks produk (bukan kata kunci sub-header), maka ini BARIS DATA!
    if (nameColIdx >= 0 && cells[nameColIdx]) {
      const nc = cleanHeaderKey(cells[nameColIdx]);
      const isNameSubHeader = /^(nama|nama barang|uraian|spesifikasi|jenis|satuan|barang)$/i.test(nc);
      if (!isNameSubHeader) return false;
    }

    // Hitung sel yang berupa angka hari (1..31) unik & urut naik
    const parsedDays = nonEmpty
      .filter((c) => /^(?:tgl\.?\s*)?([1-9]|[12]\d|3[01])$/i.test(c))
      .map((c) => parseInt(c.replace(/[^0-9]/g, ''), 10));
    const uniqueDays = new Set(parsedDays);
    let ascendingCount = 0;
    for (let i = 1; i < parsedDays.length; i++) {
      if (parsedDays[i] > parsedDays[i - 1]) ascendingCount += 1;
    }
    if (uniqueDays.size >= 5 && ascendingCount >= uniqueDays.size - 2) return true;

    // Cek apakah berisi sub-label kolom umum
    const subKwRegex = /^(vol|volume|jml|jumlah|qty|harga|hrg|total|nilai|satuan|tgl|tanggal|rp|masuk|keluar|awal|akhir|sisa|spesifikasi|ket|keterangan|kode)/i;
    const subMatches = nonEmpty.filter((c) => subKwRegex.test(c));
    return subMatches.length >= 2;
  };

  if (isSubHeaderRow(headerEnd + 1)) {
    headerEnd += 1;
    if (isSubHeaderRow(headerEnd + 1)) {
      headerEnd += 1;
    }
  }

  // Cek apakah 1 baris di atas bestRow adalah parent header gabungan (misal header 2 tingkat)
  if (headerStart > 0) {
    const prevCells = (grid[headerStart - 1] || []).map((c) => cleanHeaderKey(c));
    const hasParentGroup = prevCells.some((c) =>
      /(penerimaan|pengeluaran|saldo|identitas|persediaan|barang|mutasi|tanggal)/i.test(c)
    );
    const prevUniqueCount = new Set(prevCells.filter(Boolean)).size;
    if (hasParentGroup && prevUniqueCount >= 2 && !prevCells[0]?.includes('pemerintah') && !prevCells[0]?.includes('rsud')) {
      headerStart -= 1;
    }
  }

  return { headerStart, headerEnd, dataStartRow: headerEnd + 1 };
}

/**
 * Bangun definisi tiap kolom & deteksi kolom tanggal harian (1..31).
 */
function buildColumnDefs(grid, rawRows, headerStart, headerEnd) {
  const maxCols = Math.max(
    grid[headerStart]?.length || 0,
    grid[headerEnd]?.length || 0,
    (rawRows[headerEnd] || []).length
  );

  const cols = [];
  for (let c = 0; c < maxCols; c++) {
    const parts = [];
    for (let r = headerStart; r <= headerEnd; r++) {
      const val = grid[r]?.[c] ?? String(rawRows[r]?.[c] ?? '').trim();
      if (val && parts[parts.length - 1] !== val) {
        parts.push(val);
      }
    }
    const leafLabel = String(rawRows[headerEnd]?.[c] ?? grid[headerEnd]?.[c] ?? '').trim();
    const parentLabel = headerEnd > headerStart ? String(grid[headerStart]?.[c] ?? '').trim() : '';
    const fullLabel = parts.join(' - ').trim();

    cols.push({
      colIdx: c,
      fullLabel,
      parentLabel,
      leafLabel: leafLabel || fullLabel,
    });
  }

  // Deteksi kolom pengeluaran harian (1..31)
  const dayCandidates = cols
    .map((col) => {
      const leafClean = col.leafLabel.replace(/\s+/g, ' ').trim();
      const m = leafClean.match(/^(?:tgl\.?\s*|tanggal\s*)?([1-9]|[12]\d|3[01])$/i);
      if (!m) return null;
      const day = parseInt(m[1], 10);
      if (day < 1 || day > 31) return null;
      // Jangan sampai kolom "No" atau "Tahun" dianggap tanggal
      if (/^(no|nomor|kode|harga|satuan)/i.test(col.parentLabel)) return null;
      return { colIdx: col.colIdx, day, parentLabel: col.parentLabel };
    })
    .filter(Boolean);

  // Validasi bahwa kandidat hari memang blok tanggal harian (minimal 5 kolom hari berurutan / di bawah header pengeluaran/tanggal/harian)
  let dailyColumns = [];
  if (dayCandidates.length >= 5) {
    dailyColumns = dayCandidates.map(({ colIdx, day }) => ({ colIdx, day }));
  } else if (dayCandidates.length >= 1) {
    const underOutHeader = dayCandidates.filter((d) =>
      /(pengeluaran|keluar|harian|pemakaian|distribusi|tanggal|tgl)/i.test(d.parentLabel)
    );
    if (underOutHeader.length >= 1) {
      dailyColumns = underOutHeader.map(({ colIdx, day }) => ({ colIdx, day }));
    }
  }

  return {
    columns: cols.filter((col) => col.fullLabel !== ''),
    allColumns: cols,
    dailyColumns,
  };
}

/**
 * Pemetaan otomatis kolom Excel ke field sistem (mendukung format Buku Bantu CSSD & Template Standar).
 */
export function autoMapColumns(columns, dailyColumns = []) {
  const dailyIdxSet = new Set(dailyColumns.map((d) => d.colIdx));
  const mapping = {};
  const usedCols = new Set();

  const findBest = (matchers, { excludeRegex = null, allowAlreadyUsed = false } = {}) => {
    for (const matcher of matchers) {
      const found = columns.find((col) => {
        if (dailyIdxSet.has(col.colIdx)) return false;
        if (!allowAlreadyUsed && usedCols.has(col.colIdx)) return false;
        const full = cleanHeaderKey(col.fullLabel);
        const leaf = cleanHeaderKey(col.leafLabel);
        if (excludeRegex && (excludeRegex.test(full) || excludeRegex.test(leaf))) return false;
        return matcher(full, leaf, cleanAlphaNum(col.fullLabel), cleanAlphaNum(col.leafLabel));
      });
      if (found) {
        usedCols.add(found.colIdx);
        return found.colIdx;
      }
    }
    return null;
  };

  const PRICE_EXCLUDE = /(jumlah harga|total harga|nilai persediaan|total nilai|subtotal|tanggal|tgl)/i;
  const QTY_EXCLUDE = /(harga|nilai|rupiah|jumlah harga|total harga|biaya|rp\b|tanggal|tgl)/i;

  mapping.name = findBest([
    (f, l) => l === 'nama barang *' || l === 'nama barang' || f === 'nama barang',
    (f, l) => l === 'nama persediaan' || l === 'uraian barang' || l === 'nama item',
    (f, l) => (f.includes('nama barang') || f.includes('nama persediaan') || f.includes('uraian barang')) && !f.includes('spesifikasi'),
    (f, l) => l === 'uraian' || l === 'nama bmhp' || l === 'nama alat' || l === 'nama',
    (f) => f.includes('nama') && !f.includes('spesifikasi') && !f.includes('petugas') && !f.includes('pabrik'),
  ]);

  mapping.specification = findBest([
    (f, l) => l === 'spesifikasi' || l === 'spesifikasi barang' || l === 'spesifikasi nama barang',
    (f) => f.includes('spesifikasi') || f.includes('spek'),
    (f, l) => l === 'ukuran' || l === 'merk/ukuran' || l === 'deskripsi',
  ]);

  mapping.unitName = findBest([
    (f, l) => l === 'instalasi/unit' || l === 'instalasi / unit' || l === 'instalasi' || l === 'unit',
    (f) => f.includes('instalasi') || f.includes('ruangan') || f.includes('lokasi penyimpanan'),
  ]);

  mapping.accountCode = findBest([
    (f, l) => l === 'kode rekening' || f === 'kode rekening',
    (f) => f.includes('rekening'),
  ]);

  mapping.code = findBest([
    (f, l) => l === 'kode barang' || l === 'kd barang' || l === 'kd. barang',
    (f) => f.includes('kode barang') || f.includes('kode persediaan') || f.includes('item code'),
    (f, l) => l === 'kode' || l === 'code',
  ]);

  mapping.unitLabel = findBest([
    (f, l) => l === 'satuan' || l === 'satuan barang' || l === 'satuan unit',
    (f, l) => f.includes('satuan') || f === 'unit' || l === 'unit' || l === 'sat',
  ]);

  mapping.unitPrice = findBest(
    [
      (f, l) => l === 'harga satuan (rp)' || l === 'harga satuan' || f.includes('harga satuan'),
      (f, l) => l === 'harga' || l === 'hrg satuan' || l === 'harga beli' || l === 'unit price',
      (f) => f.includes('harga'),
    ],
    { excludeRegex: PRICE_EXCLUDE }
  );

  mapping.fiscalYear = findBest([
    (f, l) => l === 'tahun anggaran *' || l === 'tahun anggaran' || f.includes('tahun anggaran'),
    (f, l) => l === 'tahun' || l === 'thn anggaran' || l === 'thn' || l === 'ta',
  ]);

  mapping.budgetSource = findBest([
    (f, l) => l === 'sumber anggaran *' || l === 'sumber anggaran' || f.includes('sumber anggaran'),
    (f, l) => l === 'sumber dana' || l === 'sumber' || l === 'jenis anggaran' || l === 'anggaran',
  ]);

  mapping.openingStock = findBest(
    [
      (f, l) => l === 'jumlah saldo awal *' || l === 'jumlah saldo awal' || l === 'saldo awal',
      (f) => f.includes('saldo awal') || f.includes('stok awal') || f.includes('sisa bulan lalu') || f.includes('sisa awal'),
    ],
    { excludeRegex: QTY_EXCLUDE }
  );

  mapping.qtyIn = findBest(
    [
      (f, l) => f.includes('penerimaan') && (l.includes('volume') || l.includes('vol') || l.includes('qty') || l.includes('jumlah')),
      (f, l) => l === 'volume penerimaan' || l === 'barang masuk' || l === 'volume masuk' || l === 'masuk',
      (f) => f.includes('penerimaan') || f.includes('barang masuk') || f.includes('jml masuk'),
      (f, l) => l === 'volume' || l === 'vol',
    ],
    { excludeRegex: QTY_EXCLUDE }
  );

  mapping.dateIn = findBest([
    (f) => f.includes('penerimaan') && (f.includes('tanggal') || f.includes('tgl')),
    (f, l) => l === 'tanggal penerimaan' || l === 'tgl penerimaan' || l === 'tgl masuk' || l === 'tanggal masuk',
    (f, l) => l === 'tanggal transaksi' || l === 'tanggal' || l === 'tgl',
  ]);

  mapping.qtyOut = findBest(
    [
      (f, l) => f.includes('pengeluaran') && (l.includes('total') || l.includes('jumlah') || l.includes('volume') || l.includes('vol')),
      (f, l) => l === 'total pengeluaran' || l === 'jumlah pengeluaran' || l === 'volume pengeluaran' || l === 'pengeluaran',
      (f, l) => l === 'barang keluar' || l === 'keluar' || l === 'pemakaian' || l === 'jml keluar',
      (f) => f.includes('pengeluaran') || f.includes('pemakaian'),
    ],
    { excludeRegex: QTY_EXCLUDE }
  );

  mapping.dateOut = findBest([
    (f) => f.includes('pengeluaran') && (f.includes('tanggal') || f.includes('tgl')),
    (f, l) => l === 'tanggal pengeluaran' || l === 'tgl pengeluaran' || l === 'tgl keluar' || l === 'tanggal keluar',
  ]);

  mapping.excelBalance = findBest(
    [
      (f, l) => l === 'saldo akhir' || l === 'saldo' || l === 'sisa stok' || l === 'sisa' || l === 'stok akhir',
      (f) => (f.includes('saldo') || f.includes('sisa')) && !f.includes('awal') && !f.includes('lalu'),
    ],
    { excludeRegex: QTY_EXCLUDE }
  );

  mapping.batchNo = findBest([
    (f, l) => l === 'nomor batch / lot *' || f.includes('batch') || f.includes('lot'),
  ]);

  mapping.expiryDate = findBest([
    (f, l) => l === 'tanggal kadaluarsa (ed) *' || f.includes('kadaluarsa') || f.includes('kedaluwarsa') || f.includes('expired') || l === 'ed',
  ]);

  mapping.category = findBest([
    (f, l) => l === 'kategori' || l === 'category',
  ]);

  mapping.notes = findBest([
    (f, l) => l === 'catatan / keterangan' || l === 'keterangan' || l === 'catatan' || l === 'ket' || l === 'notes',
  ]);

  return mapping;
}

/**
 * Parse satu file Excel workbook (semua sheet) dan ekstrak struktur mentah per sheet.
 */
export function readExcelWorkbookRaw(arrayBuffer, { defaultFiscalYear, defaultBudgetSource } = {}) {
  const wb = XLSX.read(arrayBuffer, { type: 'array', cellDates: false });
  const sheets = [];

  wb.SheetNames.forEach((sheetName, sheetOrder) => {
    const ws = wb.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });
    if (!rawRows || rawRows.length < 2) return;

    const { grid } = buildExpandedHeaderGrid(ws, rawRows, 30);
    const { headerStart, headerEnd, dataStartRow } = detectHeaderBounds(grid, rawRows);
    const { columns, allColumns, dailyColumns } = buildColumnDefs(grid, rawRows, headerStart, headerEnd);

    if (columns.length === 0) return;

    // Ekstrak metadata dari kop atas sheet & nama sheet
    const bannerText = rawRows
      .slice(0, headerStart)
      .flat()
      .map((c) => String(c || '').trim())
      .filter(Boolean)
      .join(' ');

    const monthFromName = detectMonthFromText(sheetName);
    const monthFromBanner = detectMonthFromText(bannerText);
    const detectedMonth = monthFromName || monthFromBanner;
    const detectedYear = detectYearFromText(sheetName) || detectYearFromText(bannerText) || defaultFiscalYear || String(new Date().getFullYear());
    const detectedBudget = bannerText ? normalizeBudgetSource(bannerText, '') : '';

    // Hitung perkiraan baris non-kosong setelah header
    const dataRows = rawRows.slice(dataStartRow);
    const nonEmptyCount = dataRows.filter((r) =>
      r.some((c) => c !== null && c !== undefined && String(c).trim() !== '')
    ).length;

    if (nonEmptyCount === 0) return;

    const mapping = autoMapColumns(columns, dailyColumns);
    const lowerName = sheetName.toLowerCase();
    const isMetaSheet = /(petunjuk|panduan|cover|daftar isi)/i.test(lowerName);

    sheets.push({
      sheetName,
      sheetOrder,
      headerStart,
      headerEnd,
      dataStartRow,
      columns,
      allColumns,
      dailyColumns,
      mapping,
      rawRows: dataRows,
      rowCountEstimate: nonEmptyCount,
      detectedMonthNum: detectedMonth?.num || null,
      detectedMonthLabel: detectedMonth?.label || null,
      detectedYear,
      detectedBudget: detectedBudget || defaultBudgetSource || 'BLUD',
      selected: !isMetaSheet,
    });
  });

  // Jika ada sheet bulanan (>= 2 sheet punya detectedMonthNum) dan juga ada sheet "REKAP", tetap aktifkan semua bulanan;
  // sheet REKAP otomatis non-aktif default supaya tidak double-counting dengan sheet Jan-Okt (user masih bisa centang manual).
  const monthSheets = sheets.filter((s) => s.detectedMonthNum !== null);
  if (monthSheets.length >= 2) {
    sheets.forEach((s) => {
      if (s.detectedMonthNum === null && /(rekap|ringkasan|summary|total)/i.test(s.sheetName)) {
        s.selected = false;
        s.isSummaryHint = true;
      }
    });
  }

  return sheets;
}

function getCell(row, colIdx) {
  if (colIdx === null || colIdx === undefined) return '';
  return row?.[colIdx] ?? '';
}

function isSummaryOrSpacerRow(row, mapping) {
  const nameVal = String(getCell(row, mapping.name) || '').trim();
  const lowerName = nameVal.toLowerCase();
  if (lowerName && SUMMARY_ROW_PREFIXES.some((p) => lowerName === p || lowerName.startsWith(`${p} `) || lowerName.startsWith(`${p}:`))) {
    return true;
  }
  // Cek juga kolom-kolom awal kalau baris adalah baris TOTAL / JUMLAH
  for (let i = 0; i < Math.min(row.length, 5); i++) {
    const cellTxt = String(row[i] ?? '').trim().toLowerCase();
    if (cellTxt && SUMMARY_ROW_PREFIXES.some((p) => cellTxt === p || cellTxt.startsWith(`${p} `) || cellTxt.startsWith(`${p}:`))) {
      return true;
    }
  }
  return false;
}

function isRepeatedHeaderRow(row, mapping) {
  const nameVal = cleanHeaderKey(getCell(row, mapping.name));
  if (!nameVal) return false;
  return ['nama barang', 'nama persediaan', 'uraian barang', 'nama barang *', 'nama item'].includes(nameVal);
}

/**
 * Olah seluruh sheet terpilih menjadi daftar item BMHP terintegrasi + riwayat transaksi MASUK & KELUAR harian.
 */
export function buildBmhpImportRows(sheets, {
  defaultFiscalYear = String(new Date().getFullYear()),
  defaultBudgetSource = 'BLUD',
  overrides = {},
} = {}) {
  const activeSheets = sheets.filter((s) => s.selected);
  const groupedMap = new Map();
  let rawProcessedCount = 0;

  // Urutkan sheet secara kronologis berdasarkan bulan jika ada
  const orderedSheets = [...activeSheets].sort((a, b) => {
    const am = a.detectedMonthNum || 99;
    const bm = b.detectedMonthNum || 99;
    if (am !== bm) return am - bm;
    return a.sheetOrder - b.sheetOrder;
  });

  orderedSheets.forEach((sheet) => {
    const map = sheet.mapping || {};
    let currentMonth = sheet.detectedMonthNum || 1;
    let currentYear = sheet.detectedYear || defaultFiscalYear;
    const sheetOrderIdx = sheet.detectedMonthNum || (sheet.sheetOrder + 1);

    sheet.rawRows.forEach((row) => {
      if (!Array.isArray(row)) return;
      const nonEmpty = row.some((c) => c !== null && c !== undefined && String(c).trim() !== '');
      if (!nonEmpty) return;

      // Deteksi sub-banner bulan di dalam sheet tunggal (misal "BULAN FEBRUARI 2026")
      const rowJoined = row.map((c) => String(c || '').trim()).filter(Boolean).join(' ');
      if (row.filter((c) => String(c || '').trim() !== '').length <= 2) {
        const subMonth = detectMonthFromText(rowJoined);
        const subYear = detectYearFromText(rowJoined);
        if (subMonth && /bulan|periode|202\d/i.test(rowJoined)) {
          currentMonth = subMonth.num;
          if (subYear) currentYear = subYear;
          return;
        }
      }

      if (isSummaryOrSpacerRow(row, map)) return;
      if (isRepeatedHeaderRow(row, map)) return;

      // Filter hanya data Instalasi/Unit CSSD (abaikan Farmasi / unit lain)
      const rawUnitName = String(getCell(row, map.unitName) || '').trim();
      if (rawUnitName && !/cssd/i.test(rawUnitName)) return;

      const rawName = String(getCell(row, map.name) || '').trim();
      const rawCode = String(getCell(row, map.code) || '').trim();
      const rawAccountCode = String(getCell(row, map.accountCode) || '').trim();
      const rawSpec = String(getCell(row, map.specification) || '').trim();
      const rawUnit = String(getCell(row, map.unitLabel) || '').trim() || 'pcs';
      const unitPrice = parseIndonesianNumber(getCell(row, map.unitPrice));

      // Cek apakah ada nilai angka transaksi di baris ini
      const openVal = parseIndonesianNumber(getCell(row, map.openingStock));
      const inVal = parseIndonesianNumber(getCell(row, map.qtyIn));
      const outSummaryVal = parseIndonesianNumber(getCell(row, map.qtyOut));
      const excelBalVal = map.excelBalance !== null && map.excelBalance !== undefined
        ? parseIndonesianNumber(getCell(row, map.excelBalance))
        : null;

      // Hitung pengeluaran harian (kolom tanggal 1..31)
      const dailyTxs = [];
      let dailyOutSum = 0;
      sheet.dailyColumns.forEach(({ colIdx, day }) => {
        const dQty = parseIndonesianNumber(row[colIdx]);
        if (dQty > 0) {
          const trxDate = formatValidYmd(currentYear, currentMonth, day);
          dailyTxs.push({
            type: 'KELUAR',
            quantity: dQty,
            trx_date: trxDate,
            unit_price: unitPrice,
            notes: `Pengeluaran Harian ${pad2(day)}/${pad2(currentMonth)}/${currentYear} (${sheet.sheetName})`,
          });
          dailyOutSum += dQty;
        }
      });

      // Abaikan baris yang benar-benar tidak punya nama barang dan tidak punya angka transaksi (biasanya baris keterangan kosong)
      if (!rawName && openVal === 0 && inVal === 0 && outSummaryVal === 0 && dailyOutSum === 0) {
        return;
      }

      rawProcessedCount += 1;

      const rawFiscal = String(getCell(row, map.fiscalYear) || '').trim();
      const fiscalYear = detectYearFromText(rawFiscal) || currentYear || defaultFiscalYear;

      const rawBudgetCell = String(getCell(row, map.budgetSource) || '').trim();
      const budgetSource = rawBudgetCell
        ? normalizeBudgetSource(rawBudgetCell, defaultBudgetSource)
        : (sheet.detectedBudget || defaultBudgetSource);

      // Jika di sel Sumber Anggaran tertulis "SALDO AWAL 2025" sedangkan fiscalYear masih default 2026, baca tahun 2025-nya
      const effectiveYear = (!rawFiscal && /saldo awal\s*(202\d)/i.test(rawBudgetCell))
        ? rawBudgetCell.match(/202\d/)[0]
        : fiscalYear;

      const excelBatch = String(getCell(row, map.batchNo) || '').trim();
      const excelEd = parseExcelDate(getCell(row, map.expiryDate));
      const rawCat = String(getCell(row, map.category) || '').trim();
      const category = rawCat || inferCategoryFromItem(rawName, rawSpec);
      const rawNotes = String(getCell(row, map.notes) || '').trim();

      // Kunci pengelompokan: agar data Jan–Okt 2026 untuk barang & anggaran yang sama otomatis terakumulasi dalam 1 kartu stok / batch
      const identityKey = (rawName || rawCode).toLowerCase().replace(/\s+/g, ' ');
      const groupKey = `${identityKey}||${effectiveYear}||${budgetSource}||${excelBatch}`;

      const dateInParsed = parseExcelDate(getCell(row, map.dateIn));
      const inTrxDate = dateInParsed || formatValidYmd(currentYear, currentMonth, 1);

      const dateOutParsed = parseExcelDate(getCell(row, map.dateOut));
      const outTrxDate = dateOutParsed || dateInParsed || lastDayOfMonthYmd(currentYear, currentMonth);

      if (!groupedMap.has(groupKey)) {
        groupedMap.set(groupKey, {
          groupKey,
          name: rawName,
          code: rawCode,
          account_code: rawAccountCode,
          specification: rawSpec,
          category,
          unit_label: rawUnit,
          unit_price: unitPrice,
          fiscal_year: effectiveYear,
          budget_source: budgetSource,
          excel_batch: excelBatch,
          excel_ed: excelEd,
          notes: rawNotes,
          firstPeriodIdx: sheetOrderIdx,
          opening_stock: openVal,
          total_in: 0,
          total_out: 0,
          excel_balance_last: excelBalVal,
          transactions: [],
          sheetsSeen: new Set(),
        });
      }

      const group = groupedMap.get(groupKey);
      group.sheetsSeen.add(sheet.sheetName);
      if (!group.code && rawCode) group.code = rawCode;
      if (!group.account_code && rawAccountCode) group.account_code = rawAccountCode;
      if (!group.specification && rawSpec) group.specification = rawSpec;
      if (unitPrice > 0) group.unit_price = unitPrice;
      if (excelBalVal !== null) group.excel_balance_last = excelBalVal;

      // Untuk file multi-bulan, saldo awal hanya diambil dari periode paling awal (agar Sisa Bulan Lalu Feb..Okt tidak double count)
      if (sheetOrderIdx < group.firstPeriodIdx) {
        group.firstPeriodIdx = sheetOrderIdx;
        group.opening_stock = openVal;
      }

      if (inVal > 0) {
        group.total_in += inVal;
        group.transactions.push({
          type: 'MASUK',
          quantity: inVal,
          trx_date: inTrxDate,
          unit_price: unitPrice || group.unit_price || 0,
          notes: `Penerimaan BMHP (${sheet.sheetName})`,
        });
      }

      if (dailyTxs.length > 0) {
        group.total_out += dailyOutSum;
        group.transactions.push(...dailyTxs);
      } else if (outSummaryVal > 0) {
        group.total_out += outSummaryVal;
        group.transactions.push({
          type: 'KELUAR',
          quantity: outSummaryVal,
          trx_date: outTrxDate,
          unit_price: unitPrice || group.unit_price || 0,
          notes: `Pengeluaran BMHP (${sheet.sheetName})`,
        });
      }
    });
  });

  // Susun hasil final yang siap ditampilkan di tabel preview + di-edit Batch/ED-nya oleh user
  const rows = [];
  let idx = 0;
  groupedMap.forEach((g) => {
    idx += 1;
    const ov = overrides[g.groupKey] || {};
    const finalFiscalYear = ov.fiscal_year ?? g.fiscal_year ?? defaultFiscalYear;
    const finalBudgetSource = ov.budget_source ?? g.budget_source ?? defaultBudgetSource;
    const finalBatchNo = ov.batch_no !== undefined
      ? ov.batch_no
      : (g.excel_batch || `BATCH-${finalFiscalYear}-${String(idx).padStart(2, '0')}`);
    const finalExpiryDate = ov.expiry_date !== undefined ? ov.expiry_date : (g.excel_ed || '');
    const finalCategory = ov.category ?? g.category;

    // Urutkan transaksi secara kronologis (pada tanggal sama: SALDO_AWAL -> MASUK -> KELUAR)
    const typeOrder = { SALDO_AWAL: 0, MASUK: 1, KELUAR: 2 };
    const sortedTxs = [...g.transactions].sort((a, b) => {
      const cmp = a.trx_date.localeCompare(b.trx_date);
      if (cmp !== 0) return cmp;
      return (typeOrder[a.type] ?? 9) - (typeOrder[b.type] ?? 9);
    });

    const netBalance = g.opening_stock + g.total_in - g.total_out;
    const finalStock = Math.max(Math.round(netBalance), 0);

    const errors = [];
    const warnings = [];

    if (!g.name.trim()) {
      errors.push('Nama Barang wajib diisi');
    }
    if (netBalance < 0) {
      warnings.push(`Pengeluaran (${g.total_out}) melebihi Penerimaan+Awal (${g.opening_stock + g.total_in}); stok akhir diset 0`);
    }
    if (!finalExpiryDate) {
      warnings.push('ED belum diisi (opsional / bisa diisi di kolom ED)');
    }
    if (!finalBatchNo.trim()) {
      warnings.push('Batch/Lot kosong (akan digenerate otomatis)');
    }

    const status = errors.length > 0 ? 'error' : warnings.length > 0 ? 'warning' : 'valid';
    const hasMovements = sortedTxs.length > 0;

    rows.push({
      rowNumber: idx,
      groupKey: g.groupKey,
      name: g.name,
      code: g.code,
      account_code: g.account_code,
      specification: g.specification,
      category: finalCategory,
      unit_label: g.unit_label,
      unit_price: g.unit_price,
      fiscal_year: finalFiscalYear,
      budget_source: finalBudgetSource,
      batch_no: finalBatchNo,
      expiry_date: finalExpiryDate || null,
      opening_stock: Math.round(g.opening_stock),
      total_in: Math.round(g.total_in),
      total_out: Math.round(g.total_out),
      calculated_stock: finalStock,
      initial_stock: hasMovements ? Math.round(g.opening_stock) : finalStock,
      has_movements: hasMovements,
      transactions: sortedTxs,
      sheets_list: Array.from(g.sheetsSeen),
      excel_balance_last: g.excel_balance_last,
      notes: g.notes || (hasMovements
        ? `Import Buku Bantu (${Array.from(g.sheetsSeen).join(', ')})`
        : `Saldo Awal Tahun Anggaran ${finalFiscalYear} (${finalBudgetSource})`),
      status,
      errors,
      warnings,
    });
  });

  return { rows, rawProcessedCount };
}
