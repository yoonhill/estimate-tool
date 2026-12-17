/* 금액 계산 (SPEC.md 5장). 화면이나 저장 기능에 의존하지 않는다. */
(function () {
  'use strict';

  // 수량은 소수 둘째 자리까지. 정수로 바꿔 곱해서 소수 오차를 피한다.
  function amount(qty, price) {
    return Math.floor((Math.round((qty || 0) * 100) * (price || 0)) / 100);
  }

  // 비율은 % 단위, 소수 셋째 자리까지.
  function percentOf(base, rate) {
    return Math.floor((base * Math.round((rate || 0) * 1000)) / 100000);
  }

  function truncate(value, unit) {
    return unit > 1 ? Math.floor(value / unit) * unit : value;
  }

  function isBlankItem(it) {
    return !it.name && !it.spec && !it.note && !it.mat && !it.lab;
  }

  function calc(doc) {
    const groups = doc.groups.map(function (g) {
      const items = g.items.map(function (it) {
        const mat = amount(it.qty, it.mat);
        const lab = amount(it.qty, it.lab);
        return { mat: mat, lab: lab, sum: mat + lab };
      });
      return { items: items, sum: items.reduce((a, b) => a + b.sum, 0) };
    });
    const direct = groups.reduce((a, g) => a + g.sum, 0);
    const fee = (r) => (r && r.on ? percentOf(direct, r.rate) : 0);
    const safety = fee(doc.rates.safety);
    const mgmt = fee(doc.rates.mgmt);
    const profit = fee(doc.rates.profit);
    const discount = doc.discount || 0;
    const beforeVat = direct + safety + mgmt + profit;

    const r = { groups, direct, safety, mgmt, profit, discount, beforeVat };
    if (doc.order === 'before') {
      // 부가세 더하기 전에 할인·절사
      r.raw = beforeVat - discount;
      r.supply = truncate(r.raw, doc.unit);
      r.vatShown = r.vat = Math.floor((r.supply - safety) / 10);
      r.sheetTotal = r.total = r.supply + r.vat;
    } else {
      // 부가세 더한 후에 할인·절사 (기존 엑셀 방식)
      r.vatShown = Math.floor((direct + mgmt + profit) / 10);
      r.raw = r.sheetTotal = beforeVat + r.vatShown - discount;
      r.total = truncate(r.raw, doc.unit);
      r.vat = Math.floor((r.total - safety) / 11);
      r.supply = r.total - r.vat;
    }
    return r;
  }

  // 29590000 -> "이천구백오십구만" (엑셀 NUMBERSTRING(값,1)과 같은 표기)
  function koreanNumber(n) {
    if (!n) return '영';
    const digit = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
    const small = ['', '십', '백', '천'];
    const big = ['', '만', '억', '조'];
    let out = '';
    for (let i = 0; n > 0; i++) {
      let part = n % 10000;
      n = Math.floor(n / 10000);
      let s = '';
      for (let j = 0; part > 0; j++) {
        const d = part % 10;
        if (d) s = digit[d] + small[j] + s;
        part = Math.floor(part / 10);
      }
      if (s) out = s + big[i] + out;
    }
    return out;
  }

  window.Calc = { calc, amount, percentOf, truncate, koreanNumber, isBlankItem };
})();
