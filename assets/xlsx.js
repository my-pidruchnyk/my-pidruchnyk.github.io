/* 📊 Маленький генератор справжніх файлів Excel (.xlsx) — без бібліотек, лише для кабінету вчителя (classroom.js).
   Xlsx.blob(sheets) → Blob. Аркуш: { name, rows, cols (ширини), merges ['A1:D1'], freeze {row, col}, filter 'A3:H20' }.
   Клітинка: число / рядок / null або { v, s } — s = назва стилю з ST нижче (кольори, рамки, формат відсотків і дат).
   Рядки пишемо як inline-рядки — Excel ніколи не виконає їх як формулу (ім'я учня «=…» лишається текстом).
   Архів .xlsx — звичайний ZIP без стиснення (STORE) з контрольною сумою CRC-32. */
(() => {
  'use strict';
  // ---------------------------------------------------------------- стилі (порядок = номер стилю в styles.xml)
  const FONTS = [
    '<font><sz val="11"/><name val="Calibri"/></font>',
    '<font><b/><sz val="11"/><name val="Calibri"/></font>',
    '<font><b/><sz val="16"/><color rgb="FF1F4E5A"/><name val="Calibri"/></font>',
    '<font><i/><sz val="10"/><color rgb="FF6B7280"/><name val="Calibri"/></font>',
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>',
    '<font><sz val="11"/><color rgb="FFC0392B"/><name val="Calibri"/></font>',
    '<font><b/><sz val="12"/><color rgb="FF1F4E5A"/><name val="Calibri"/></font>',
  ];
  const fill = rgb => `<fill><patternFill patternType="solid"><fgColor rgb="${rgb}"/><bgColor indexed="64"/></patternFill></fill>`;
  const FILLS = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>',
    fill('FF1F6F78'), fill('FFDDF0F1'), fill('FFC6EFCE'), fill('FFFFEB9C'), fill('FFFFC7CE'), fill('FFF1F5F9'), fill('FFF8FAFB')];
  const BORDERS = ['<border><left/><right/><top/><bottom/><diagonal/></border>',
    '<border><left style="thin"><color rgb="FFCBD5DB"/></left><right style="thin"><color rgb="FFCBD5DB"/></right><top style="thin"><color rgb="FFCBD5DB"/></top><bottom style="thin"><color rgb="FFCBD5DB"/></bottom><diagonal/></border>',
    '<border><left style="thin"><color rgb="FFCBD5DB"/></left><right style="thin"><color rgb="FFCBD5DB"/></right><top style="medium"><color rgb="FF1F6F78"/></top><bottom style="thin"><color rgb="FFCBD5DB"/></bottom><diagonal/></border>'];
  // назва → [шрифт, заливка, рамка, формат числа, вирівнювання]; формати: 1 «0», 9 «0%», 14 дата
  const C = '<alignment horizontal="center" vertical="center"/>', CW = '<alignment horizontal="center" vertical="center" wrapText="1"/>',
    L = '<alignment vertical="center"/>', LW = '<alignment vertical="top" wrapText="1"/>';
  const ST = {
    def: [0, 0, 0, 0, ''], title: [2, 0, 0, 0, L], sub: [3, 0, 0, 0, L], h2: [6, 0, 0, 0, L],
    head: [4, 2, 1, 0, CW], head2: [1, 3, 1, 0, CW],
    name: [1, 0, 1, 0, L], text: [0, 0, 1, 0, L], num: [0, 0, 1, 1, C], zebra: [0, 8, 1, 1, C], nameZ: [1, 8, 1, 0, L],
    pct: [0, 0, 1, 9, C], good: [0, 4, 1, 9, C], mid: [0, 5, 1, 9, C], low: [0, 6, 1, 9, C],
    date: [0, 0, 1, 14, C], dateOld: [5, 0, 1, 14, C], never: [5, 0, 1, 0, C],
    tot: [1, 7, 2, 0, L], totNum: [1, 7, 2, 1, C], totPct: [1, 7, 2, 9, C],
    note: [0, 0, 0, 0, LW], plain: [0, 0, 0, 0, L],
  };
  const NAMES = Object.keys(ST);
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="${FONTS.length}">${FONTS.join('')}</fonts><fills count="${FILLS.length}">${FILLS.join('')}</fills>
<borders count="${BORDERS.length}">${BORDERS.join('')}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${NAMES.length}">${NAMES.map(n => { const [f, fl, b, nf, al] = ST[n];
    return `<xf numFmtId="${nf}" fontId="${f}" fillId="${fl}" borderId="${b}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1">${al}</xf>`; }).join('')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  // ---------------------------------------------------------------- аркуш
  const xml = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const col = i => { let s = ''; for (i++; i; i = (i - 1) / 26 | 0) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  function sheetXml(sh) {
    const fr = sh.freeze;
    const pane = fr ? `<sheetViews><sheetView workbookViewId="0"><pane xSplit="${fr.col}" ySplit="${fr.row}" topLeftCell="${col(fr.col)}${fr.row + 1}" activePane="bottomRight" state="frozen"/><selection pane="bottomRight"/></sheetView></sheetViews>`
      : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
    const cols = sh.cols?.length ? `<cols>${sh.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
    const rows = sh.rows.map((r, ri) => {
      const ht = sh.heights?.[ri] ? ` ht="${sh.heights[ri]}" customHeight="1"` : '';
      return `<row r="${ri + 1}"${ht}>${r.map((c, ci) => {
        if (c == null) return '';
        const o = typeof c === 'object' ? c : { v: c };
        const s = o.s ? ` s="${Math.max(NAMES.indexOf(o.s), 0)}"` : '';
        const ref = col(ci) + (ri + 1);
        if (o.v == null || o.v === '') return s ? `<c r="${ref}"${s}/>` : '';
        if (typeof o.v === 'number' && Number.isFinite(o.v)) return `<c r="${ref}"${s}><v>${o.v}</v></c>`;
        return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xml(o.v)}</t></is></c>`;
      }).join('')}</row>`;
    }).join('');
    const merges = sh.merges?.length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
${pane}<sheetFormatPr defaultRowHeight="18"/>${cols}<sheetData>${rows}</sheetData>${sh.filter ? `<autoFilter ref="${sh.filter}"/>` : ''}${merges}
<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  }

  // ---------------------------------------------------------------- ZIP (STORE) + CRC-32
  const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], central = [];
    let off = 0;
    const le = (n, len) => { const a = new Uint8Array(len); for (let i = 0; i < len; i++) a[i] = (n >>> (8 * i)) & 255; return a; };
    for (const [name, text] of files) {
      const nb = enc.encode(name), data = enc.encode(text), crc = crc32(data);
      const common = [le(20, 2), le(0x0800, 2), le(0, 2), le(0, 2), le(0x21, 2), le(crc, 4), le(data.length, 4), le(data.length, 4), le(nb.length, 2), le(0, 2)];
      const local = [le(0x04034b50, 4), ...common, nb, data];
      central.push([le(0x02014b50, 4), le(20, 2), ...common, le(0, 2), le(0, 2), le(0, 2), le(0, 4), le(off, 4), nb]);
      for (const p of local) { parts.push(p); off += p.length; }
    }
    let size = 0;
    for (const c of central) for (const p of c) { parts.push(p); size += p.length; }
    parts.push(le(0x06054b50, 4), le(0, 2), le(0, 2), le(files.length, 2), le(files.length, 2), le(size, 4), le(off, 4), le(0, 2));
    return new Blob(parts, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  function blob(sheets) {
    const safe = n => xml(String(n).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
    const files = [
      ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>
${sheets.map((s, i) => `<sheet name="${safe(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>
${sheets.some(s => s.filter) ? `<definedNames>${sheets.map((s, i) => s.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${safe(s.name)}'!${s.filter.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>` : '').join('')}</definedNames>` : ''}</workbook>`],
      ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}
<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', styles],
      ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]),
    ];
    return zip(files);
  }
  // дата → число днів Excel (місцева дата, без годин)
  const day = t => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5 + 25569; };
  window.Xlsx = { blob, col, day };
})();
