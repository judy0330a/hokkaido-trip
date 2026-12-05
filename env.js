/* =====================================================================
   環境設定：依「網址」判斷這是正式、測試還是開發網站，並限制可以連的雲端資料庫。
   - 正式網站（judy0330a.github.io）：完全維持原本行為，不加任何限制或標示。
   - 測試、開發網站：只能連到「自己的」Firebase 資料庫；填其他網址（包括正式資料庫）一律拒絕。
   - 不認得的網址：不允許開啟同步（避免意外寫到任何資料庫）。
   這裡只放測試／開發專案的公開資訊（專案 ID、資料庫網址），不放正式資料庫網址。
   ===================================================================== */
(function () {
  'use strict';
  // ↓↓ 建立 Firebase 專案後填入（專案 ID、Realtime Database 網址）。空白 = 尚未建立，該環境不能開同步。
  var CFG = {
    development: { project: 'hokkaido-trip-dev', dbUrl: 'https://hokkaido-trip-dev-default-rtdb.asia-southeast1.firebasedatabase.app', label: '開發版', color: '#2f6f9f' },
    staging:     { project: 'hokkaido-trip-staging', dbUrl: 'https://hokkaido-trip-staging-default-rtdb.asia-southeast1.firebasedatabase.app', label: '測試版', color: '#b5651d' },
  };
  // ↑↑
  window.HK_ENV_CFG = CFG;
  var h = (typeof location !== 'undefined' && location.hostname) || '';
  var siteOf = function (p) { return p ? [p + '.web.app', p + '.firebaseapp.com'] : []; };
  var hostOf = function (u) { try { return new URL(u).hostname.toLowerCase(); } catch (_) { return ''; } };
  var env;
  if (h === 'judy0330a.github.io') env = { name: 'production', label: '', allow: null };          // null = 不限制（原本行為）
  else if (h === 'localhost' || h === '127.0.0.1') env = { name: 'local', label: '本機測試', color: '#555', allow: ['localhost', '127.0.0.1'] };
  else {
    env = { name: 'unknown', label: '預覽版（不能同步）', color: '#6b4fa0', allow: [] };
    ['development', 'staging'].forEach(function (n) {
      var c = CFG[n];
      if (siteOf(c.project).indexOf(h) >= 0) env = { name: n, label: c.label, color: c.color, allow: c.dbUrl ? [hostOf(c.dbUrl)] : [], dbUrl: c.dbUrl, project: c.project };
    });
  }
  /** may this site sync with the database at url? returns '' when allowed, otherwise the reason */
  env.check = function (url) {
    if (env.allow === null) return '';
    var dh = hostOf(url);
    if (!dh) return '資料庫網址格式不正確';
    if (env.allow.indexOf(dh) >= 0) return '';
    if (!env.allow.length) return '這個' + (env.label || '網站') + '還沒有設定專用的資料庫，暫時不能同步';
    return '這是' + env.label + '，只能連到' + env.label + '專用的資料庫（' + env.allow.join('、') + '），不能連到其他資料庫（包括正式版）';
  };
  window.HK_ENV = env;
  // hard stop: on a non-production site, no code path (old or new) may reach another Firebase database
  if (env.allow !== null && typeof window.fetch === 'function') {
    var isDb = function (u) { var x = hostOf(u); return /(^|\.)(firebaseio\.com|firebasedatabase\.app)$/.test(x) && env.allow.indexOf(x) < 0; };
    var f0 = window.fetch;
    window.fetch = function (input) {
      var u = typeof input === 'string' ? input : (input && input.url) || '';
      if (isDb(u)) { env.blocked = (env.blocked || 0) + 1; return Promise.reject(new TypeError('blocked: ' + env.check(u))); }
      return f0.apply(this, arguments);
    };
    if (window.EventSource) {
      var E0 = window.EventSource;
      var E1 = function (u, o) { if (isDb(u)) { env.blocked = (env.blocked || 0) + 1; throw new TypeError('blocked: ' + env.check(u)); } return new E0(u, o); };
      E1.prototype = E0.prototype; E1.CONNECTING = 0; E1.OPEN = 1; E1.CLOSED = 2;
      window.EventSource = E1;
    }
  }
  // a visible strip on every non-production site, so nobody mistakes it for the real one
  if (env.name !== 'production' && typeof document !== 'undefined') {
    var put = function () {
      if (document.getElementById('hk-env-bar')) return;
      var b = document.createElement('div');
      b.id = 'hk-env-bar'; b.setAttribute('role', 'note');
      b.style.cssText = 'position:sticky;top:0;z-index:9999;background:' + env.color + ';color:#fff;font:600 14px/1.4 system-ui,sans-serif;text-align:center;padding:6px 10px;padding-top:max(6px,env(safe-area-inset-top))';
      b.textContent = '🧪 ' + env.label + '｜資料和正式網站完全分開';
      document.body.insertBefore(b, document.body.firstChild);
      // the app's sticky tab bar sits just below this strip instead of under it
      var st = document.createElement('style'); st.textContent = '.nav-shell{top:var(--envh,0px)!important}'; document.head.appendChild(st);
      var fit = function () { document.documentElement.style.setProperty('--envh', b.offsetHeight + 'px'); };
      fit(); window.addEventListener('resize', fit);
      try { document.title = '【' + env.label + '】' + document.title.replace(/^【[^】]*】/, ''); } catch (_) {}
    };
    if (document.body) put(); else document.addEventListener('DOMContentLoaded', put);
  }
})();
