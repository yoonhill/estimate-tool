/* 화면 */
(function () {
  'use strict';

  const $ = (s, el) => (el || document).querySelector(s);
  const esc = Print.esc;
  const won = (n) => (n || 0).toLocaleString('ko-KR');
  const main = $('#main');
  const phone = matchMedia('(max-width: 767px)');
  const FEES = [['safety', '산업안전관리비'], ['mgmt', '일반관리비'], ['profit', '기업이윤']];
  const UNITS = [[1, '절사 없음'], [1000, '천 원'], [10000, '만 원'], [100000, '십만 원']];
  const ORDERS = [['after', '부가세 더한 후'], ['before', '부가세 더하기 전']];
  let search = '';

  /* ---- 공통 ---- */
  let toastTimer = 0;
  function toast(text) {
    $('#toast').textContent = text;
    $('#toast').classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('#toast').classList.remove('on'), 3500);
  }
  // 버튼의 값을 돌려준다. Esc로 닫으면 빈 값.
  function ask(title, text, buttons) {
    const d = $('#dialog');
    d.innerHTML = '<h2>' + esc(title) + '</h2><p>' + esc(text) + '</p><form method="dialog" class="act">' +
      buttons.map((b) => '<button class="btn ' + (b[2] || '') + '" value="' + b[0] + '">' + esc(b[1]) + '</button>').join('') + '</form>';
    d.returnValue = '';
    if (d.open) d.close();
    d.showModal();
    return new Promise((ok) => d.addEventListener('close', () => ok(d.returnValue), { once: true }));
  }
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  function pickFile(accept) {
    const f = $('#file');
    f.accept = accept;
    f.value = '';
    return new Promise((ok) => { f.onchange = () => ok(f.files[0]); f.click(); });
  }
  function backup(data, name) {
    const t = new Date().toISOString().slice(0, 10);
    download(new Blob([JSON.stringify(data || Store.data, null, 1)], { type: 'application/json' }), (name || '견적자료_백업') + '_' + t + '.json');
  }
  function parse(text, decimals) {
    const n = Number(String(text).replace(/[^\d.]/g, ''));
    if (!isFinite(n)) return 0;
    const k = Math.pow(10, decimals || 0);
    return Math.min(Math.floor(n * k + 1e-6) / k, 99999999999);
  }
  const options = (list, v) => list.map((o) => '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + o[1] + '</option>').join('');
  const field = (label, key, value, attr) => '<label><span>' + label + '</span><input data-k="' + key + '" value="' + esc(value) + '" ' + (attr || '') + '></label>';
  const vName = (n) => 'v' + String(n).padStart(2, '0');

  function status() {
    const s = $('#status');
    const text = { busy: '저장 중', ok: '드라이브에 저장됨' }[Drive.status];
    if (Store.error) s.innerHTML = '<span class="bad">' + esc(Store.error) + '</span>';
    else if (Drive.status === 'off') s.textContent = '이 기기에 저장됨';
    else if (Drive.status === 'out') s.innerHTML = '<span>' + esc(Drive.message || '이 기기에 저장됨') + '</span> <button data-act="signin">드라이브 로그인</button>';
    else if (text) s.textContent = text;
    else s.innerHTML = '<span class="bad">' + esc(Drive.message) + '</span> <button data-act="retry">' + (Drive.status === 'conflict' ? '확인하기' : '다시 시도') + '</button>';
  }

  /* ---- 견적 목록 ---- */
  function listRows() {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return Store.data.quotes.map((q) => ({ q, doc: Store.latestDoc(q) }))
      .filter((x) => words.every((w) => (x.doc.project + ' ' + x.doc.customer).toLowerCase().includes(w)))
      .sort((a, b) => b.q.updatedAt.localeCompare(a.q.updatedAt))
      .map(function (x) {
        const tag = x.q.draft ? '<span class="tag draft">' + vName(Store.nextNumber(x.q)) + ' 작성 중</span>' : '<span class="tag">' + vName(Store.nextNumber(x.q) - 1) + '</span>';
        return '<tr><td><a href="#/q/' + x.q.id + '">' + esc(x.doc.project || '공사명 없음') + '</a></td><td class="keep">' + tag + '</td><td>' + esc(x.doc.customer) +
          '</td><td class="num">' + won(Calc.calc(x.doc).total) + '원</td><td class="keep muted">' + esc(x.doc.date) + '</td></tr>';
      }).join('') || '<tr><td colspan="5">찾는 견적이 없습니다.</td></tr>';
  }
  function viewList() {
    if (!Store.data.quotes.length) {
      const hint = Drive.status === 'out' ? '드라이브에 로그인하면 저장해 둔 견적을 불러옵니다.' : '처음이라면 초기자료.json을 불러오면 회사 정보와 기존 견적이 채워집니다.';
      main.innerHTML = '<div class="empty"><h1>아직 견적이 없습니다</h1><p class="muted">' + hint + '</p>' +
        (phone.matches ? '' : '<button class="btn main" data-act="new">새 견적 작성</button>') + '<button class="btn" data-act="restore">자료 파일 불러오기</button></div>';
      return;
    }
    main.innerHTML = '<div class="bar"><h1>견적</h1><input class="search" type="search" id="q" placeholder="공사명, 고객명 검색" aria-label="견적 검색" value="' + esc(search) + '">' +
      (phone.matches ? '' : '<button class="btn main" data-act="new">새 견적 작성</button>') + '</div>' +
      '<table class="list qlist"><thead><tr><th>공사명</th><th>버전</th><th>고객명</th><th class="num">총액</th><th>견적일</th></tr></thead><tbody id="rows">' + listRows() + '</tbody></table>';
    $('#q').oninput = function () { search = this.value; $('#rows').innerHTML = listRows(); };
  }

  /* ---- 견적 작성 ---- */
  let quote = null; // 지금 작성 중인 견적
  const group = (id) => quote.draft.groups.find((g) => g.id === id);

  function touch() {
    quote.updatedAt = new Date().toISOString();
    Store.changed();
  }

  function itemRow(it, i, n) {
    const inp = (k, v, label, cls, mode) => '<input data-i="' + k + '" aria-label="' + label + '" class="' + (cls || '') + '" value="' + esc(v) + '"' + (mode ? ' inputmode="' + mode + '"' : '') + ' autocomplete="off">';
    const ic = (act, sign, label, off) => '<button class="ic" data-act="' + act + '" title="' + label + '" aria-label="' + label + '"' + (off ? ' disabled' : '') + '>' + sign + '</button>';
    return '<tr data-item="' + it.id + '"><td>' + inp('name', it.name, '품명') + '</td><td>' + inp('spec', it.spec, '재질 및 규격') + '</td><td>' + inp('qty', won(it.qty), '수량', 'num', 'decimal') +
      '</td><td>' + inp('unit', it.unit, '단위') + '</td><td>' + inp('mat', won(it.mat), '재료비 단가', 'num', 'numeric') + '</td><td>' + inp('lab', won(it.lab), '노무비 단가', 'num', 'numeric') +
      '</td><td class="num out"></td><td>' + inp('note', it.note, '비고') + '</td><td><span class="tools">' +
      ic('iup', '↑', '위로', i === 0) + ic('idown', '↓', '아래로', i === n - 1) + ic('icopy', '⧉', '품목 복사') + ic('idel', '×', '품목 삭제') + '</span></td></tr>';
  }
  function groupBox(g, i, n) {
    const ic = (act, sign, label, off) => '<button class="ic" data-act="' + act + '" title="' + label + '" aria-label="' + label + '"' + (off ? ' disabled' : '') + '>' + sign + '</button>';
    return '<section class="group" data-group="' + g.id + '"><div class="ghead"><span class="no">' + (i + 1) + '</span>' +
      '<input class="gname" data-g="name" aria-label="묶음 이름" placeholder="묶음 이름 (예: 신규 좌대 제작, 전시실 A)" value="' + esc(g.name) + '">' +
      '<input data-g="spec" aria-label="묶음 설명" placeholder="설명 (선택)" value="' + esc(g.spec) + '"><span class="tools">' +
      ic('gup', '↑', '묶음 위로', i === 0) + ic('gdown', '↓', '묶음 아래로', i === n - 1) + ic('gcopy', '⧉', '묶음 복사') + ic('gdel', '×', '묶음 삭제') + '</span></div>' +
      '<table class="items"><colgroup><col style="width:19%"><col style="width:17%"><col style="width:6%"><col style="width:6%"><col style="width:9%"><col style="width:9%"><col style="width:10%"><col><col style="width:116px"></colgroup>' +
      '<thead><tr><th>품명</th><th>재질 및 규격</th><th class="num">수량</th><th>단위</th><th class="num">재료비 단가</th><th class="num">노무비 단가</th><th class="num">합계</th><th>비고</th><th></th></tr></thead><tbody>' +
      g.items.map((it, k) => itemRow(it, k, g.items.length)).join('') + '</tbody></table>' +
      '<div class="gfoot"><button class="link" data-act="iadd">품목 추가</button><b></b></div></section>';
  }
  function phoneGroup(g, i) {
    const num = (k, v, label, mode) => '<label><span>' + label + '</span><input class="num" data-i="' + k + '" value="' + won(v) + '" inputmode="' + mode + '"></label>';
    return '<section class="group" data-group="' + g.id + '"><div class="pghead"><b>' + (i + 1) + '. ' + esc(g.name) + '</b><span class="num gsum"></span></div>' +
      g.items.map((it) => '<div class="pitem" data-item="' + it.id + '"><div class="head"><b>' + esc(it.name || '품명 없음') + '</b><span class="num out"></span></div><div class="muted">' + esc(it.spec) + '</div>' +
        '<div class="three">' + num('qty', it.qty, '수량' + (it.unit ? ' (' + esc(it.unit) + ')' : ''), 'decimal') + num('mat', it.mat, '재료비 단가', 'numeric') + num('lab', it.lab, '노무비 단가', 'numeric') + '</div>' +
        '<label><span>비고</span><input data-i="note" value="' + esc(it.note) + '"></label></div>').join('') + '</section>';
  }

  function viewEditor(q) {
    quote = q;
    const d = q.draft;
    const title = '<div class="bar"><a class="back" href="#/">견적 목록</a><h1 id="title">' + esc(d.project || '새 견적') + '</h1><span class="tag draft">' + vName(Store.nextNumber(q)) + ' 작성 중</span>';
    if (phone.matches) {
      main.innerHTML = title + '<a class="btn" href="#/q/' + q.id + '/view">미리보기</a></div><p class="muted">' + esc(d.customer) + '</p>' +
        d.groups.map(phoneGroup).join('') + '<div class="phone-total"><span>총액 (부가세 포함)</span><b id="ptotal"></b></div>';
      return totals();
    }
    main.innerHTML = title + '<button class="link" data-act="qdel">' + (q.versions.length ? '작성 취소' : '견적 삭제') + '</button><button class="btn" data-act="qcopy">복사해서 새 견적</button><a class="btn main" href="#/q/' + q.id + '/view">미리보기와 확정</a></div>' +
      '<div class="editor"><div><section class="panel"><div class="fields">' +
      field('고객명', 'customer', d.customer) + field('공사명', 'project', d.project) + field('견적일', 'date', d.date, 'type="date"') +
      field('납품일', 'delivery', d.delivery, 'placeholder="예: 2026년 11월 30일"') + field('납품 장소', 'place', d.place) + field('유효기간(일)', 'validDays', d.validDays, 'inputmode="numeric"') + field('하단 문구', 'footer', d.footer) +
      '</div></section><div id="groups">' + d.groups.map((g, i) => groupBox(g, i, d.groups.length)).join('') + '</div><button class="btn" data-act="gadd">묶음 추가</button></div>' +
      '<aside class="side"><section class="panel"><h2>금액</h2><dl class="sum" id="sum"></dl><div id="sumwarn"></div></section><section class="panel"><h2>계산 조건</h2>' + condition(d) +
      '<label class="row"><span>할인 금액</span><input class="num" data-k="discount" inputmode="numeric" value="' + won(d.discount) + '"></label></section></aside></div>';
    totals();
  }
  function condition(d) {
    return FEES.map((f) => '<div class="rate"><input type="checkbox" id="r-' + f[0] + '" data-on="' + f[0] + '"' + (d.rates[f[0]].on ? ' checked' : '') + '><label for="r-' + f[0] + '">' + f[1] +
      '</label><input class="num" data-rate="' + f[0] + '" inputmode="decimal" aria-label="' + f[1] + ' 비율" value="' + d.rates[f[0]].rate + '"><span>%</span></div>').join('') +
      '<label class="row"><span>끝자리 절사</span><select data-k="unit">' + options(UNITS, d.unit) + '</select></label>' +
      '<label class="row"><span>할인·절사 시점</span><select data-k="order">' + options(ORDERS, d.order) + '</select></label>';
  }

  function totals() {
    const d = quote.draft;
    const c = Calc.calc(d);
    d.groups.forEach(function (g, i) {
      const box = $('[data-group="' + g.id + '"]');
      $(phone.matches ? '.gsum' : '.gfoot b', box).textContent = (phone.matches ? '' : '소계 ') + won(c.groups[i].sum) + '원';
      g.items.forEach((it, k) => { $('[data-item="' + it.id + '"] .out', box).textContent = won(c.groups[i].items[k].sum); });
    });
    if (phone.matches) { $('#ptotal').textContent = won(c.total) + '원'; return; }
    const row = (t, v, cls) => '<dt class="' + (cls || '') + '">' + t + '</dt><dd class="num ' + (cls || '') + '">' + won(v) + '</dd>';
    $('#sum').innerHTML = row('직접생산비', c.direct) + FEES.filter((f) => d.rates[f[0]].on).map((f) => row(f[1], c[f[0]])).join('') +
      (c.discount ? row('할인', -c.discount) : '') + row('공급가액', c.supply) + row('부가세', c.vat) + row('총액', c.total, 'total');
    $('#sumwarn').innerHTML = c.total < 0 || c.supply < 0 ? '<p class="warn">할인 금액이 견적 금액보다 큽니다.</p>' : '';
  }
  const redraw = () => { const y = scrollY; viewEditor(quote); scrollTo(0, y); };

  /* 단가 제안 */
  let sug = null;
  function closeSuggest() { if (sug) { sug.box.remove(); sug = null; } }
  function suggest(input) {
    closeSuggest();
    const text = input.value.trim();
    if (!text) return;
    const list = Store.searchPrices(text, 8);
    if (!list.length) return;
    const box = document.createElement('div');
    box.className = 'suggest';
    box.innerHTML = list.map((p, i) => '<button type="button" tabindex="-1" data-n="' + i + '"><span>' + esc(p.name) + (p.spec ? ' <small>' + esc(p.spec) + '</small>' : '') +
      '</span><span class="num">재료비 ' + won(p.mat) + '<br>노무비 ' + won(p.lab) + '</span><small>' + esc(p.date) + ' ' + esc(p.project) + (p.unit ? ', ' + esc(p.unit) : '') + '</small></button>').join('');
    box.onmousedown = function (e) { e.preventDefault(); const b = e.target.closest('button'); if (b) choose(+b.dataset.n); };
    input.parentNode.append(box);
    sug = { input, box, list, at: -1 };
  }
  function moveSuggest(step) {
    const b = sug.box.children;
    if (sug.at >= 0) b[sug.at].classList.remove('on');
    sug.at = (sug.at + step + b.length) % b.length;
    b[sug.at].classList.add('on');
    b[sug.at].scrollIntoView({ block: 'nearest' });
  }
  function choose(n) {
    const p = sug.list[n];
    const tr = sug.input.closest('tr');
    const it = group(tr.closest('[data-group]').dataset.group).items.find((x) => x.id === tr.dataset.item);
    ['name', 'spec', 'unit', 'mat', 'lab'].forEach(function (k) {
      it[k] = p[k];
      $('[data-i=' + k + ']', tr).value = typeof p[k] === 'number' ? won(p[k]) : p[k];
    });
    closeSuggest();
    touch();
    totals();
    const qty = $('[data-i=qty]', tr);
    qty.focus();
    qty.select();
  }

  function editorInput(e) {
    const t = e.target;
    const d = quote.draft;
    const ds = t.dataset;
    if (ds.i) {
      const it = group(t.closest('[data-group]').dataset.group).items.find((x) => x.id === t.closest('[data-item]').dataset.item);
      it[ds.i] = ds.i === 'qty' ? parse(t.value, 2) : (ds.i === 'mat' || ds.i === 'lab' ? parse(t.value) : t.value);
      if (ds.i === 'name') suggest(t);
    } else if (ds.g) group(t.closest('[data-group]').dataset.group)[ds.g] = t.value;
    else if (ds.on) d.rates[ds.on].on = t.checked;
    else if (ds.rate) d.rates[ds.rate].rate = Math.min(parse(t.value, 3), 100);
    else if (ds.k) {
      d[ds.k] = ['unit', 'discount', 'validDays'].includes(ds.k) ? parse(t.value) : t.value;
      if (ds.k === 'project') $('#title').textContent = t.value || '새 견적';
    } else return;
    touch();
    totals();
  }
  // 입력을 마치면 숫자를 실제 계산에 쓰는 값으로 다시 보여 준다.
  function tidy(t) {
    if (!quote) return;
    const ds = t.dataset;
    if (['qty', 'mat', 'lab'].includes(ds.i)) t.value = won(group(t.closest('[data-group]').dataset.group).items.find((x) => x.id === t.closest('[data-item]').dataset.item)[ds.i]);
    else if (ds.k === 'discount') t.value = won(quote.draft.discount);
    else if (ds.k === 'validDays') t.value = quote.draft.validDays;
    else if (ds.rate) t.value = quote.draft.rates[ds.rate].rate;
  }

  function move(list, i, step) { const x = list.splice(i, 1)[0]; list.splice(i + step, 0, x); }
  function copyGroup(g) { const c = Store.clone(g); c.id = Store.uid(); c.items.forEach((it) => { it.id = Store.uid(); }); return c; }
  function editorAction(act, el) {
    const gs = quote.draft.groups;
    const ge = el.closest('[data-group]');
    const gi = ge ? gs.findIndex((g) => g.id === ge.dataset.group) : -1;
    const g = gs[gi];
    const ie = el.closest('[data-item]');
    const ii = ie ? g.items.findIndex((x) => x.id === ie.dataset.item) : -1;
    let focus = '';
    if (act === 'gadd') { const n = Store.newGroup(); gs.push(n); focus = '[data-group="' + n.id + '"] .gname'; }
    else if (act === 'gup') move(gs, gi, -1);
    else if (act === 'gdown') move(gs, gi, 1);
    else if (act === 'gcopy') gs.splice(gi + 1, 0, copyGroup(g));
    else if (act === 'gdel') {
      const del = function () { gs.splice(gi, 1); touch(); redraw(); };
      if (g.items.every(Calc.isBlankItem)) return del();
      return ask('묶음을 삭제할까요?', '"' + (g.name || '이름 없는 묶음') + '"의 품목 ' + g.items.length + '개가 함께 삭제되며 되돌릴 수 없습니다.', [['', '취소'], ['yes', '삭제', 'main']]).then((r) => { if (r) del(); });
    } else if (act === 'iadd') {
      const n = Store.newItem();
      g.items.splice(ii < 0 ? g.items.length : ii + 1, 0, n);
      focus = '[data-item="' + n.id + '"] [data-i=name]';
    } else if (act === 'iup') move(g.items, ii, -1);
    else if (act === 'idown') move(g.items, ii, 1);
    else if (act === 'icopy') { const c = Store.clone(g.items[ii]); c.id = Store.uid(); g.items.splice(ii + 1, 0, c); }
    else if (act === 'idel') g.items.splice(ii, 1);
    touch();
    redraw();
    if (focus) $(focus).focus();
  }

  /* ---- 미리보기와 내보내기 ---- */
  function missing(doc) {
    const m = [];
    if (!doc.customer.trim()) m.push('고객명');
    if (!doc.project.trim()) m.push('공사명');
    if (!doc.date) m.push('견적일');
    if (!doc.delivery.trim()) m.push('납품일');
    if (!doc.place.trim()) m.push('납품 장소');
    doc.groups.forEach(function (g, i) {
      const used = g.items.filter((it) => !Calc.isBlankItem(it));
      if (used.length && !g.name.trim()) m.push((i + 1) + '번째 묶음 이름');
      if (used.some((it) => !it.name.trim())) m.push((i + 1) + '번째 묶음의 품명');
      if (used.some((it) => !it.qty)) m.push((i + 1) + '번째 묶음의 수량');
      if (used.some((it) => !it.mat && !it.lab)) m.push((i + 1) + '번째 묶음의 단가');
    });
    return m;
  }
  let shown = null; // 지금 보고 있는 {doc, company, n}
  function viewPreview(q, n) {
    const v = n ? q.versions.find((x) => x.n === n) : (q.draft ? null : q.versions[q.versions.length - 1]);
    if (n && !v) return viewMissing();
    shown = v ? { doc: v.doc, company: v.company, n: v.n } : { doc: q.draft, company: Store.data.settings.company, n: 0 };
    const tabs = q.versions.map((x) => '<a class="btn" href="#/q/' + q.id + '/v/' + x.n + '"' + (v && x.n === v.n ? ' aria-current="true" style="border-color:var(--ink);font-weight:700"' : '') + '>' + vName(x.n) + '</a>').join('') +
      (q.draft ? '<a class="btn" href="#/q/' + q.id + '/view"' + (v ? '' : ' style="border-color:var(--ink);font-weight:700"') + '>작성 중</a>' : '');
    const act = v
      ? (phone.matches ? '' : '<button class="btn" data-act="qcopy">복사해서 새 견적</button>') +
        (q.draft ? '' : '<button class="btn" data-act="revise">수정해서 ' + vName(Store.nextNumber(q)) + ' 만들기</button>') +
        '<button class="btn" data-act="xlsx">엑셀 저장</button><button class="btn main" data-act="pdf">PDF 저장·인쇄</button>'
      : '<button class="btn main" data-act="finalize">' + vName(Store.nextNumber(q)) + '로 확정</button>';
    const need = missing(shown.doc);
    main.innerHTML = '<div class="noprint"><div class="bar"><a class="back" href="' + (v ? '#/' : '#/q/' + q.id) + '">' + (v ? '견적 목록' : '계속 작성하기') + '</a><h1>' + esc(shown.doc.project || '새 견적') + '</h1>' + act + '</div>' +
      '<div class="bar">' + tabs + (v ? '' : '<span class="muted">확정하면 PDF와 엑셀로 저장할 수 있습니다.</span>') + '</div>' +
      (need.length ? '<p class="warn">비어 있는 항목: ' + esc(need.join(', ')) + '</p>' : '') + '</div>' +
      '<div class="desk">' + Print.html(Sheets.build(shown.doc, shown.company, Store.stampOf(shown.company))) + '</div>';
    if (phone.matches) $('.desk').style.zoom = Math.min(1, main.clientWidth / $('.sheet').offsetWidth);
  }
  const fileName = () => ('견적서_' + (shown.doc.project || '공사명 없음') + '_' + vName(shown.n)).replace(/[\\/:*?"<>|\n]/g, ' ').trim();
  async function confirmMissing(verb) {
    const need = missing(shown.doc);
    if (!need.length) return true;
    return await ask('비어 있는 항목이 있습니다', need.join(', ') + '\n\n빈칸으로 두고 ' + verb + '할까요?', [['', '돌아가기'], ['yes', '빈칸으로 ' + verb, 'main']]) === 'yes';
  }

  /* ---- 단가 기록 ---- */
  let psearch = '';
  function priceRows() {
    return Store.searchPrices(psearch).map((p) => '<tr><td><b>' + esc(p.name) + '</b></td><td>' + esc(p.spec) + '</td><td class="keep">' + esc(p.unit) + '</td><td class="num"><i>재료비</i> ' + won(p.mat) + '</td><td class="num"><i>노무비</i> ' + won(p.lab) +
      '</td><td class="muted">' + esc(p.date) + ' ' + esc(p.project) + '</td>' + (phone.matches ? '' : '<td class="keep"><button class="link" data-act="pedit" data-id="' + p.id + '">수정</button><button class="link" data-act="pdel" data-id="' + p.id + '">삭제</button></td>') + '</tr>').join('') ||
      '<tr><td colspan="7">' + (psearch ? '찾는 단가가 없습니다.' : '견적을 확정하면 품목과 단가가 여기에 쌓입니다.') + '</td></tr>';
  }
  function viewPrices() {
    main.innerHTML = '<div class="bar"><h1>단가 기록</h1><input class="search" type="search" id="q" placeholder="품명, 규격 검색" aria-label="단가 검색" value="' + esc(psearch) + '">' +
      (phone.matches ? '' : '<button class="btn" data-act="pnew">단가 추가</button>') + '</div>' +
      '<table class="list plist"><thead><tr><th>품명</th><th>재질 및 규격</th><th>단위</th><th class="num">재료비 단가</th><th class="num">노무비 단가</th><th>마지막 사용</th>' + (phone.matches ? '' : '<th></th>') + '</tr></thead><tbody id="rows">' + priceRows() + '</tbody></table>';
    $('#q').oninput = function () { psearch = this.value; $('#rows').innerHTML = priceRows(); };
  }
  function editPrice(p) {
    const d = $('#dialog');
    const isNew = !p;
    p = p || { id: Store.uid(), name: '', spec: '', unit: '', mat: 0, lab: 0, date: Store.newDoc().date, project: '직접 추가' };
    d.innerHTML = '<h2>' + (isNew ? '단가 추가' : '단가 수정') + '</h2><form method="dialog" style="margin-top:1rem"><div class="fields">' +
      field('품명', 'name', p.name, 'required') + field('재질 및 규격', 'spec', p.spec) + field('단위', 'unit', p.unit) + field('재료비 단가', 'mat', won(p.mat), 'inputmode="numeric"') + field('노무비 단가', 'lab', won(p.lab), 'inputmode="numeric"') +
      '</div><div class="act" style="margin-top:1.2rem"><button class="btn" value="" formnovalidate>취소</button><button class="btn main" value="save">저장</button></div></form>';
    d.returnValue = '';
    d.showModal();
    d.addEventListener('close', function () {
      if (d.returnValue !== 'save') return;
      d.querySelectorAll('[data-k]').forEach(function (i) { const k = i.dataset.k; p[k] = k === 'mat' || k === 'lab' ? parse(i.value) : i.value.trim(); });
      if (isNew) Store.data.prices.push(p);
      Store.changed();
      viewPrices();
    }, { once: true });
  }

  /* ---- 설정 ---- */
  function viewSettings() {
    const s = Store.data.settings;
    const c = s.company;
    const stamp = Store.stampOf(c);
    const data = '<section class="panel"><h2>자료 보관</h2><p class="muted">' +
      (Drive.enabled ? '구글 드라이브의 "견적서 도구" 폴더에 저장합니다.' : '지금은 이 브라우저에만 저장합니다. 브라우저 기록을 지우면 함께 사라질 수 있으니 백업 파일을 내려받아 두세요.') +
      '</p><button class="btn" data-act="backup">백업 파일 내려받기</button> <button class="btn" data-act="restore">자료 파일 불러오기</button></section>';
    if (phone.matches) { main.innerHTML = '<div class="bar"><h1>설정</h1></div>' + data + '<p class="muted">회사 정보와 기본값은 PC에서 바꿀 수 있습니다.</p>'; return; }
    main.innerHTML = '<div class="bar"><h1>설정</h1></div><section class="panel" data-set="company"><h2>회사 정보</h2><div class="fields">' +
      [['상호', 'name'], ['사업자번호', 'bizNo'], ['대표', 'ceo'], ['주소', 'address'], ['사업종목', 'bizType'], ['전화', 'tel'], ['팩스', 'fax']].map((f) => field(f[0], f[1], c[f[1]])).join('') +
      '</div><div class="stampbox">' + (stamp ? '<img alt="도장" src="' + esc(stamp) + '">' : '<span class="muted">도장 이미지가 없습니다.</span>') + '<button class="btn" data-act="stamp">도장 이미지 ' + (stamp ? '바꾸기' : '넣기') + '</button></div></section>' +
      '<section class="panel side" style="position:static" data-set="defaults"><h2>새 견적의 기본값</h2><div style="max-width:340px">' + condition(s.defaults) +
      '<label class="row"><span>유효기간(일)</span><input data-k="validDays" inputmode="numeric" value="' + s.defaults.validDays + '"></label><label class="row"><span>하단 문구</span><input data-k="footer" value="' + esc(s.defaults.footer) + '"></label></div></section>' + data +
      '<p class="muted">회사 정보와 기본값을 바꿔도 이미 확정한 견적은 바뀌지 않습니다.</p>';
  }
  function settingsInput(e) {
    const t = e.target;
    const box = t.closest('[data-set]');
    if (!box) return;
    const o = Store.data.settings[box.dataset.set];
    if (t.dataset.on) o.rates[t.dataset.on].on = t.checked;
    else if (t.dataset.rate) o.rates[t.dataset.rate].rate = Math.min(parse(t.value, 3), 100);
    else o[t.dataset.k] = ['unit', 'validDays'].includes(t.dataset.k) ? parse(t.value) : t.value;
    Store.changed();
  }
  async function changeStamp() {
    const f = await pickFile('image/*');
    if (!f) return;
    try {
      const img = await createImageBitmap(f);
      // 엑셀과 PDF에서 찌그러지지 않도록 정사각형 투명 바탕에 맞춘다.
      const c = document.createElement('canvas');
      c.width = c.height = 300;
      const k = Math.min(300 / img.width, 300 / img.height);
      c.getContext('2d').drawImage(img, (300 - img.width * k) / 2, (300 - img.height * k) / 2, img.width * k, img.height * k);
      const id = Store.uid();
      Store.data.stamps[id] = c.toDataURL('image/png');
      Store.data.settings.company.stamp = id;
      Store.changed();
      viewSettings();
    } catch (e) { toast('이미지를 열지 못했습니다. PNG나 JPG 파일을 골라 주세요.'); }
  }
  async function restore() {
    const f = await pickFile('.json,application/json');
    if (!f) return;
    let d;
    try { d = JSON.parse(await f.text()); } catch (e) { d = null; }
    if (!Store.isData(d)) return toast('견적서 도구의 자료 파일이 아닙니다.');
    if (!Store.isEmpty() && await ask('지금 자료를 바꿀까요?', '지금 있는 견적 ' + Store.data.quotes.length + '건과 단가 기록이 파일의 내용으로 모두 바뀝니다. 지금 자료는 백업 파일로 먼저 내려받습니다.', [['', '취소'], ['yes', '백업하고 바꾸기', 'main']]) !== 'yes') return;
    if (!Store.isEmpty()) backup();
    Store.replace(d, true);
    toast('견적 ' + d.quotes.length + '건, 단가 ' + d.prices.length + '개를 불러왔습니다.');
    location.hash = '#/';
    route();
  }

  /* ---- 이동과 동작 연결 ---- */
  let page = '';
  function viewMissing() { main.innerHTML = '<div class="empty"><h1>견적을 찾을 수 없습니다</h1><p>삭제되었거나 주소가 바뀌었습니다.</p><a class="btn" href="#/">견적 목록</a></div>'; }
  function route() {
    closeSuggest();
    quote = null;
    const p = location.hash.slice(2).split('/');
    page = 'list';
    if (p[0] === 'prices' || p[0] === 'settings') page = p[0];
    document.querySelectorAll('[data-nav]').forEach((a) => a.toggleAttribute('aria-current', a.dataset.nav === page));
    if (page === 'prices') viewPrices();
    else if (page === 'settings') viewSettings();
    else if (p[0] === 'q') {
      const q = Store.quote(p[1]);
      page = 'quote';
      if (!q) viewMissing();
      else if (p[2] === 'v') viewPreview(q, +p[3]);
      else if (p[2] === 'view' || !q.draft) viewPreview(q, 0);
      else { page = 'editor'; viewEditor(q); }
    } else viewList();
    document.title = '견적서 도구';
  }
  const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };
  const current = () => Store.quote(location.hash.split('/')[2]);

  const actions = {
    signin: () => Drive.signIn(),
    retry: () => Drive.syncNow(true),
    new: () => go('#/q/' + Store.addQuote(Store.newDoc()).id),
    async qcopy() {
      const d = Store.clone(shown && page === 'quote' ? shown.doc : quote.draft);
      d.groups = d.groups.map(copyGroup);
      d.date = Store.newDoc().date;
      d.delivery = '';
      d.project = d.project ? d.project + ' (복사)' : '';
      go('#/q/' + Store.addQuote(d).id);
      toast('복사했습니다. 고객명과 공사명을 확인하세요.');
    },
    async qdel() {
      const q = quote;
      const keep = q.versions.length;
      const r = await ask(keep ? '작성을 취소할까요?' : '견적을 삭제할까요?', keep ? '작성 중인 내용만 지우고 ' + vName(q.versions[keep - 1].n) + '까지는 남겨 둡니다.' : '이 견적의 내용이 모두 지워지며 되돌릴 수 없습니다.', [['', '돌아가기'], ['yes', keep ? '작성 취소' : '삭제', 'main']]);
      if (!r) return;
      if (keep) q.draft = null; else Store.data.quotes.splice(Store.data.quotes.indexOf(q), 1);
      Store.changed();
      go('#/');
    },
    revise() {
      const q = current();
      q.draft = Store.clone(q.versions[q.versions.length - 1].doc);
      q.updatedAt = new Date().toISOString();
      Store.changed();
      go('#/q/' + q.id);
    },
    async finalize() {
      const q = current();
      const c = Calc.calc(q.draft);
      if (!q.draft.groups.some((g) => g.items.some((it) => !Calc.isBlankItem(it)))) return toast('품목을 하나 이상 입력하세요.');
      if (c.total <= 0 || c.supply < 0) return toast('총액이 0원 이하입니다. 단가와 할인 금액을 확인하세요.');
      if (!await confirmMissing('확정')) return;
      const v = Store.finalize(q);
      go('#/q/' + q.id + '/v/' + v.n);
      toast(vName(v.n) + '로 확정했습니다. 단가도 기록했습니다.');
    },
    xlsx() { download(Xlsx.make(Sheets.build(shown.doc, shown.company, Store.stampOf(shown.company))), fileName() + '.xlsx'); },
    pdf() { document.title = fileName(); window.print(); },
    pnew: () => editPrice(null),
    pedit: (el) => editPrice(Store.data.prices.find((p) => p.id === el.dataset.id)),
    async pdel(el) {
      const i = Store.data.prices.findIndex((p) => p.id === el.dataset.id);
      if (!await ask('단가를 삭제할까요?', '"' + Store.data.prices[i].name + '" 기록을 지웁니다. 이미 작성한 견적은 바뀌지 않습니다.', [['', '취소'], ['yes', '삭제', 'main']])) return;
      Store.data.prices.splice(i, 1);
      Store.changed();
      viewPrices();
    },
    stamp: changeStamp,
    backup: () => backup(),
    restore,
  };

  document.addEventListener('click', function (e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (actions[act]) actions[act](b); else editorAction(act, b);
  });
  main.addEventListener('input', function (e) { if (page === 'editor') editorInput(e); else if (page === 'settings') settingsInput(e); });
  main.addEventListener('change', function (e) { if (page === 'editor') tidy(e.target); });
  main.addEventListener('focusin', function (e) { if (e.target.matches('input.num')) e.target.select(); });
  main.addEventListener('focusout', closeSuggest);
  main.addEventListener('keydown', function (e) {
    if (page !== 'editor' || !e.target.dataset.i || e.isComposing) return;
    if (sug && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); moveSuggest(e.key === 'ArrowDown' ? 1 : -1); }
    else if (sug && e.key === 'Escape') closeSuggest();
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (sug && sug.at >= 0) choose(sug.at);
      else if (!phone.matches) editorAction('iadd', e.target);
    }
  });
  window.addEventListener('hashchange', function () { scrollTo(0, 0); route(); });
  window.addEventListener('afterprint', () => { document.title = '견적서 도구'; });
  phone.addEventListener('change', route);
  // 같은 브라우저의 다른 탭에서 바꾼 내용을 따라간다.
  window.addEventListener('storage', function (e) {
    if (e.key !== 'estimate.data') return;
    Store.load();
    route();
    toast('다른 탭에서 바뀐 내용을 불러왔습니다.');
  });

  Store.onChange(function () { status(); Drive.schedule(); });
  Drive.onStatus = function () { status(); if (page === 'list' && !Store.data.quotes.length) viewList(); };
  Drive.onReplaced = function () { route(); toast('드라이브의 최신 자료를 불러왔습니다.'); };
  Drive.askConflict = async function (time) {
    const when = time ? new Date(time).toLocaleString('ko-KR') : '';
    const r = await ask('어느 자료를 쓸까요?', '이 기기와 드라이브의 자료가 서로 다릅니다.\n드라이브에 마지막으로 저장한 시각: ' + when + '\n\n드라이브 자료를 고르면 이 기기의 자료는 백업 파일로 내려받습니다.\n이 기기 자료를 고르면 드라이브의 자료를 덮어씁니다.',
      [['', '나중에'], ['device', '이 기기 자료'], ['drive', '드라이브 자료', 'main']]);
    if (r === 'drive') backup(null, '견적자료_이기기');
    return r;
  };

  Store.load();
  route();
  status();
  Drive.init();
})();
