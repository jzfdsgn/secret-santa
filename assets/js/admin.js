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
  var naughty = false;     // naughty mode: pairings become editable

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
    UI.setProgress(0, 0);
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

  /** The one link everyone gets, for the group chat. */
  function signUpLink() {
    return new URL('index.html' + (API.isMock ? '?mock=1' : ''), location.href).href;
  }

  async function copyText(text, done) {
    try { await navigator.clipboard.writeText(text); FX.toast(done); }
    catch (err) { window.prompt('Copy this link:', text); }
  }

  function linkFor(p) {
    // In test mode, links keep ?mock=1 so they open the test data instead of the real Sheet.
    return new URL('index.html?t=' + encodeURIComponent(p.token) + (API.isMock ? '&mock=1' : ''), location.href).href;
  }

  function nameOf(id) {
    var p = state.participants.find(function (x) { return x.id === id; });
    return p ? p.listName : '?';
  }

  function render() {
    UI.setProgress(state.progress.submitted, state.progress.total);
    app.innerHTML = statusHTML() + peopleHTML() + exclusionsHTML() + eventFormHTML() + pairingsHTML() + dangerHTML();
    bind();
  }

  function statusHTML() {
    var ps = state.participants, d = state.draw, prog = state.progress;
    var done = ps.length;
    var html = '';
    if (d.error) html += UI.noticeHTML('cranberry', 'The draw got stuck', d.error);
    if (d.stale) {
      html += UI.noticeHTML('cranberry', 'The list changed after the draw',
        'Someone was added or removed. Once everyone has submitted, use Re-draw near the bottom of this page.');
    }
    var tone, title, sub, big = '';
    if (d.drawn) {
      tone = 'pine'; title = 'Names have been drawn!';
      sub = 'Drawn ' + UI.formatDate(d.drawnAt) + '. Everyone can see their match on their own page.';
    } else if (!ps.length) {
      tone = 'cream'; title = 'Let’s gather the elves';
      sub = 'Copy the sign-up link and drop it in the family group chat. Fill it out yourself too!';
    } else {
      tone = 'apricot'; big = done + (prog.total ? '<span>/' + prog.total + '</span>' : '');
      title = done === 1 ? 'elf is in' : 'elves are in';
      sub = prog.total
        ? 'Names get drawn automatically when ' + prog.total + ' people have signed up. Or draw now if everyone’s in early.'
        : 'When everyone’s in, draw names here. Or set a headcount below and names get drawn automatically.';
    }
    var canDraw = !d.drawn && ps.length >= 2;
    html += '<section class="block band status band-' + tone + '">' +
      (big ? '<div class="count">' + big + '</div>' : '') +
      '<h2>' + esc(title) + '</h2><p>' + esc(sub) + '</p>' +
      '<div class="row status-actions">' +
        '<button class="btn' + (ps.length ? ' secondary' : '') + '" id="copy-signup">Copy sign-up link</button>' +
        (navigator.share ? '<button class="link-btn" id="share-signup">Share…</button>' : '') +
        (canDraw ? '<span class="spacer"></span><button class="btn" id="draw-now">Draw names now</button>' : '') +
      '</div></section>';
    return html;
  }

  function peopleHTML() {
    var ps = state.participants;
    var q = search.trim().toLowerCase();
    var shown = ps.filter(function (p) { return !q || p.listName.toLowerCase().indexOf(q) >= 0; });
    var html = '<section class="block"><div class="block-head row"><h2>Participants</h2><span class="spacer"></span>' +
      (ps.length ? '<span class="count-badge">' + ps.length + '</span>' : '') + '</div>';
    if (!ps.length) html += '<p class="muted">Nobody yet. People show up here as soon as they send the form.</p>';
    if (ps.length > 6) {
      html += '<input type="search" id="search" placeholder="Search names…" value="' + esc(search) + '" aria-label="Search participants">';
    }
    html += '<ul class="people">' + shown.map(personHTML).join('') + '</ul>';
    if (ps.length) {
      html += '<p class="muted" style="margin-top:16px">“Copy link” copies that person’s private link, for when they’ve lost theirs. ' +
        'Opening it yourself would spoil their match for you.</p>';
    }
    return html + '</section>';
  }

  function personHTML(p) {
    var open = openPerson === p.id;
    var sub = 'Signed up ' + esc(UI.formatDate(p.submittedAt));
    return '<li class="person" data-id="' + esc(p.id) + '"><div class="person-row">' +
      '<div class="who"><div class="nm">' + esc(p.listName) + '</div>' +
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
      '<div class="field"><label for="ev-budget">Budget</label><input type="text" id="ev-budget" value="' + esc(ev.budget) + '" placeholder="$40"></div>' +
      '<div class="field"><label for="ev-headcount">Headcount<span class="opt">Optional</span></label>' +
        '<p class="hint">How many people are playing, you included. Names get drawn automatically once this many sign up.</p>' +
        '<input type="number" id="ev-headcount" inputmode="numeric" min="2" max="500" value="' + esc(ev.headcount) + '" placeholder="9"></div>' +
      '<div class="field"><label for="ev-note">Note to everyone</label><textarea id="ev-note" rows="1" placeholder="Wrap it fancy!">' + esc(ev.note) + '</textarea></div>' +
      '<button class="btn small">Save details</button></form>';
  }

  function pairingsHTML() {
    if (!state.draw.drawn) return '';
    var html = '<section class="block"><div class="block-head"><h2>The pairings</h2>';
    if (pairings) {
      html += '<p>' + (naughty
        ? 'Naughty mode: pick a new match for anyone. Whoever had that person takes their old match.'
        : 'Only visible until you leave or hide them.') + '</p></div>' +
        '<ul class="pairs' + (naughty ? ' naughty' : '') + '">' + pairings.map(function (x) {
          var right = naughty
            ? '<select data-giver="' + esc(x.giverId) + '" aria-label="' + esc(x.giver) + ' is Secret Santa for">' +
                state.participants.filter(function (p) { return p.id !== x.giverId; }).map(function (p) {
                  return '<option value="' + esc(p.id) + '"' + (p.id === x.receiverId ? ' selected' : '') + '>' + esc(p.listName) + '</option>';
                }).join('') + '</select>'
            : '<span>' + esc(x.receiver) + '</span>';
          return '<li><span>' + esc(x.giver) + '</span>' + icon('arrow_forward') + right + '</li>';
        }).join('') + '</ul>' +
        '<div class="row" style="margin-top:20px"><button class="btn secondary small" id="hide">Hide them again</button>' +
        '<span class="spacer"></span><button class="link-btn' + (naughty ? '' : ' danger') + '" id="naughty">' +
          (naughty ? 'Done being naughty' : 'Naughty mode…') + '</button></div>';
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

    q('copy-signup').onclick = function () { copyText(signUpLink(), 'Sign-up link copied. Paste it in the group chat!'); };
    if (q('share-signup')) q('share-signup').onclick = function () {
      navigator.share({ title: 'Secret Santa', text: 'Join our family Secret Santa!', url: signUpLink() }).catch(function () {});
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
          copyText(linkFor(p), 'Copied ' + p.listName + '’s private link');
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
            'Their answers will be deleted and their private link will stop working.' + (state.draw.drawn ? ' Since names were already drawn, you’ll need to re-draw.' : ''),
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
          budget: q('ev-budget').value, headcount: q('ev-headcount').value, note: q('ev-note').value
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
    if (q('hide')) q('hide').onclick = function () { pairings = null; naughty = false; render(); };

    if (q('naughty')) q('naughty').onclick = async function () {
      if (!naughty) {
        var ok = await UI.confirmDialog('Turn on naughty mode?',
          'You’ll be able to hand-pick who buys for whom. Anyone whose match changes sees a “Plot twist!” and a fresh scratch card.',
          'Let me be naughty');
        if (!ok) return;
      }
      naughty = !naughty; render();
    };

    app.querySelectorAll('select[data-giver]').forEach(function (sel) {
      sel.onchange = async function () {
        var giverId = sel.dataset.giver, receiverId = sel.value;
        var mine = pairings.find(function (x) { return x.giverId === giverId; });
        var theirs = pairings.find(function (x) { return x.receiverId === receiverId; });
        if (theirs && theirs.giverId === mine.receiverId) {
          // The swap would hand that person their own name. Stop before asking.
          sel.value = mine.receiverId;
          return FX.toast('That would make ' + theirs.giver + ' their own Secret Santa. Pick someone else.', 'error');
        }
        var ok = await UI.confirmDialog('Make this switch?',
          mine.giver + ' will now buy for ' + nameOf(receiverId) + '. ' +
          (theirs ? theirs.giver + ', who had ' + nameOf(receiverId) + ', will buy for ' + mine.receiver + ' instead. ' : '') +
          'Both get a “Plot twist!” next time they look.', 'Switch them');
        if (!ok) { sel.value = mine.receiverId; return; }
        try {
          var res = await act('admin.setPairing', { giverId: giverId, receiverId: receiverId });
          var fresh = await act('admin.viewPairings');
          pairings = fresh.pairings; render();
          FX.toast(res.breaksRule ? 'Switched. Heads up: this breaks a “never pair” rule.' : 'Switched! Ho ho ho.');
        } catch (err) { sel.value = mine.receiverId; }
      };
    });

    if (q('redraw')) q('redraw').onclick = async function () {
      var ok = await UI.confirmDialog('Re-draw everyone?',
        'Every match may change, including people who already started shopping. Everyone sees a “Plot twist!” note next time they open their link.',
        'Re-draw', true);
      if (!ok) return;
      try { await act('admin.draw'); pairings = null; naughty = false; render(); FX.confetti(); FX.toast('Fresh names drawn!', 'shuffle'); } catch (err) { /* toast shown */ }
    };

    q('signout').onclick = function () { saveSession(null); pairings = null; naughty = false; start(); };

    q('reset').onclick = async function () {
      var ok = await UI.confirmDialog('Start over?',
        'This deletes every participant, answer, exclusion and pairing. Everyone’s private links stop working; the sign-up link keeps working. Your passcode stays. This can’t be undone.',
        'Delete everything', true);
      if (!ok) return;
      try { await act('admin.startOver'); pairings = null; render(); FX.toast('Fresh start!', 'restart_alt'); } catch (err) { /* toast shown */ }
    };
  }

  start();
})();
