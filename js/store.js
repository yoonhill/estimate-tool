/* 자료 보관. 항상 이 기기(브라우저)에 먼저 저장하고, 연결되어 있으면 드라이브에도 올린다. */
(function () {
  'use strict';

  const KEY = 'estimate.data';
  const SYNC = 'estimate.sync';
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const listeners = [];

  function empty() {
    return {
      app: 'estimate', version: 1,
      settings: {
        company: { name: '', bizNo: '', ceo: '', address: '', bizType: '', tel: '', fax: '', stamp: '' },
        defaults: {
          validDays: 30, footer: '', order: 'after', unit: 10000,
          rates: { safety: { on: true, rate: 1.38 }, mgmt: { on: false, rate: 0 }, profit: { on: true, rate: 6 } },
        },
      },
      stamps: {}, quotes: [], prices: [],
    };
  }

  const isData = (d) => !!d && d.app === 'estimate' && d.version === 1 && !!d.settings && !!d.settings.company && !!d.settings.defaults &&
    Array.isArray(d.quotes) && Array.isArray(d.prices) && !!d.stamps;

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }

  const Store = {
    data: empty(),
    // fileId: 드라이브 파일, md5: 마지막으로 맞춘 드라이브 내용, dirty: 아직 올리지 않은 변경이 있음
    sync: Object.assign({ fileId: '', md5: '', dirty: false }, read(SYNC)),
    error: '',
    uid, clone, isData,

    load() {
      const d = read(KEY);
      if (isData(d)) this.data = d;
    },
    isEmpty() { return !this.data.quotes.length && !this.data.prices.length && !this.data.settings.company.name; },
    onChange(fn) { listeners.push(fn); },

    write() {
      try {
        localStorage.setItem(KEY, JSON.stringify(this.data));
        localStorage.setItem(SYNC, JSON.stringify(this.sync));
        this.error = '';
      } catch (e) {
        this.error = '이 기기에 저장하지 못했습니다. 설정에서 백업 파일을 내려받으세요.';
      }
    },
    // 사용자가 무언가를 바꿀 때마다 부른다.
    changed() {
      this.sync.dirty = true;
      this.write();
      listeners.forEach((f) => f());
    },
    // 드라이브나 백업 파일의 내용으로 통째로 바꾼다.
    replace(d, dirty) {
      if (!isData(d)) throw new Error('견적서 도구의 자료 파일이 아닙니다.');
      this.data = d;
      this.sync.dirty = !!dirty;
      this.write();
      if (dirty) listeners.forEach((f) => f());
    },
    saveSync() { this.write(); },

    quote(id) { return this.data.quotes.find((q) => q.id === id); },

    newDoc() {
      const d = clone(this.data.settings.defaults);
      const t = new Date();
      const iso = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
      return {
        customer: '', project: '', date: iso, delivery: '', place: '', validDays: d.validDays, footer: d.footer,
        order: d.order, unit: d.unit, discount: 0, rates: d.rates, groups: [this.newGroup()],
      };
    },
    newGroup() { return { id: uid(), name: '', spec: '', items: [this.newItem()] }; },
    newItem() { return { id: uid(), name: '', spec: '', qty: 1, unit: '', mat: 0, lab: 0, note: '' }; },

    addQuote(doc) {
      const q = { id: uid(), updatedAt: new Date().toISOString(), versions: [], draft: doc };
      this.data.quotes.push(q);
      this.changed();
      return q;
    },
    latestDoc(q) { return q.draft || q.versions[q.versions.length - 1].doc; },
    nextNumber(q) { return q.versions.length ? q.versions[q.versions.length - 1].n + 1 : 1; },

    finalize(q) {
      const doc = clone(q.draft);
      const now = new Date().toISOString();
      const v = { n: this.nextNumber(q), finalizedAt: now, company: clone(this.data.settings.company), doc };
      q.versions.push(v);
      q.draft = null;
      q.updatedAt = now;
      this.recordPrices(doc);
      this.changed();
      return v;
    },
    recordPrices(doc) {
      doc.groups.forEach((g) => g.items.forEach((it) => {
        if (!it.name.trim() || (!it.mat && !it.lab)) return;
        const same = this.data.prices.find((p) => p.name === it.name && p.spec === it.spec && p.unit === it.unit && p.mat === it.mat && p.lab === it.lab);
        // 금액까지 같은 기록은 사용일만 새로 고친다.
        if (same) { if (doc.date >= same.date) { same.date = doc.date; same.project = doc.project; } return; }
        this.data.prices.push({ id: uid(), name: it.name, spec: it.spec, unit: it.unit, mat: it.mat, lab: it.lab, date: doc.date, project: doc.project });
      }));
    },
    searchPrices(text, limit) {
      const words = text.toLowerCase().split(/\s+/).filter(Boolean);
      const hit = this.data.prices.filter((p) => { const s = (p.name + ' ' + p.spec).toLowerCase(); return words.every((w) => s.includes(w)); });
      hit.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      return limit ? hit.slice(0, limit) : hit;
    },
    stampOf(company) { return this.data.stamps[company.stamp] || ''; },
  };

  window.Store = Store;
})();
