/* sheets.js의 정의를 미리보기·인쇄용 HTML로 바꾼다. */
(function () {
  'use strict';

  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const LINE = { thin: '1px solid #000', medium: '2px solid #000', double: '4px double #000' };
  // 돋움·바탕체는 굵은 글꼴이 따로 없어 PDF에서 얇게 나온다. 굵은 글씨만 맑은 고딕을 쓴다.
  const colPt = (w) => (w * 7 + 5) * 0.75;

  function text(c) {
    if (c.t != null) return c.t;
    if (typeof c.v !== 'number') return c.v == null ? '' : c.v;
    if (!c.s.nf) return String(c.v);
    const s = Math.abs(c.v).toLocaleString('ko-KR', { maximumFractionDigits: 2 });
    return c.v < 0 ? '(' + s + ')' : s;
  }

  function sheet(g) {
    const COLS = Sheets.COLS;
    const k = g.scale;
    const span = {};
    const hidden = {};
    g.merges.forEach(function (m) {
      const p = m.split(':');
      const c1 = COLS.indexOf(p[0][0]), c2 = COLS.indexOf(p[1][0]), r1 = +p[0].slice(1), r2 = +p[1].slice(1);
      span[p[0]] = { c: c2 - c1 + 1, r: r2 - r1 + 1, end: p[1] };
      for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) if (COLS[c] + r !== p[0]) hidden[COLS[c] + r] = true;
    });
    const cellAt = (ref) => (g.rows[+ref.slice(1)].cells[ref[0]] || { s: {} });

    function tr(r) {
      const row = g.rows[r];
      let h = '<tr style="height:' + (row.h * k).toFixed(2) + 'pt">';
      for (let i = 0; i < g.widths.length; i++) {
        const ref = COLS[i] + r;
        if (hidden[ref]) continue;
        const c = row.cells[COLS[i]] || { s: {} };
        const m = span[ref];
        const e = m ? cellAt(m.end).s : c.s;
        const s = c.s;
        const css = ['font:' + (s.bold ? '700 ' : '') + ((s.size || 10) * k).toFixed(2) + 'pt ' + (s.bold ? "'Malgun Gothic'" : "'" + (s.font || '돋움') + "'") + ",Dotum,'Apple SD Gothic Neo','Noto Sans KR',sans-serif"];
        if (s.l) css.push('border-left:' + LINE[s.l]);
        if (e.r) css.push('border-right:' + LINE[e.r]);
        if (s.t) css.push('border-top:' + LINE[s.t]);
        if (e.b) css.push('border-bottom:' + LINE[e.b]);
        if (s.fill) css.push('background:#' + s.fill);
        if (s.align && s.align !== 'distributed') css.push('text-align:' + s.align);
        if (s.wrap) css.push('white-space:pre-wrap;word-break:keep-all;overflow-wrap:anywhere');
        let t = esc(text(c));
        if (s.align === 'distributed' && t) t = '<span class="dist">' + Array.from(text(c)).map((x) => '<i>' + esc(x) + '</i>').join('') + '</span>';
        h += '<td' + (m ? ' colspan="' + m.c + '" rowspan="' + m.r + '"' : '') + ' style="' + esc(css.join(';')) + '">' + t + '</td>';
      }
      return h + '</tr>';
    }
    const range = (a, b) => { let h = ''; for (let r = a; r <= b; r++) if (g.rows[r]) h += tr(r); return h; };
    const width = g.widths.reduce((a, w) => a + colPt(w), 0) * k;
    const open = '<table style="width:' + width.toFixed(1) + 'pt"><colgroup>' + g.widths.map((w) => '<col style="width:' + (colPt(w) * k).toFixed(2) + 'pt">').join('') + '</colgroup>';
    const last = g.rows.length - 1;
    let body;
    if (g.titleRows) {
      const a = g.titleRows[0], b = g.titleRows[1];
      body = (a > 1 ? open + '<tbody>' + range(1, a - 1) + '</tbody></table>' : '') +
        open + '<thead>' + range(a, b) + '</thead><tbody>' + range(b + 1, last) + '</tbody></table>';
    } else {
      body = open + '<tbody>' + range(1, last) + '</tbody></table>';
    }
    if (g.image) {
      const m = g.image;
      const left = (g.widths.slice(0, m.col).reduce((a, w) => a + colPt(w), 0) + m.colOff / 12700) * k;
      let top = m.rowOff / 12700;
      for (let r = 1; r <= m.row; r++) top += g.rows[r].h;
      body += '<img class="stamp" alt="도장" src="' + esc(m.src) + '" style="left:' + left.toFixed(1) + 'pt;top:' + (top * k).toFixed(1) + 'pt;width:' + (m.cx / 12700 * k).toFixed(1) + 'pt">';
    }
    return '<section class="sheet ' + (g.titleRows ? 'sheet-detail' : 'sheet-cover') + '"><div class="sheet-in" style="width:' + width.toFixed(1) + 'pt">' + body + '</div></section>';
  }

  window.Print = { html: (sheets) => sheets.map(sheet).join(''), esc };
})();
