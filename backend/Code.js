/**
 * Google Apps Script entry point.
 *
 * The website sends every request here as a POST with a JSON body like
 * { action: "participant.get", token: "..." }. All the real rules live in
 * core.js; this file connects them to the Google Sheet.
 */

function doPost(e) {
  var req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'bad_request', message: 'Bad request.' });
  }
  try {
    return json_(SantaCore.handle(req, sheetStore_()));
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server_error', message: 'The elves dropped something. Please try again.' });
  }
}

function doGet() {
  return json_({ ok: true, message: 'Secret Santa API is running.' });
}

/** Run this once from the Apps Script editor to grant permissions and create the tabs. */
function setup() {
  var store = sheetStore_();
  Object.keys(SantaCore.SCHEMA).forEach(function (name) { store.read(name); });
  var first = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Sheet1');
  if (first && first.getLastRow() === 0) SpreadsheetApp.getActiveSpreadsheet().deleteSheet(first);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function sheetStore_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var SCHEMA = SantaCore.SCHEMA;

  function sheet(name) {
    var sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      var cols = SCHEMA[name];
      sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
      sh.setFrozenRows(1);
      // Store everything as plain text so Sheets never "helpfully" turns answers into dates or numbers.
      sh.getRange(1, 1, sh.getMaxRows(), cols.length).setNumberFormat('@');
      // Keep the pairings tab out of sight so a glance at the Sheet doesn't spoil anything.
      if (name === 'Pairings') sh.hideSheet();
    }
    return sh;
  }

  // A leading = + - @ would make Sheets treat an answer as a formula. The ' prefix keeps it as text.
  function safe(v) {
    var s = v == null ? '' : String(v);
    return /^[=+\-@]/.test(s) ? "'" + s : s;
  }

  return {
    read: function (name) {
      var sh = sheet(name);
      var cols = SCHEMA[name];
      var last = sh.getLastRow();
      if (last < 2) return [];
      return sh.getRange(2, 1, last - 1, cols.length).getValues().map(function (row) {
        var o = {};
        cols.forEach(function (c, i) { o[c] = row[i] == null ? '' : String(row[i]); });
        return o;
      });
    },
    write: function (name, rows) {
      var sh = sheet(name);
      var cols = SCHEMA[name];
      var last = sh.getLastRow();
      if (last > 1) sh.getRange(2, 1, last - 1, cols.length).clearContent();
      if (!rows.length) return;
      sh.getRange(2, 1, rows.length, cols.length)
        .setNumberFormat('@')
        .setValues(rows.map(function (o) { return cols.map(function (c) { return safe(o[c]); }); }));
    },
    withLock: function (fn) {
      var lock = LockService.getScriptLock();
      lock.waitLock(20000);
      try {
        var result = fn();
        SpreadsheetApp.flush();
        return result;
      } finally {
        lock.releaseLock();
      }
    },
    now: function () { return new Date().toISOString(); },
    getSecret: function (k) { return PropertiesService.getScriptProperties().getProperty(k); },
    setSecret: function (k, v) { PropertiesService.getScriptProperties().setProperty(k, v); },
    cacheGet: function (k) { return CacheService.getScriptCache().get(k); },
    cachePut: function (k, v, s) { CacheService.getScriptCache().put(k, v, s); },
    sha256: function (s) {
      return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
        .map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); })
        .join('');
    },
    randomId: function () {
      return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    },
    random: Math.random
  };
}
