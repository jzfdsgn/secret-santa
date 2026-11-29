/**
 * Organizer page ("Santa HQ").
 * You can see who has submitted and what they wrote, but never who drew whom,
 * unless you choose to peek.
 */
(function () {
  var UI = window.SantaUI, FX = window.SantaFX, API = window.SantaAPI;
  var esc = UI.esc, icon = UI.icon;
  var app = document.getElementById('app');
  var SESSION_KEY = 'santa-admin-session';

  var session = null;
  try { session = sessionStorage.getItem(SESSION_KEY); } catch (e) { /* private mode */ }
  var state = null;
  var pairings = null;     // only filled after a confirmed peek; never saved
  var search = '';
  var openPerson = null;

  FX.snowfall(document.getElementById('sky'));
  if (API.isMock) document.body.insertAdjacentHTML('beforeend', '<div class="mock-flag">Test mode</div>');

  function saveSession(s) {
    session = s;
    try { if (s) sessionStorage.setItem(SESSION_KEY, s); else sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
  }

  /** Call an admin action. Signed-out errors send you back to the sign-in screen. */
  async function act(action, data) {
    try {
      var res = await API.call(action, Object.assign({ session: session }, data || {}));
      if (res.participants) state = res;
      return res;
    } catch (e) {
      if (e.code === 'not_signed_in') { saveSession(null); start(); }
      else FX.toast(e.message, 'error');
      throw e;
    }
  }

  async function start() {
    app.innerHTML = UI.loadingHTML(UI.loadingLine());
    if (session) {
      try { await act('admin.state'); render(); return; } catch (e) { if (session) return; }
    }
    try {
      var s = await API.call('admin.status');
      renderGate(s.needsPasscode);
    } catch (e) {
      app.innerHTML = '<section class="block"><p class="lead">' + esc(e.message) + '</p></section>';
    }
  }

  // ---- Sign in / create passcode -----------------------------------------

  function renderGate(isNew) {
    app.innerHTML =
      '<form class="block gate" id="gate">' +
        '<div class="block-head"><h2>' + (isNew ? 'Create your passcode' : 'Welcome back, Santa') + '</h2>' +
        '<p>' + (isNew
          ? 'First time here! Pick a passcode only you know. You’ll use it to get back into Santa HQ.'
          : 'Enter your passcode to open Santa HQ.') + '</p></div>' +
        '<div class="field"><label for="pass">Passcode</label>' +
          '<input type="password" id="pass" autocomplete="' + (isNew ? 'new-password' : 'current-password') + '" minlength="6" required></div>' +
        (isNew ? '<div class="field"><label for="pass2">Type it again</label><input type="password" id="pass2" autocomplete="new-password" required></div>' : '') +
        '<button class="btn block big" id="go">' + (isNew ? 'Set passcode' : 'Open Santa HQ') + '</button>' +
      '</form>';
    var form = document.getElementById('gate');
    document.getElementById('pass').focus();
    form.onsubmit = async function (e) {
      e.preventDefault();
      var pass = document.getElementById('pass').value;
      if (isNew) {
        if (pass.length < 6) return FX.toast('Use at least 6 characters.', 'error');
        if (pass !== document.getElementById('pass2').value) return FX.toast('Those passcodes don’t match.', 'error');
      }
      var btn = document.getElementById('go');
      btn.disabled = true;
      try {
        var res = await API.call(isNew ? 'admin.setPasscode' : 'admin.login', { passcode: pass });
        saveSession(res.session);
        await act('admin.state');
        render();
      } catch (err) {
        btn.disabled = false;
        FX.toast(err.message, 'error');
      }
    };
  }

  // ---- Dashboard -----------------------------------------------------------

  function linkFor(p) {
    // In test mode, links keep ?mock=1 so they open the test data instead of the real Sheet.
    return new URL('index.html?t=' + encodeURIComponent(p.token) + (API.isMock ? '&mock=1' : ''), location.href).href;
  }

  function nameOf(id) {
    var p = state.participants.find(function (x) { return x.id === id; });
    return p ? p.listName : '?';
  }

  function render() {
    app.innerHTML = statusHTML() + peopleHTML() + exclusionsHTML() + eventFormHTML() + pairingsHTML() + dangerHTML();
    bind();
  }

  function statusHTML() {
    var ps = state.participants, d = state.draw;
    var done = ps.filter(function (p) { return p.submittedAt; }).length;
    var waiting = ps.filter(function (p) { return !p.submittedAt; });
    var html = '';
    if (d.error) html += UI.noticeHTML('cranberry', 'The draw got stuck', d.error);
    if (d.stale) {
      html += UI.noticeHTML('cranberry', 'The list changed after the draw',
        'Someone was added or removed. Once everyone has submitted, use Re-draw near the bottom of this page.');
    }
    var tone, title, sub, big = '';
    if (!ps.length) {
      tone = 'cream'; title = 'Let’s gather the elves'; sub = 'Add everyone below, including yourself. Then send each person their link.';
    } else if (d.drawn) {
      tone = 'pine'; title = 'Names have been drawn!';
      sub = 'Drawn ' + UI.formatDate(d.drawnAt) + '. Everyone can see their match on their link.';
    } else if (waiting.length) {
      tone = 'apricot'; big = done + '<small>/' + ps.length + '</small>'; title = 'elves are in';
      sub = 'Waiting on ' + waiting.map(function (p) { return p.listName; }).join(', ') + '. Names get drawn automatically when the last one submits.';
    } else {
      tone = 'pine'; title = 'Everyone’s in!'; sub = 'Names will be drawn automatically, or you can draw now.';
    }
    var canDraw = !d.drawn && ps.length >= 2 && !waiting.length;
    html += '<section class="block band status band-' + tone + '">' +
      (big ? '<div class="count">' + big + '</div>' : '') +
      '<h2>' + esc(title) + '</h2><p>' + esc(sub) + '</p>' +
      (ps.length && !d.drawn ? '<div class="progress"><span style="width:' + Math.max(4, Math.round(done / ps.length * 100)) + '%"></span></div>' : '') +
      (canDraw ? '<button class="btn secondary" id="draw-now">Draw names now</button>' : '') +
      '</section>';
    return html;
  }

  function peopleHTML() {
    var ps = state.participants;
    var q = search.trim().toLowerCase();
    var shown = ps.filter(function (p) { return !q || p.listName.toLowerCase().indexOf(q) >= 0; });
    var html = '<section class="block"><div class="block-head row"><h2>Participants</h2><span class="spacer"></span>' +
      (ps.length ? '<span class="count-badge">' + ps.length + '</span>' : '') + '</div>' +
      '<form id="add" class="field add-form"><label for="names">Add people</label>' +
      '<p class="hint">One name per line. Paste the whole family at once if you like.</p>' +
      '<textarea id="names" rows="3" placeholder="Grandma June&#10;Uncle Ray&#10;…" style="min-height:96px"></textarea>' +
      '<button class="btn small">Add to the list</button></form>';
    if (ps.length > 6) {
      html += '<input type="search" id="search" placeholder="Search names…" value="' + esc(search) + '" aria-label="Search participants">';
    }
    html += '<ul class="people">' + shown.map(personHTML).join('') + '</ul>';
    if (ps.length) {
      html += '<p class="muted" style="margin-top:16px">Each link is personal. Send it only to that person. ' +
        'Opening someone else’s link would spoil their match for you.</p>';
    }
    return html + '</section>';
  }

  function personHTML(p) {
    var open = openPerson === p.id;
    var sub = p.submittedAt ? '<b>In</b> · ' + esc(UI.formatDate(p.submittedAt)) : 'Waiting';
    if (p.answers && p.answers.displayName && p.answers.displayName !== p.listName) sub += ' · goes by “' + esc(p.answers.displayName) + '”';
    return '<li class="person" data-id="' + esc(p.id) + '"><div class="person-row">' +
      '<div class="who"><div class="nm"><span class="dot' + (p.submittedAt ? ' in' : '') + '"></span>' + esc(p.listName) + '</div>' +
      '<div class="sub">' + sub + '</div></div>' +
      '<button class="btn secondary small" data-act="copy" aria-label="Copy ' + esc(p.listName) + '’s link">Copy link</button>' +
      '<button class="icon-btn" data-act="toggle" aria-expanded="' + open + '" aria-label="More for ' + esc(p.listName) + '">' + icon(open ? 'close' : 'more_horiz') + '</button>' +
      '</div>' + (open ? personDetailHTML(p) : '') + '</li>';
  }

  function personDetailHTML(p) {
    return '<div class="detail">' +
      '<div class="row"><input type="text" value="' + esc(p.listName) + '" data-rename aria-label="Name" style="flex:1;min-width:160px">' +
      '<button class="btn secondary small" data-act="rename">Rename</button></div>' +
      (p.answers ? UI.answersHTML(p.answers, { thin: true }) : '<p class="muted">No answers yet.</p>') +
      '<div class="row" style="margin-top:12px">' +
        (navigator.share ? '<button class="link-btn" data-act="share">Share link…</button>' : '') +
        '<span class="spacer"></span><button class="link-btn danger" data-act="remove">Remove ' + esc(p.listName) + '</button></div>' +
      '</div>';
  }

  function exclusionsHTML() {
    var ps = state.participants;
    if (ps.length < 2) return '';
    var opts = ps.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.listName) + '</option>'; }).join('');
    return '<section class="block"><div class="block-head"><h2>Never pair these</h2>' +
      '<p>Couples or housemates who shouldn’t draw each other (in either direction).</p></div>' +
      '<form id="excl" class="excl-add">' +
        '<select id="exA" aria-label="First person"><option value="">Someone…</option>' + opts + '</select>' +
        '<span class="amp">&amp;</span>' +
        '<select id="exB" aria-label="Second person"><option value="">Someone…</option>' + opts + '</select>' +
        '<button class="btn small">Add pair</button>' +
      '</form>' +
      (state.exclusions.length ? '<ul class="pairs">' + state.exclusions.map(function (e, i) {
        return '<li><span>' + esc(nameOf(e.personA)) + '</span><span class="between">&amp;</span><span>' + esc(nameOf(e.personB)) + '</span>' +
          '<span class="spacer"></span><button class="icon-btn" data-excl="' + i + '" aria-label="Remove pair">' + icon('close') + '</button></li>';
      }).join('') + '</ul>' : '') + '</section>';
  }

  function eventFormHTML() {
    var ev = state.event;
    return '<form class="block band band-cream" id="event"><div class="block-head"><h2>Gift exchange details</h2>' +
      '<p>Shown on everyone’s page.</p></div>' +
      '<div class="grid-2">' +
        '<div class="field"><label for="ev-budget">Budget</label><input type="text" id="ev-budget" value="' + esc(ev.budget) + '" placeholder="$40"></div>' +
        '<div class="field"><label for="ev-date">Exchange date</label><input type="date" id="ev-date" value="' + esc(ev.date) + '"></div>' +
      '</div>' +
      '<div class="field"><label for="ev-location">Where</label><input type="text" id="ev-location" value="' + esc(ev.location) + '" placeholder="Grandma’s house"></div>' +
      '<div class="field"><label for="ev-note">Note to everyone</label><textarea id="ev-note" rows="1" placeholder="Wrap it fancy!">' + esc(ev.note) + '</textarea></div>' +
      '<button class="btn small">Save details</button></form>';
  }

  function pairingsHTML() {
    if (!state.draw.drawn) return '';
    var html = '<section class="block"><div class="block-head"><h2>The pairings</h2>';
    if (pairings) {
      html += '<p>Only visible until you leave or hide them.</p></div>' +
        '<ul class="pairs">' + pairings.map(function (x) {
          return '<li><span>' + esc(x.giver) + '</span>' + icon('arrow_forward') + '<span>' + esc(x.receiver) + '</span></li>';
        }).join('') + '</ul>' +
        '<div class="row" style="margin-top:20px"><button class="btn secondary small" id="hide">Hide them again</button></div>';
    } else {
      html += '<p>Hidden so you can be surprised too. Only peek if you really need to fix something.</p></div>' +
        '<button class="btn secondary small" id="peek">Peek at pairings…</button>';
    }
    html += '<div class="subsection"><h3>Re-draw names</h3><p class="muted">For when someone drops out or joins late. Everyone gets a new match and sees a “Plot twist!” note.</p>' +
      '<button class="btn danger small" id="redraw">Re-draw everyone…</button></div></section>';
    return html;
  }

  function dangerHTML() {
    return '<section class="block"><div class="row"><button class="link-btn" id="signout">Sign out</button>' +
      '<span class="spacer"></span><button class="link-btn danger" id="reset">Start over…</button></div></section>';
  }

  // ---- Interactions --------------------------------------------------------

  function busy(btn, on) { if (btn) btn.disabled = on; }

  function bind() {
    var q = function (s) { return document.getElementById(s); };

    if (q('draw-now')) q('draw-now').onclick = async function () {
      busy(this, true);
      try { await act('admin.draw'); render(); FX.confetti(); FX.toast('Names drawn! Everyone can peek now.', 'auto_awesome'); }
      catch (e) { busy(this, false); }
    };

    q('add').onsubmit = async function (e) {
      e.preventDefault();
      var names = q('names').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
      if (!names.length) return;
      var btn = this.querySelector('button'); busy(btn, true);
      try { await act('admin.addParticipants', { names: names }); render(); FX.toast('Added ' + names.length + (names.length === 1 ? ' person' : ' people'), 'person_add'); }
      catch (err) { busy(btn, false); }
    };

    if (q('search')) q('search').oninput = function () {
      search = this.value;
      var pos = this.selectionStart;
      render();
      var s = q('search'); s.focus(); s.setSelectionRange(pos, pos);
    };

    app.querySelectorAll('.person').forEach(function (li) {
      var id = li.dataset.id;
      var p = state.participants.find(function (x) { return x.id === id; });
      li.addEventListener('click', async function (e) {
        var b = e.target.closest('[data-act]');
        if (!b) return;
        var a = b.dataset.act;
        if (a === 'copy') {
          try { await navigator.clipboard.writeText(linkFor(p)); FX.toast('Copied ' + p.listName + '’s link', 'content_copy'); }
          catch (err) { window.prompt('Copy this link:', linkFor(p)); }
        } else if (a === 'share') {
          navigator.share({ title: 'Secret Santa', text: 'Your Secret Santa link (just for you!)', url: linkFor(p) }).catch(function () {});
        } else if (a === 'toggle') {
          openPerson = openPerson === id ? null : id; render();
        } else if (a === 'rename') {
          var name = li.querySelector('[data-rename]').value.trim();
          if (!name) return;
          busy(b, true);
          try { await act('admin.renameParticipant', { id: id, name: name }); render(); FX.toast('Renamed', 'edit'); } catch (err) { busy(b, false); }
        } else if (a === 'remove') {
          var ok = await UI.confirmDialog('Remove ' + p.listName + '?',
            'Their answers will be deleted and their link will stop working.' + (state.draw.drawn ? ' Since names were already drawn, you’ll need to re-draw.' : ''),
            'Remove', true);
          if (!ok) return;
          try { await act('admin.removeParticipant', { id: id }); openPerson = null; render(); FX.toast('Removed ' + p.listName, 'person_remove'); } catch (err) { /* toast shown */ }
        }
      });
    });

    if (q('excl')) {
      q('excl').onsubmit = async function (e) {
        e.preventDefault();
        var a = q('exA').value, b = q('exB').value;
        if (!a || !b) return FX.toast('Pick two people', 'error');
        if (a === b) return FX.toast('Pick two different people', 'error');
        var pairs = state.exclusions.map(function (x) { return [x.personA, x.personB]; }).concat([[a, b]]);
        try { await act('admin.saveExclusions', { pairs: pairs }); render(); FX.toast('Pair added', 'do_not_disturb_on'); } catch (err) { /* toast shown */ }
      };
      app.querySelectorAll('[data-excl]').forEach(function (btn) {
        btn.onclick = async function () {
          var i = +btn.dataset.excl;
          var pairs = state.exclusions.filter(function (_, j) { return j !== i; }).map(function (x) { return [x.personA, x.personB]; });
          try { await act('admin.saveExclusions', { pairs: pairs }); render(); } catch (err) { /* toast shown */ }
        };
      });
    }

    q('event').onsubmit = async function (e) {
      e.preventDefault();
      var btn = this.querySelector('button'); busy(btn, true);
      try {
        await act('admin.saveEvent', { event: {
          budget: q('ev-budget').value, date: q('ev-date').value, location: q('ev-location').value, note: q('ev-note').value
        } });
        render(); FX.toast('Details saved', 'save');
      } catch (err) { busy(btn, false); }
    };

    if (q('peek')) q('peek').onclick = async function () {
      var ok = await UI.confirmDialog('Peek at the pairings?',
        'This will spoil the surprise of who drew you. Only do this if you need to fix something.', 'Yes, show me');
      if (!ok) return;
      try { var res = await act('admin.viewPairings'); pairings = res.pairings; render(); } catch (err) { /* toast shown */ }
    };
    if (q('hide')) q('hide').onclick = function () { pairings = null; render(); };

    if (q('redraw')) q('redraw').onclick = async function () {
      var ok = await UI.confirmDialog('Re-draw everyone?',
        'Every match may change, including people who already started shopping. Everyone sees a “Plot twist!” note next time they open their link.',
        'Re-draw', true);
      if (!ok) return;
      try { await act('admin.draw'); pairings = null; render(); FX.confetti(); FX.toast('Fresh names drawn!', 'shuffle'); } catch (err) { /* toast shown */ }
    };

    q('signout').onclick = function () { saveSession(null); pairings = null; start(); };

    q('reset').onclick = async function () {
      var ok = await UI.confirmDialog('Start over?',
        'This deletes every participant, answer, exclusion and pairing. Everyone’s links stop working. Your passcode stays. This can’t be undone.',
        'Delete everything', true);
      if (!ok) return;
      try { await act('admin.startOver'); pairings = null; render(); FX.toast('Fresh start!', 'restart_alt'); } catch (err) { /* toast shown */ }
    };
  }

  start();
})();
