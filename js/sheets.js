/* 갑지와 집계의 모양을 한 번만 정의한다. 엑셀 파일과 PDF(인쇄 화면)가 모두 이 정의를 쓴다. */
(function () {
  'use strict';

  const COLS = 'ABCDEFGHIJKLM';
  const NUM = '#,##0_);[Red]\\(#,##0\\)';
  const UNIT_NOTE = { 1000: '백원 단위 이하 절사', 10000: '천원 단위 이하 절사', 100000: '만원 단위 이하 절사' };
  const UNIT_NAME = { 1000: '천원', 10000: '만원', 100000: '십만원' };

  function grid(name, widths) {
    const rows = [];
    return {
      name, widths, rows, merges: [],
      row(r, h) { rows[r] = rows[r] || { h: h, cells: {} }; if (h) rows[r].h = h; return rows[r]; },
      // cell: {v 값, f 수식, t 화면 표시용 글자}
      set(ref, cell, style) {
        const r = +ref.slice(1);
        const cells = this.row(r).cells;
        const old = cells[ref[0]] || { s: {} };
        cells[ref[0]] = Object.assign({}, old, cell, { s: Object.assign({}, old.s, style) });
      },
      merge(range) { this.merges.push(range); },
    };
  }

  function dateSerial(iso) {
    const p = iso.split('-').map(Number);
    return Math.round(Date.UTC(p[0], p[1] - 1, p[2]) / 86400000) + 25569;
  }
  function dateText(iso) {
    const p = iso.split('-').map(Number);
    return p[0] + '년 ' + p[1] + '월 ' + p[2] + '일';
  }

  function cover(doc, company, stamp, c, totalRef) {
    const g = grid('갑지', [12.5, 6.75, 20.25, 13.5, 9, 9, 14, 9, 9, 21.375]);
    g.scale = 0.95;
    g.margin = { x: 0.7, y: 0.75 };
    for (let r = 1; r <= 29; r++) {
      g.row(r, 16.5);
      for (let i = 0; i < 10; i++) {
        g.set(COLS[i] + r, {}, {
          font: '돋움', size: 10,
          l: i === 0 ? 'double' : '', r: i === 9 ? 'double' : '',
          t: r === 1 ? 'double' : '', b: r === 29 ? 'double' : (r === 4 ? 'medium' : ''),
        });
      }
    }
    g.merge('A1:J2');
    for (const i of COLS.slice(0, 10)) for (const r of [1, 2]) g.set(i + r, {}, { size: 22, bold: true, align: 'center' });
    g.set('A1', { v: '견 적 서 / ESTIMATE' });

    g.merge('H3:J3');
    if (doc.date) g.set('H3', { v: dateSerial(doc.date), t: dateText(doc.date) }, { align: 'right', nf: 'yyyy"년"\\ m"월"\\ d"일"' });

    const left = [['▣ 상 호 명 : ', doc.customer], ['▣ 공 사 명 : ', doc.project], ['▣ 금 액 : ', null],
      ['▣ 납 품 일 : ', doc.delivery], ['▣ 납 품 장 소 : ', doc.place]];
    left.forEach(function (p, i) {
      const r = 5 + i;
      g.merge('A' + r + ':B' + r);
      g.set('A' + r, { v: p[0] }, { bold: true, align: 'center' });
      if (p[1]) g.set('C' + r, { v: p[1] });
    });
    g.set('C7', { v: '금 ' + Calc.koreanNumber(c.total) + '원정', f: '"금 "&NUMBERSTRING(H25,1)&"원정"' });

    const right = [['상호:', company.name], ['사업자번호:', company.bizNo], ['대표:', company.ceo ? company.ceo + '   인' : ''],
      ['주소:', company.address], ['사업종목:', company.bizType], ['전화:', company.tel], ['팩스:', company.fax]];
    right.forEach(function (p, i) {
      const r = 5 + i;
      g.set('G' + r, { v: p[0] }, { bold: true, align: 'distributed' });
      if (p[1]) g.set('H' + r, { v: p[1] }, { bold: true });
    });
    for (const i of 'ABCDE') g.set(i + 11, {}, { b: 'thin' });
    if (stamp) g.image = { src: stamp, col: 8, colOff: 342899, row: 4, rowOff: 152400, cx: 542925, cy: 533400 };

    g.set('A12', { v: '* 상기와 같이 견적합니다.' });
    g.set('A13', { v: '내 역 서' });

    for (let r = 14; r <= 25; r++) {
      const head = r === 14;
      const last = r === 25;
      for (let i = 0; i < 10; i++) {
        g.set(COLS[i] + r, {}, {
          l: i === 0 ? 'double' : 'thin', r: i === 9 ? 'double' : 'thin',
          t: head || last ? 'double' : 'thin', b: last ? 'double' : 'thin',
          align: head ? 'distributed' : 'center', bold: head || (last && i === 0), fill: head ? 'C0C0C0' : '',
        });
      }
      g.merge('B' + r + ':C' + r);
      g.merge('H' + r + ':I' + r);
    }
    [['A', '구분'], ['B', '내역'], ['D', '규격'], ['E', '단위'], ['F', '수량'], ['G', '단가'], ['H', '금액'], ['J', '비고']]
      .forEach((p) => g.set(p[0] + 14, { v: p[1] }));
    const money = { nf: NUM, align: 'right' };
    for (let r = 15; r <= 24; r++) g.set('A' + r, { v: r - 14 });
    g.row(15).h = Math.max(16.5, lines(doc.project, 27) * 13 + 4);
    g.set('B15', { v: doc.project || '', f: doc.project ? 'C6' : undefined }, { wrap: true });
    g.set('E15', { v: '식' });
    g.set('F15', { v: 1 });
    g.set('H15', { v: c.sheetTotal, f: "'집계'!" + totalRef }, money);
    g.set('A25', { v: '총 계' });
    const after = doc.order !== 'before';
    const sum = 'SUM(H15:I24)';
    g.set('H25', { v: c.total, f: after && doc.unit > 1 ? 'FLOOR(' + sum + ',' + doc.unit + ')' : sum }, money);

    g.set('A26', { v: '▣ 비고' });
    g.set('A27', { v: ' ' + (doc.footer || '') });
    if (UNIT_NOTE[doc.unit]) g.set('G27', { v: '*' + (after ? '' : '공급가액 ') + UNIT_NOTE[doc.unit] });
    g.set('A28', { v: ' *상기 견적은 부가세 포함입니다.' });
    if (doc.validDays) g.set('A29', { v: ' *상기 견적의 유효기간은 ' + doc.validDays + '일 입니다.' });
    return g;
  }

  // 한글은 2칸, 영문·숫자는 1칸으로 보고 줄 수를 어림한다.
  function lines(text, width) {
    return String(text || '').split('\n').reduce(function (n, s) {
      let w = 0;
      for (const ch of s) w += ch.charCodeAt(0) > 255 ? 2 : 1;
      return n + Math.max(1, Math.ceil(w / (width - 1.5)));
    }, 0);
  }

  function detail(doc, c) {
    const W = [3.5, 3.5, 32.625, 38.5, 7, 6, 11, 13, 11, 13, 13, 4.5, 4.5];
    const g = grid('집계', W);
    g.scale = 0.75;
    g.margin = { x: 0.787, y: 0.787 };
    g.titleRows = [2, 6];
    const base = { font: '바탕체', size: 10 };
    const all = COLS.split('');

    g.row(1, 20.1); g.set('A1', { v: '< 표 : 1 > ' }, base);
    g.row(2, 39.95); g.set('A2', { v: '내역집계표' }, { font: '바탕체', size: 20, align: 'center' }); g.merge('A2:M2');
    g.row(3, 20.1); g.row(4, 20.1);
    for (const r of [5, 6]) {
      g.row(r, 24.95);
      all.forEach((x) => g.set(x + r, {}, Object.assign({ l: 'thin', r: 'thin', t: 'thin', b: 'thin', fill: 'DCE6F2', align: 'center' }, base)));
    }
    ['A5:B6', 'C5:C6', 'D5:D6', 'E5:E6', 'F5:F6', 'G5:H5', 'I5:J5', 'K5:K6', 'L5:M6'].forEach((m) => g.merge(m));
    Object.entries({ A5: '구분', C5: '품 명', D5: '재질 및 규격', E5: '수량', F5: '단위', G5: '직접재료비', I5: '직접노무비',
      K5: '합 계', L5: '비 고', G6: '단가', H6: '금액', I6: '단가', J6: '금액' }).forEach((p) => g.set(p[0], { v: p[1] }));

    let r = 7;
    function line(values, opt) {
      opt = opt || {};
      const h = Math.max(opt.h || 22.5, lines(values.C && values.C.v, W[2]) * 13 + 8, lines(values.D && values.D.v, W[3]) * 13 + 8,
        lines(values.L && values.L.v, 9) * 13 + 8);
      g.row(r, h);
      all.forEach(function (x) {
        g.set(x + r, values[x] || {}, Object.assign({ l: 'thin', r: 'thin', t: 'thin', b: 'thin', fill: opt.fill || '', bold: !!opt.bold,
          align: 'GHIJK'.includes(x) ? 'right' : (x === 'C' || x === 'D' ? 'left' : 'center'),
          nf: 'GHIJK'.includes(x) ? NUM : '', wrap: 'CDL'.includes(x) }, base));
      });
      g.merge('L' + r + ':M' + r);
      return r++;
    }

    const subtotalRefs = [];
    doc.groups.forEach(function (grp, gi) {
      const cg = c.groups[gi];
      const head = line({ A: { v: gi + 1 }, C: { v: grp.name }, D: { v: grp.spec } });
      g.set('C' + head, {}, { bold: true });
      const first = r;
      grp.items.forEach(function (it, ii) {
        const a = cg.items[ii];
        const n = r;
        line({
          B: { v: ii + 1 }, C: { v: it.name }, D: { v: it.spec }, E: { v: it.qty }, F: { v: it.unit },
          G: { v: it.mat }, H: { v: a.mat, f: 'INT(ROUND(G' + n + '*E' + n + ',2))' },
          I: { v: it.lab }, J: { v: a.lab, f: 'INT(ROUND(I' + n + '*E' + n + ',2))' },
          K: { v: a.sum, f: 'H' + n + '+J' + n }, L: { v: it.note },
        });
        g.set('E' + n, {}, { nf: Number.isInteger(it.qty) ? '#,##0' : '#,##0.0#' });
      });
      const blank = line({});
      subtotalRefs.push('K' + line({ C: { v: '소계' }, K: { v: cg.sum, f: 'SUM(K' + first + ':K' + blank + ')' } }, { fill: 'F2F2F2' }));
      line({});
    });

    const K = {};
    K.direct = 'K' + line({ C: { v: '직접생산비 소계' }, K: { v: c.direct, f: subtotalRefs.join('+') || undefined } }, { fill: 'D9D9D9' });
    line({});
    const fees = [['safety', '산업안전관리비'], ['mgmt', '일반관리비'], ['profit', '기업이윤']].filter((p) => doc.rates[p[0]].on);
    fees.forEach(function (p) {
      const rate = doc.rates[p[0]].rate;
      K[p[0]] = 'K' + line({ C: { v: p[1] }, D: { v: '직접생산비의 ' + rate + '%' }, K: { v: c[p[0]], f: 'INT(ROUND(' + K.direct + '*' + rate + '%,5))' } });
    });
    const feeRefs = [K.direct].concat(fees.map((p) => K[p[0]]));
    const discountLine = function () {
      if (c.discount) K.discount = 'K' + line({ C: { v: '할인' }, K: { v: -c.discount } });
    };
    let totalF;
    if (doc.order === 'before') {
      discountLine();
      const sum = feeRefs.concat(K.discount || []).join('+');
      K.supply = 'K' + line({ C: { v: '공급가액' }, D: { v: UNIT_NAME[doc.unit] ? UNIT_NAME[doc.unit] + ' 미만 절사' : '' },
        K: { v: c.supply, f: doc.unit > 1 ? 'FLOOR(' + sum + ',' + doc.unit + ')' : sum } });
      K.vat = 'K' + line({ C: { v: 'VAT' }, D: { v: K.safety ? '(공급가액 - 산업안전관리비)의 10%' : '공급가액의 10%' },
        K: { v: c.vatShown, f: 'INT((' + K.supply + (K.safety ? '-' + K.safety : '') + ')/10)' } });
      totalF = K.supply + '+' + K.vat;
    } else {
      const base10 = [K.direct, K.mgmt, K.profit].filter(Boolean);
      const label = ['직접생산비', K.mgmt && '일반관리비', K.profit && '기업이윤'].filter(Boolean).join(' + ');
      K.vat = 'K' + line({ C: { v: 'VAT' }, D: { v: base10.length > 1 ? '(' + label + ')의 10%' : label + '의 10%' },
        K: { v: c.vatShown, f: 'INT((' + base10.join('+') + ')/10)' } });
      discountLine();
      totalF = feeRefs.concat(K.vat, K.discount || []).join('+');
    }
    line({}); line({});
    const tr = line({ C: { v: '합 계' }, K: { v: c.sheetTotal, f: totalF } }, { fill: 'D9D9D9', bold: true, h: 36 });
    g.set('C' + tr, {}, { align: 'center' });
    g.totalRef = 'K' + tr;
    return g;
  }

  // 빈 품목과 빈 묶음은 문서에 넣지 않는다.
  function cleaned(doc) {
    const groups = doc.groups
      .map((g) => Object.assign({}, g, { items: g.items.filter((it) => !Calc.isBlankItem(it)) }))
      .filter((g) => g.items.length);
    return Object.assign({}, doc, { groups });
  }

  function build(doc, company, stamp) {
    const d = cleaned(doc);
    const c = Calc.calc(d);
    const det = detail(d, c);
    return [cover(d, company, stamp, c, det.totalRef), det];
  }

  window.Sheets = { build, COLS };
})();
