/* sheets.js의 정의로 엑셀 파일(.xlsx)을 만든다. 외부 라이브러리를 쓰지 않는다. */
(function () {
  'use strict';

  const enc = new TextEncoder();
  // 엑셀이 허용하지 않는 제어 문자는 뺀다.
  const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';

  /* ---- zip (압축 없이 묶기) ---- */
  const crcTable = Array.from({ length: 256 }, function (_, n) {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  function crc32(data) {
    let c = 0xffffffff;
    for (let i = 0; i < data.length; i++) c = crcTable[(c ^ data[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function zip(files) {
    const parts = [];
    const central = [];
    let offset = 0;
    files.forEach(function (f) {
      const name = enc.encode(f.name);
      const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const head = new DataView(new ArrayBuffer(30));
      const dir = new DataView(new ArrayBuffer(46));
      const common = function (v, at) {
        v.setUint16(at, 20, true); v.setUint16(at + 2, 0x0800, true); v.setUint16(at + 4, 0, true);
        v.setUint16(at + 6, 0, true); v.setUint16(at + 8, 0x21, true);
        v.setUint32(at + 10, crc32(data), true); v.setUint32(at + 14, data.length, true); v.setUint32(at + 18, data.length, true);
        v.setUint16(at + 22, name.length, true);
      };
      head.setUint32(0, 0x04034b50, true); common(head, 4);
      dir.setUint32(0, 0x02014b50, true); dir.setUint16(4, 20, true); common(dir, 6);
      dir.setUint32(42, offset, true);
      parts.push(new Uint8Array(head.buffer), name, data);
      central.push(new Uint8Array(dir.buffer), name);
      offset += 30 + name.length + data.length;
    });
    const size = central.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, size, true); end.setUint32(16, offset, true);
    return new Blob(parts.concat(central, new Uint8Array(end.buffer)),
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  /* ---- 서식 모음 ---- */
  function styleBook() {
    const list = (first) => { const a = first.slice(); return { a, id(x) { let i = a.indexOf(x); if (i < 0) i = a.push(x) - 1; return i; } }; };
    const font = (n, s, b) => '<font>' + (b ? '<b/>' : '') + '<sz val="' + s + '"/><color rgb="FF000000"/><name val="' + n + '"/><family val="3"/><charset val="129"/></font>';
    const fonts = list([font('돋움', 10, false)]);
    const fills = list(['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']);
    const borders = list(['<border><left/><right/><top/><bottom/><diagonal/></border>']);
    const fmts = list([]);
    const xfs = list(['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']);
    const side = (n, v) => v ? '<' + n + ' style="' + v + '"><color rgb="FF000000"/></' + n + '>' : '<' + n + '/>';
    return {
      id(s) {
        const fo = fonts.id(font(s.font || '돋움', s.size || 10, s.bold));
        const fi = s.fill ? fills.id('<fill><patternFill patternType="solid"><fgColor rgb="FF' + s.fill + '"/><bgColor indexed="64"/></patternFill></fill>') : 0;
        const bo = borders.id('<border>' + side('left', s.l) + side('right', s.r) + side('top', s.t) + side('bottom', s.b) + '<diagonal/></border>');
        const nf = s.nf ? 164 + fmts.id(s.nf) : 0;
        return xfs.id('<xf numFmtId="' + nf + '" fontId="' + fo + '" fillId="' + fi + '" borderId="' + bo + '" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">' +
          '<alignment' + (s.align ? ' horizontal="' + s.align + '"' : '') + ' vertical="center"' + (s.wrap ? ' wrapText="1"' : '') + '/></xf>');
      },
      xml() {
        const wrap = (tag, a) => '<' + tag + ' count="' + a.length + '">' + a.join('') + '</' + tag + '>';
        return XML + '<styleSheet xmlns="' + NS + '">' +
          (fmts.a.length ? wrap('numFmts', fmts.a.map((f, i) => '<numFmt numFmtId="' + (164 + i) + '" formatCode="' + esc(f) + '"/>')) : '') +
          wrap('fonts', fonts.a) + wrap('fills', fills.a) + wrap('borders', borders.a) +
          '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' + wrap('cellXfs', xfs.a) +
          '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
      },
    };
  }

  function sheetXml(g, styles, first) {
    const rows = [];
    g.rows.forEach(function (row, r) {
      const cells = Object.keys(row.cells).sort().map(function (col) {
        const c = row.cells[col];
        const at = '<c r="' + col + r + '" s="' + styles.id(c.s) + '"';
        const f = c.f ? '<f>' + esc(c.f) + '</f>' : '';
        if (c.v === undefined || c.v === null || (c.v === '' && !f)) return at + '/>';
        if (typeof c.v === 'number') return at + '>' + f + '<v>' + c.v + '</v></c>';
        if (f) return at + ' t="str">' + f + '<v>' + esc(c.v) + '</v></c>';
        return at + ' t="inlineStr"><is><t xml:space="preserve">' + esc(c.v) + '</t></is></c>';
      });
      rows.push('<row r="' + r + '" ht="' + row.h + '" customHeight="1">' + cells.join('') + '</row>');
    });
    return XML + '<worksheet xmlns="' + NS + '" xmlns:r="' + REL + '"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
      '<sheetViews><sheetView showGridLines="0"' + (first ? ' tabSelected="1"' : '') + ' workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="16.5"/>' +
      '<cols>' + g.widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols>' +
      '<sheetData>' + rows.join('') + '</sheetData>' +
      '<mergeCells count="' + g.merges.length + '">' + g.merges.map((m) => '<mergeCell ref="' + m + '"/>').join('') + '</mergeCells>' +
      '<printOptions horizontalCentered="1"/>' +
      '<pageMargins left="' + g.margin.x + '" right="' + g.margin.x + '" top="' + g.margin.y + '" bottom="' + g.margin.y + '" header="0.3" footer="0.3"/>' +
      '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="' + (g.titleRows ? 0 : 1) + '"/>' +
      (g.image ? '<drawing r:id="rId1"/>' : '') + '</worksheet>';
  }

  function dataUrlBytes(url) {
    const bin = atob(url.split(',')[1]);
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  }

  function make(sheets) {
    const styles = styleBook();
    const files = [];
    const add = (name, data) => files.push({ name, data });
    const types = ['<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
      '<Default Extension="xml" ContentType="application/xml"/>', '<Default Extension="png" ContentType="image/png"/>',
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'];
    const rel = (id, type, target) => '<Relationship Id="' + id + '" Type="' + REL + '/' + type + '" Target="' + target + '"/>';
    const rels = (a) => XML + '<Relationships xmlns="' + PKG + '">' + a.join('') + '</Relationships>';
    const names = [];
    const wbRels = [];

    sheets.forEach(function (g, i) {
      const n = i + 1;
      add('xl/worksheets/sheet' + n + '.xml', sheetXml(g, styles, i === 0));
      types.push('<Override PartName="/xl/worksheets/sheet' + n + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>');
      wbRels.push(rel('rId' + n, 'worksheet', 'worksheets/sheet' + n + '.xml'));
      const q = "'" + g.name + "'!";
      names.push('<definedName name="_xlnm.Print_Area" localSheetId="' + i + '">' + q + '$A$1:$' + Sheets.COLS[g.widths.length - 1] + '$' + (g.rows.length - 1) + '</definedName>');
      if (g.titleRows) names.push('<definedName name="_xlnm.Print_Titles" localSheetId="' + i + '">' + q + '$' + g.titleRows[0] + ':$' + g.titleRows[1] + '</definedName>');
      if (g.image) {
        const m = g.image;
        const X = 'http://schemas.openxmlformats.org/drawingml/2006/';
        add('xl/worksheets/_rels/sheet' + n + '.xml.rels', rels([rel('rId1', 'drawing', '../drawings/drawing1.xml')]));
        add('xl/drawings/_rels/drawing1.xml.rels', rels([rel('rId1', 'image', '../media/stamp.png')]));
        add('xl/drawings/drawing1.xml', XML + '<xdr:wsDr xmlns:xdr="' + X + 'spreadsheetDrawing" xmlns:a="' + X + 'main"><xdr:oneCellAnchor>' +
          '<xdr:from><xdr:col>' + m.col + '</xdr:col><xdr:colOff>' + m.colOff + '</xdr:colOff><xdr:row>' + m.row + '</xdr:row><xdr:rowOff>' + m.rowOff + '</xdr:rowOff></xdr:from>' +
          '<xdr:ext cx="' + m.cx + '" cy="' + m.cy + '"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="stamp"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>' +
          '<xdr:blipFill><a:blip xmlns:r="' + REL + '" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>' +
          '<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + m.cx + '" cy="' + m.cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>');
        add('xl/media/stamp.png', dataUrlBytes(m.src));
        types.push('<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>');
      }
    });
    wbRels.push(rel('rId' + (sheets.length + 1), 'styles', 'styles.xml'));
    add('xl/styles.xml', styles.xml());
    add('xl/workbook.xml', XML + '<workbook xmlns="' + NS + '" xmlns:r="' + REL + '"><bookViews><workbookView/></bookViews><sheets>' +
      sheets.map((g, i) => '<sheet name="' + esc(g.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') +
      '</sheets><definedNames>' + names.join('') + '</definedNames></workbook>');
    add('xl/_rels/workbook.xml.rels', rels(wbRels));
    add('_rels/.rels', rels([rel('rId1', 'officeDocument', 'xl/workbook.xml')]));
    files.unshift({ name: '[Content_Types].xml', data: XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' + types.join('') + '</Types>' });
    return zip(files);
  }

  window.Xlsx = { make };
})();
