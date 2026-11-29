/**
 * Talks to the backend.
 *
 * Real mode: POSTs to the Google Apps Script web app. The body is sent as
 * "text/plain" on purpose. A JSON content type would make the browser run an
 * extra permission check (a "CORS preflight") that Apps Script doesn't answer.
 *
 * Mock mode: runs the same core.js logic in the browser, stored in
 * localStorage, so the whole site can be tried without Google.
 */
(function () {
  var cfg = window.SANTA_CONFIG || {};
  // Accept "mock=1" after either "?" or "&", since a second "?" is an easy slip.
  var mock = /[?&]mock=1(\b|$)/.test(location.search) || !cfg.API_URL;

  function mockStore() {
    var KEY = 'santa-mock-db';
    var db;
    try { db = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { db = {}; }
    db.tables = db.tables || {};
    db.secrets = db.secrets || {};
    db.cache = db.cache || {};
    function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* ignore */ } }
    function rand() {
      var a = new Uint8Array(24);
      crypto.getRandomValues(a);
      return Array.from(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    }
    return {
      read: function (t) { return JSON.parse(JSON.stringify(db.tables[t] || [])); },
      write: function (t, rows) { db.tables[t] = JSON.parse(JSON.stringify(rows)); save(); },
      withLock: function (fn) { return fn(); },
      now: function () { return new Date().toISOString(); },
      getSecret: function (k) { return db.secrets[k] || null; },
      setSecret: function (k, v) { db.secrets[k] = v; save(); },
      cacheGet: function (k) {
        var c = db.cache[k];
        return c && c.exp > Date.now() ? c.v : null;
      },
      cachePut: function (k, v, s) { db.cache[k] = { v: v, exp: Date.now() + s * 1000 }; save(); },
      // Not real cryptography. Only used for the local test mode.
      sha256: function (s) {
        var h = 0;
        for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
        return 'mock' + h;
      },
      randomId: rand,
      random: Math.random
    };
  }

  async function call(action, data) {
    var req = Object.assign({ action: action }, data || {});
    var res;
    if (mock) {
      await new Promise(function (r) { setTimeout(r, 500); }); // feel the real-world delay
      res = JSON.parse(JSON.stringify(window.SantaCore.handle(req, mockStore())));
    } else {
      var r = await fetch(cfg.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(req)
      });
      res = await r.json();
    }
    if (!res.ok) {
      var err = new Error(res.message || 'Something went wrong.');
      err.code = res.error;
      throw err;
    }
    return res;
  }

  window.SantaAPI = { call: call, isMock: mock };
})();
