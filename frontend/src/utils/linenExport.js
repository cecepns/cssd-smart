import * as XLSX from 'xlsx';

export const LINEN_COLUMNS = [
  { key: 'duk_besar', title: 'DUK BESAR' },
  { key: 'duk_kecil', title: 'DUK KECIL' },
  { key: 'duk_bolong', title: 'DUK BOLONG' },
  { key: 'duk_sedang', title: 'DUK SEDANG' },
  { key: 'jas_overlapping', title: 'JAS OVERLAPPING' },
  { key: 'atasan_ok', title: 'ATASAN PETUGAS OK' },
  { key: 'handuk_kecil', title: 'HANDUK TANGAN KECIL' },
];

const MONTH_NAMES = [
  'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
  'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER',
];

export function getMonthLabel(month) {
  return MONTH_NAMES[(Number(month) || 1) - 1] || '';
}

function formatDateId(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr).slice(0, 10);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function buildStockCardHtml(rows, month, year) {
  const monthLabel = getMonthLabel(month);
  const minRows = Math.max(rows.length, 15);

  const groupHeaders = LINEN_COLUMNS.map(
    (col) => `<th colspan="3">${col.title}</th>`
  ).join('');

  const subHeaders = LINEN_COLUMNS.map(
    () => `<th>MASUK</th><th>KELUAR</th><th>SISA</th>`
  ).join('');

  const bodyRows = Array.from({ length: minRows }).map((_, idx) => {
    const r = rows[idx];
    if (!r) {
      const emptyCells = LINEN_COLUMNS.map(() => '<td>&nbsp;</td><td></td><td></td>').join('');
      return `<tr><td>&nbsp;</td>${emptyCells}<td></td></tr>`;
    }
    const cells = LINEN_COLUMNS.map((col) => {
      const m = r[`${col.key}_in`] || 0;
      const k = r[`${col.key}_out`] || 0;
      const s = r[`${col.key}_sisa`] ?? 0;
      return `<td>${m || ''}</td><td>${k || ''}</td><td>${s}</td>`;
    }).join('');
    const parafHtml = r.signature_data
      ? `<img src="${r.signature_data}" alt="Paraf" style="height:24px;max-width:60px;object-fit:contain;" />`
      : (r.officer_name || '');
    return `<tr>
      <td>${formatDateId(r.receipt_date)}</td>
      ${cells}
      <td style="text-align:center;">${parafHtml}</td>
    </tr>`;
  }).join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Kartu Stock Linen Unit - ${monthLabel} ${year}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #000; margin: 0; padding: 12px; }
    .header-title { text-align: center; font-weight: bold; font-size: 14px; line-height: 1.35; margin-bottom: 10px; }
    .meta-row { display: flex; justify-content: space-between; font-weight: bold; font-size: 11px; margin-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; font-size: 9px; }
    th, td { border: 1px solid #000; padding: 3px 4px; text-align: center; vertical-align: middle; }
    th { font-weight: bold; background: #f8fafc; }
    .footer-sign { margin-top: 24px; display: flex; justify-content: flex-end; padding-right: 40px; }
    .sign-box { text-align: center; font-size: 11px; font-weight: bold; width: 180px; }
    .sign-line { margin-top: 48px; border-top: 1px solid #000; }
  </style>
</head>
<body>
  <div class="header-title">
    KARTU STOCK LINEN UNIT<br/>
    RSUD SERPONG UTARA<br/>
    TAHUN ${year}
  </div>
  <div class="meta-row">
    <span>RUANGAN: INSTALASI CSSD</span>
    <span>BULAN : ${monthLabel}</span>
  </div>
  <table>
    <thead>
      <tr>
        <th rowspan="2" style="width:68px;">TANGGAL</th>
        ${groupHeaders}
        <th rowspan="2" style="width:72px;">PARAF</th>
      </tr>
      <tr>
        ${subHeaders}
      </tr>
    </thead>
    <tbody>
      ${bodyRows}
    </tbody>
  </table>
  <div class="footer-sign">
    <div class="sign-box">
      Kepala Ruangan
      <div class="sign-line"></div>
    </div>
  </div>
</body>
</html>`;
}

export function printLinenStockCard(rows, month, year) {
  const html = buildStockCardHtml(rows, month, year);
  const win = window.open('', '_blank', 'width=1100,height=750');
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
  }, 400);
  return true;
}

export function exportLinenStockCardWord(rows, month, year) {
  const html = buildStockCardHtml(rows, month, year);
  const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Kartu_Stok_Linen_CSSD_${getMonthLabel(month)}_${year}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportLinenStockCardExcel(rows, month, year) {
  const monthLabel = getMonthLabel(month);
  const aoa = [
    ['KARTU STOCK LINEN UNIT'],
    ['RSUD SERPONG UTARA'],
    [`TAHUN ${year}`],
    ['RUANGAN: INSTALASI CSSD', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', `BULAN : ${monthLabel}`],
  ];

  const header1 = ['TANGGAL'];
  const header2 = [''];
  const merges = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 22 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 22 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 22 } },
    { s: { r: 4, c: 0 }, e: { r: 5, c: 0 } },
    { s: { r: 4, c: 22 }, e: { r: 5, c: 22 } },
  ];

  LINEN_COLUMNS.forEach((col, i) => {
    const startCol = 1 + i * 3;
    header1.push(col.title, '', '');
    header2.push('MASUK', 'KELUAR', 'SISA');
    merges.push({ s: { r: 4, c: startCol }, e: { r: 4, c: startCol + 2 } });
  });
  header1.push('PARAF');
  header2.push('');

  aoa.push(header1, header2);

  rows.forEach((r) => {
    const rowArr = [formatDateId(r.receipt_date)];
    LINEN_COLUMNS.forEach((col) => {
      rowArr.push(
        r[`${col.key}_in`] || 0,
        r[`${col.key}_out`] || 0,
        r[`${col.key}_sisa`] ?? 0
      );
    });
    rowArr.push(r.officer_name || 'Terparaf');
    aoa.push(rowArr);
  });

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = merges;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `Kartu Stok ${monthLabel}`);
  XLSX.writeFile(wb, `Kartu_Stok_Linen_CSSD_${monthLabel}_${year}.xlsx`);
}
