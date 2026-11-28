/**
 * Secret Santa — core logic.
 *
 * WHY this file is shared: the same rules (who can see what, how names are
 * drawn) run in two places:
 *   1. In Google Apps Script, where `store` is backed by the Google Sheet.
 *   2. In the browser "mock mode" (local testing), where `store` is backed
 *      by localStorage.
 * Keeping one copy means local testing exercises the real logic.
 *
 * A `store` must provide:
 *   read(tab) -> rows[]           write(tab, rows)
 *   withLock(fn)                  now() -> ISO string
 *   getSecret(k) / setSecret(k,v) cacheGet(k) / cachePut(k, v, seconds)
 *   sha256(str) -> hex            randomId() -> long random string
 *   random() -> 0..1
 */
var SantaCore = (function () {
  'use strict';

  // ---- Data shape -------------------------------------------------------

  var FIELDS = [
    'displayName', 'colors', 'animal', 'moviesShows', 'sportsTeam',
    'character', 'drinks', 'snacks', 'shopping', 'restaurants', 'hobbies'
  ];
  var REQUIRED = ['displayName', 'colors', 'shopping', 'restaurants', 'snacks', 'moviesShows'];
  var EVENT_FIELDS = ['budget', 'date', 'location', 'note'];
  var MAX_LEN = 1000;
  var SESSION_SECONDS = 6 * 60 * 60;

  var SCHEMA = {
    Participants: ['id', 'listName', 'token', 'submittedAt', 'updatedAt'],
    Responses: ['participantId'].concat(FIELDS),
    Exclusions: ['personA', 'personB'],
    Pairings: ['giverId', 'receiverId', 'drawId'],
    Settings: ['key', 'value'],
    Views: ['participantId', 'drawId', 'firstRevealedAt']
  };

  // ---- Small helpers ----------------------------------------------------

  function fail(code, message) {
    var e = new Error(message || code);
    e.code = code;
    return e;
  }

  function clean(v, max) {
    return String(v == null ? '' : v).trim().slice(0, max || MAX_LEN);
  }

  function find(rows, pred) {
    for (var i = 0; i < rows.length; i++) if (pred(rows[i])) return rows[i];
    return null;
  }

  function pairKey(a, b) {
    return [a, b].sort().join('|');
  }

  function getSettings(store) {
    var out = {};
    store.read('Settings').forEach(function (r) { out[r.key] = r.value; });
    return out;
  }

  function saveSettings(store, patch) {
    var s = getSettings(store);
    Object.keys(patch).forEach(function (k) { s[k] = patch[k] == null ? '' : String(patch[k]); });
    store.write('Settings', Object.keys(s).map(function (k) { return { key: k, value: s[k] }; }));
  }

  function eventOf(settings) {
    var ev = {};
    EVENT_FIELDS.forEach(function (k) { ev[k] = settings['event_' + k] || ''; });
    return ev;
  }

  function answersOf(resp, fallbackName) {
    var a = {};
    FIELDS.forEach(function (f) { a[f] = resp ? (resp[f] || '') : ''; });
    if (!a.displayName) a.displayName = fallbackName || '';
    return a;
  }

  // ---- The draw ---------------------------------------------------------

  function shuffle(arr, random) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /**
   * Shuffle everyone into ONE loop (A→B→C→…→A) so nobody draws themselves
   * and the group never splits into little separate circles. Excluded pairs
   * may not sit next to each other. Retries until a loop works.
   */
  function makeLoop(ids, exclusions, random) {
    var banned = {};
    exclusions.forEach(function (e) { banned[pairKey(e.personA, e.personB)] = true; });
    var n = ids.length;
    for (var attempt = 0; attempt < 5000; attempt++) {
      var order = shuffle(ids.slice(), random);
      var good = true;
      for (var i = 0; i < n; i++) {
        if (banned[pairKey(order[i], order[(i + 1) % n])]) { good = false; break; }
      }
      if (good) return order;
    }
    return null;
  }

  function runDraw(store) {
    var participants = store.read('Participants');
    if (participants.length < 2) throw fail('too_few', 'You need at least 2 people to draw names.');
    var missing = participants.filter(function (p) { return !p.submittedAt; });
    if (missing.length) {
      throw fail('not_everyone', 'Still waiting on ' + missing.map(function (p) { return p.listName; }).join(', ') + '.');
    }
    var ids = participants.map(function (p) { return p.id; });
    var exclusions = store.read('Exclusions').filter(function (e) {
      return ids.indexOf(e.personA) >= 0 && ids.indexOf(e.personB) >= 0;
    });
    var order = makeLoop(ids, exclusions, store.random);
    if (!order) {
      // Point at whoever has the most exclusions; that's usually the culprit.
      var counts = {};
      exclusions.forEach(function (e) {
        counts[e.personA] = (counts[e.personA] || 0) + 1;
        counts[e.personB] = (counts[e.personB] || 0) + 1;
      });
      var worst = ids.slice().sort(function (a, b) { return (counts[b] || 0) - (counts[a] || 0); })[0];
      var who = find(participants, function (p) { return p.id === worst; });
      throw fail('impossible', 'No valid draw exists with these exclusions. Try removing one around ' + (who ? who.listName : 'someone') + '.');
    }
    var drawId = store.randomId().slice(0, 12);
    var pairings = order.map(function (giver, i) {
      return { giverId: giver, receiverId: order[(i + 1) % order.length], drawId: drawId };
    });
    store.write('Pairings', pairings);
    saveSettings(store, { drawId: drawId, drawnAt: store.now(), drawError: '' });
    return drawId;
  }

  function maybeAutoDraw(store) {
    var settings = getSettings(store);
    if (settings.drawId) return; // Only the very first draw is automatic.
    var participants = store.read('Participants');
    if (participants.length < 2) return;
    if (!participants.every(function (p) { return p.submittedAt; })) return;
    try {
      runDraw(store);
    } catch (e) {
      if (!e.code) throw e;
      saveSettings(store, { drawError: e.message });
    }
  }

  // ---- Participant actions ----------------------------------------------

  function byToken(store, token) {
    if (!token || typeof token !== 'string') throw fail('bad_link', 'That link is missing its magic code.');
    var p = find(store.read('Participants'), function (r) { return r.token === token; });
    if (!p) throw fail('bad_link', "We couldn't find that link.");
    return p;
  }

  function participantView(store, p) {
    var participants = store.read('Participants');
    var responses = store.read('Responses');
    var settings = getSettings(store);
    var mine = find(responses, function (r) { return r.participantId === p.id; });
    var view = {
      listName: p.listName,
      me: mine ? answersOf(mine, p.listName) : null,
      event: eventOf(settings),
      progress: {
        submitted: participants.filter(function (x) { return x.submittedAt; }).length,
        total: participants.length
      }
    };

    if (!p.submittedAt) { view.stage = 'form'; return view; }
    if (!settings.drawId) { view.stage = 'waiting'; return view; }

    var pairing = find(store.read('Pairings'), function (x) {
      return x.giverId === p.id && x.drawId === settings.drawId;
    });
    var receiver = pairing && find(participants, function (x) { return x.id === pairing.receiverId; });
    if (!receiver) {
      // Joined after the draw, or their match left. Waiting on a re-draw.
      view.stage = 'waiting';
      view.reshuffling = true;
      return view;
    }

    var theirs = find(responses, function (r) { return r.participantId === receiver.id; });
    var views = store.read('Views').filter(function (v) { return v.participantId === p.id; });
    var seenThisDraw = views.some(function (v) { return v.drawId === settings.drawId; });
    view.stage = 'matched';
    view.match = answersOf(theirs, receiver.listName);
    view.firstView = !seenThisDraw;
    view.plotTwist = !seenThisDraw && views.length > 0;
    return view;
  }

  var participantActions = {
    'participant.get': function (req, store) {
      return participantView(store, byToken(store, req.token));
    },

    'participant.submit': function (req, store) {
      var p = byToken(store, req.token);
      var input = req.answers || {};
      var answers = {};
      FIELDS.forEach(function (f) { answers[f] = clean(input[f], f === 'displayName' ? 60 : MAX_LEN); });
      var missing = REQUIRED.filter(function (f) { return !answers[f]; });
      if (missing.length) throw fail('missing_fields', 'Please fill in: ' + missing.join(', '));

      var responses = store.read('Responses').filter(function (r) { return r.participantId !== p.id; });
      answers.participantId = p.id;
      responses.push(answers);
      store.write('Responses', responses);

      var now = store.now();
      var participants = store.read('Participants').map(function (r) {
        if (r.id !== p.id) return r;
        r.submittedAt = r.submittedAt || now;
        r.updatedAt = now;
        return r;
      });
      store.write('Participants', participants);

      maybeAutoDraw(store);
      return participantView(store, byToken(store, req.token));
    },

    'participant.revealed': function (req, store) {
      var p = byToken(store, req.token);
      var drawId = getSettings(store).drawId;
      if (!drawId) return {};
      var views = store.read('Views');
      if (!find(views, function (v) { return v.participantId === p.id && v.drawId === drawId; })) {
        views.push({ participantId: p.id, drawId: drawId, firstRevealedAt: store.now() });
        store.write('Views', views);
      }
      return {};
    }
  };

  // ---- Admin actions ----------------------------------------------------

  function hashPass(store, pass) {
    var salt = store.getSecret('passSalt');
    return store.sha256(salt + ':' + pass);
  }

  function requireAdmin(store, session) {
    if (!session || !store.cacheGet('session:' + session)) {
      throw fail('not_signed_in', 'Please sign in again.');
    }
  }

  function adminState(store) {
    var participants = store.read('Participants');
    var responses = store.read('Responses');
    var settings = getSettings(store);
    var pairings = store.read('Pairings').filter(function (x) { return x.drawId === settings.drawId; });
    var ids = participants.map(function (p) { return p.id; });

    // Pairings are "stale" if the list changed after the draw.
    var stale = !!settings.drawId && (
      participants.some(function (p) { return !find(pairings, function (x) { return x.giverId === p.id; }); }) ||
      pairings.some(function (x) { return ids.indexOf(x.giverId) < 0 || ids.indexOf(x.receiverId) < 0; })
    );

    return {
      participants: participants.map(function (p) {
        var r = find(responses, function (x) { return x.participantId === p.id; });
        return {
          id: p.id, listName: p.listName, token: p.token,
          submittedAt: p.submittedAt, updatedAt: p.updatedAt,
          answers: r ? answersOf(r, p.listName) : null
        };
      }),
      exclusions: store.read('Exclusions'),
      event: eventOf(settings),
      draw: {
        drawn: !!settings.drawId,
        drawnAt: settings.drawnAt || '',
        error: settings.drawId ? '' : (settings.drawError || ''),
        stale: stale
      }
    };
  }

  // Wrap an admin action so it checks the session and returns fresh state.
  function admin(fn) {
    return function (req, store) {
      requireAdmin(store, req.session);
      var extra = fn(req, store) || {};
      var state = adminState(store);
      Object.keys(extra).forEach(function (k) { state[k] = extra[k]; });
      return state;
    };
  }

  var adminActions = {
    'admin.status': function (req, store) {
      return { needsPasscode: !store.getSecret('passHash') };
    },

    'admin.setPasscode': function (req, store) {
      if (store.getSecret('passHash')) throw fail('already_set', 'A passcode is already set.');
      var pass = String(req.passcode || '');
      if (pass.length < 6) throw fail('weak_passcode', 'Use at least 6 characters.');
      store.setSecret('passSalt', store.randomId());
      store.setSecret('passHash', hashPass(store, pass));
      var session = store.randomId();
      store.cachePut('session:' + session, '1', SESSION_SECONDS);
      return { session: session };
    },

    'admin.login': function (req, store) {
      var fails = Number(store.cacheGet('loginFails') || 0);
      if (fails >= 10) throw fail('slow_down', 'Too many tries. Wait 10 minutes and try again.');
      if (!store.getSecret('passHash')) throw fail('no_passcode', 'No passcode set yet.');
      if (hashPass(store, String(req.passcode || '')) !== store.getSecret('passHash')) {
        store.cachePut('loginFails', String(fails + 1), 600);
        throw fail('wrong_passcode', "That passcode doesn't match.");
      }
      var session = store.randomId();
      store.cachePut('session:' + session, '1', SESSION_SECONDS);
      return { session: session };
    },

    'admin.state': admin(function () {}),

    'admin.addParticipants': admin(function (req, store) {
      var participants = store.read('Participants');
      var existing = participants.map(function (p) { return p.listName.toLowerCase(); });
      (req.names || []).map(function (n) { return clean(n, 60); }).filter(Boolean).forEach(function (name) {
        if (existing.indexOf(name.toLowerCase()) >= 0) return;
        existing.push(name.toLowerCase());
        participants.push({
          id: store.randomId().slice(0, 10), listName: name, token: store.randomId(),
          submittedAt: '', updatedAt: ''
        });
      });
      store.write('Participants', participants);
    }),

    'admin.renameParticipant': admin(function (req, store) {
      var name = clean(req.name, 60);
      if (!name) throw fail('missing_name', 'Name can’t be empty.');
      store.write('Participants', store.read('Participants').map(function (p) {
        if (p.id === req.id) p.listName = name;
        return p;
      }));
    }),

    'admin.removeParticipant': admin(function (req, store) {
      var id = req.id;
      var keep = function (key) { return function (r) { return r[key] !== id; }; };
      store.write('Participants', store.read('Participants').filter(keep('id')));
      store.write('Responses', store.read('Responses').filter(keep('participantId')));
      store.write('Views', store.read('Views').filter(keep('participantId')));
      store.write('Exclusions', store.read('Exclusions').filter(function (e) {
        return e.personA !== id && e.personB !== id;
      }));
      // Pairings are left alone. The admin page flags them as stale until a re-draw.
      // Removing the last holdout might complete the list.
      maybeAutoDraw(store);
    }),

    'admin.saveExclusions': admin(function (req, store) {
      var ids = store.read('Participants').map(function (p) { return p.id; });
      var seen = {};
      var rows = [];
      (req.pairs || []).forEach(function (pair) {
        var a = pair && pair[0], b = pair && pair[1];
        if (!a || !b || a === b || ids.indexOf(a) < 0 || ids.indexOf(b) < 0) return;
        var k = pairKey(a, b);
        if (seen[k]) return;
        seen[k] = true;
        rows.push({ personA: a, personB: b });
      });
      store.write('Exclusions', rows);
      // A fixed exclusion might unblock an automatic draw that failed.
      maybeAutoDraw(store);
    }),

    'admin.saveEvent': admin(function (req, store) {
      var ev = req.event || {};
      var patch = {};
      EVENT_FIELDS.forEach(function (k) { patch['event_' + k] = clean(ev[k], 500); });
      saveSettings(store, patch);
    }),

    'admin.viewPairings': admin(function (req, store) {
      var participants = store.read('Participants');
      var drawId = getSettings(store).drawId;
      var name = function (id) {
        var p = find(participants, function (x) { return x.id === id; });
        return p ? p.listName : '(removed)';
      };
      return {
        pairings: store.read('Pairings')
          .filter(function (x) { return x.drawId === drawId; })
          .map(function (x) { return { giver: name(x.giverId), receiver: name(x.receiverId) }; })
      };
    }),

    'admin.draw': admin(function (req, store) {
      runDraw(store);
    }),

    'admin.startOver': admin(function (req, store) {
      ['Participants', 'Responses', 'Exclusions', 'Pairings', 'Views', 'Settings'].forEach(function (t) {
        store.write(t, []);
      });
    })
  };

  // ---- Entry point ------------------------------------------------------

  var ACTIONS = {};
  [participantActions, adminActions].forEach(function (group) {
    Object.keys(group).forEach(function (k) { ACTIONS[k] = group[k]; });
  });

  function handle(req, store) {
    var fn = req && ACTIONS[req.action];
    if (!fn) return { ok: false, error: 'unknown_action', message: 'Unknown action.' };
    try {
      var result = store.withLock(function () { return fn(req, store); }) || {};
      result.ok = true;
      return result;
    } catch (e) {
      if (e && e.code) return { ok: false, error: e.code, message: e.message };
      throw e;
    }
  }

  return { handle: handle, SCHEMA: SCHEMA, FIELDS: FIELDS, REQUIRED: REQUIRED, makeLoop: makeLoop };
})();
