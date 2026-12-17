/* 구글 드라이브 저장. 이 앱이 만든 파일만 볼 수 있는 drive.file 권한만 쓴다. */
(function () {
  'use strict';

  const API = 'https://www.googleapis.com/drive/v3/files';
  const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const FOLDER = '견적서 도구';
  const FILE = '견적자료.json';
  const FIELDS = 'id,md5Checksum,modifiedTime';

  let token = '';
  let expires = 0;
  let client = null;
  let timer = 0;
  let running = null;
  let again = false;
  let paused = false; // 충돌 확인을 "나중에"로 미룬 상태

  const Drive = {
    status: 'off', // off 설정 안 됨 | out 로그인 필요 | busy 저장 중 | ok 저장됨 | wait 연결 끊김 | conflict 충돌
    message: '',
    onStatus: function () {},
    onReplaced: function () {}, // 드라이브 내용으로 바뀌었을 때
    askConflict: null,          // 'drive' 또는 'device'를 돌려주는 함수

    get enabled() { return !!window.CONFIG.googleClientId; },
    get signedIn() { return !!token && Date.now() < expires; },

    init() {
      if (!this.enabled) return set('off');
      set('out');
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.onload = function () {
        client = google.accounts.oauth2.initTokenClient({
          client_id: window.CONFIG.googleClientId, scope: SCOPE,
          callback: function (r) {
            if (r.error) return set('out', '구글 로그인을 마치지 못했습니다.');
            token = r.access_token;
            expires = Date.now() + (Number(r.expires_in) - 60) * 1000;
            Drive.syncNow();
          },
          error_callback: function () { set('out', '구글 로그인을 마치지 못했습니다.'); },
        });
      };
      s.onerror = function () { set('out', '구글에 연결하지 못했습니다. 인터넷을 확인하세요.'); };
      document.head.append(s);
      window.addEventListener('online', () => this.syncNow());
      document.addEventListener('visibilitychange', () => { if (!document.hidden) this.syncNow(); });
    },
    signIn() {
      if (!client) return set('out', '구글에 연결하는 중입니다. 잠시 뒤 다시 눌러 주세요.');
      client.requestAccessToken();
    },
    // 바뀐 내용을 조금 모았다가 올린다.
    schedule() {
      if (!this.enabled) return;
      clearTimeout(timer);
      timer = setTimeout(() => this.syncNow(), 2500);
    },
    syncNow(byUser) {
      if (!this.enabled) return Promise.resolve();
      if (byUser) paused = false;
      if (paused) return Promise.resolve();
      if (!this.signedIn) { set('out', token ? '로그인 시간이 지났습니다.' : ''); return Promise.resolve(); }
      if (running) { again = true; return running; }
      running = sync().catch(function (e) {
        if (e.status === 401) { token = ''; set('out', '다시 로그인해 주세요.'); } else set('wait', '드라이브에 저장하지 못했습니다. 이 기기에는 저장되어 있습니다.');
      }).then(function () {
        running = null;
        if (again) { again = false; return Drive.syncNow(); }
      });
      return running;
    },
  };

  function set(status, message) {
    Drive.status = status;
    Drive.message = message || '';
    Drive.onStatus();
  }

  async function call(url, opt) {
    opt = opt || {};
    const res = await fetch(url, Object.assign({}, opt, { headers: Object.assign({ Authorization: 'Bearer ' + token }, opt.headers) }));
    if (!res.ok) { const e = new Error('Drive ' + res.status); e.status = res.status; throw e; }
    return res.json();
  }

  async function find(q) {
    const r = await call(API + '?q=' + encodeURIComponent(q + ' and trashed=false') + '&orderBy=createdTime&fields=' + encodeURIComponent('files(' + FIELDS + ')'));
    return r.files[0];
  }
  async function remote() {
    if (Store.sync.fileId) {
      try {
        const m = await call(API + '/' + Store.sync.fileId + '?fields=' + FIELDS + ',trashed');
        if (!m.trashed) return m;
      } catch (e) { if (e.status !== 404) throw e; }
    }
    return find("name='" + FILE + "' and mimeType='application/json'");
  }
  async function create(text) {
    const folder = await find("name='" + FOLDER + "' and mimeType='application/vnd.google-apps.folder'") ||
      await call(API + '?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' }) });
    const b = 'estimate' + Store.uid();
    const body = '--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify({ name: FILE, parents: [folder.id], mimeType: 'application/json' }) +
      '\r\n--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + text + '\r\n--' + b + '--';
    return call(UPLOAD + '?uploadType=multipart&fields=' + FIELDS, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body });
  }
  const upload = (id, text) => call(UPLOAD + '/' + id + '?uploadType=media&fields=' + FIELDS,
    { method: 'PATCH', headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: text });

  async function push(id) {
    const text = JSON.stringify(Store.data);
    const m = id ? await upload(id, text) : await create(text);
    Store.sync.fileId = m.id;
    Store.sync.md5 = m.md5Checksum;
    // 올리는 동안 또 바뀌었으면 아직 올릴 것이 남은 상태다.
    if (JSON.stringify(Store.data) === text) Store.sync.dirty = false; else again = true;
    Store.saveSync();
  }
  async function pull(m, overwrite) {
    const d = await call(API + '/' + m.id + '?alt=media');
    // 내려받는 동안 입력한 내용이 있으면 덮어쓰지 않고 처음부터 다시 확인한다.
    if (Store.sync.dirty && !overwrite) { again = true; return; }
    Store.sync.fileId = m.id;
    Store.sync.md5 = m.md5Checksum;
    Store.replace(d, false);
    Drive.onReplaced();
  }

  async function sync() {
    set('busy');
    const m = await remote();
    if (!m) await push('');
    else if (m.md5Checksum === Store.sync.md5 && m.id === Store.sync.fileId) { if (Store.sync.dirty) await push(m.id); }
    else if (Store.isEmpty()) await pull(m, Store.sync.dirty);
    else if (!Store.sync.dirty && Store.sync.md5) {
      await pull(m);
    } else {
      // 양쪽이 모두 바뀌었다. 덮어쓰지 않고 사용자에게 묻는다.
      set('conflict', '다른 기기에서도 자료가 바뀌었습니다.');
      const pick = await Drive.askConflict(m.modifiedTime);
      if (!pick) { paused = true; return; }
      set('busy');
      if (pick === 'drive') await pull(m, true); else await push(m.id);
    }
    set('ok');
  }

  window.Drive = Drive;
})();
