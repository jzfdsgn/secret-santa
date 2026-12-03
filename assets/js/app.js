/**
 * Participant page. Everyone opens the same shared link and fills out the form.
 * Sending it creates their spot and a private code (token). This device
 * remembers the code, and the page shows a private link (?t=…) for other devices.
 * From then on the page moves through: waiting → matched (the reveal).
 */
(function () {
  var UI = window.SantaUI, FX = window.SantaFX, API = window.SantaAPI;
  var esc = UI.esc, icon = UI.icon;

  // Forgive a stray second "?" (e.g. "?t=abc?mock=1") by cutting the code off there.
  var urlToken = (new URLSearchParams(location.search).get('t') || '').split('?')[0].trim();
  // Test mode keeps its own memory so it never mixes with the real one.
  var MEMORY = 'santa-me' + (API.isMock ? '-test' : '');
  var token = urlToken || remembered();
  if (urlToken) remember(urlToken);

  function remembered() { try { return localStorage.getItem(MEMORY) || ''; } catch (e) { return ''; } }
  function remember(t) { try { if (t) localStorage.setItem(MEMORY, t); else localStorage.removeItem(MEMORY); } catch (e) { /* private mode */ } }

  /** This person's private link (keeps test mode on in test mode). */
  function privateLink() {
    return new URL('index.html?t=' + encodeURIComponent(token) + (API.isMock ? '&mock=1' : ''), location.href).href;
  }
  function signUpLink() {
    return new URL('index.html' + (API.isMock ? '?mock=1' : ''), location.href).href;
  }
  var app = document.getElementById('app');
  var titleEl = document.getElementById('title');
  var ledeEl = document.getElementById('lede');
  var skyActions = document.getElementById('sky-actions');

  var view = null;     // latest data from the server
  var editing = false; // showing the form to edit answers

  FX.snowfall(document.getElementById('sky'));
  if (API.isMock) document.body.insertAdjacentHTML('beforeend', '<div class="mock-flag">Test mode</div>');

  function setHeader(title, lede) {
    titleEl.textContent = title;
    ledeEl.textContent = lede || '';
    skyActions.innerHTML = '';
    document.title = title + ' · Secret Santa';
  }

  function firstName(v) {
    var n = (v.me && v.me.displayName) || v.listName || '';
    return n.split(/\s+/)[0];
  }

  async function load() {
    app.innerHTML = UI.loadingHTML(UI.loadingLine());
    try {
      if (token) {
        try {
          view = await API.call('participant.get', { token: token });
        } catch (e) {
          // A remembered code that no longer works (removed, or a fresh year): start fresh.
          if (e.code !== 'bad_link' || urlToken) throw e;
          remember(''); token = '';
        }
      }
      if (!token) view = await API.call('participant.welcome');
      render();
    } catch (e) {
      renderError(e);
    }
  }

  function renderError(e) {
    if (e.code === 'bad_link') {
      setHeader('This sleigh took a wrong turn', '');
      app.innerHTML = '<section class="block"><p class="lead">' + esc(e.message) + ' Double-check the link, or ask the organizer for yours.</p>' +
        '<p style="margin-top:24px"><a class="btn" href="' + esc(signUpLink()) + '">Go to sign-up</a></p></section>';
    } else {
      setHeader('Uh oh, a snow delay', '');
      app.innerHTML = '<section class="block"><p class="lead">' + esc(e.message || 'Something went wrong.') +
        '</p><p style="margin-top:24px"><button class="btn" id="retry">Try again</button></p></section>';
      document.getElementById('retry').onclick = load;
    }
  }

  function render() {
    UI.setProgress(view.progress.submitted, view.progress.total);
    // Once names are drawn the header steps aside: the green reveal takes the whole screen.
    document.body.classList.toggle('no-sky', !!token && !editing && view.stage === 'matched');
    if (!token || editing) return renderForm();
    if (view.stage === 'waiting') return renderWaiting();
    return renderMatched();
  }

  // ---- Form ----------------------------------------------------------------

  function renderForm() {
    var isEdit = !!token;
    var values = view.me || {};
    if (isEdit) setHeader('Update your list', 'Your Secret Santa always sees your latest answers.');
    // After the draw, a late joiner still needs to know where they stand.
    else if (view.drawn) setHeader('Secret Santa is about to go down', 'Names were already drawn, but there’s still room. Fill this out and the organizer will squeeze you in.');
    else setHeader('Secret Santa is about to go down');

    var html = '<form id="form" novalidate>';
    var open = false;
    window.SANTA_FIELDS.forEach(function (f) {
      if (f.section) {
        if (open) html += '</div>';
        // The optional "bonus" section sits on a cream band to set it apart.
        html += '<div class="form-section' + (f.note ? ' band band-cream' : '') + '"><header>' +
          '<h2>' + esc(f.section) + '</h2>' + (f.note ? '<p>' + esc(f.note) + '</p>' : '') + '</header>';
        open = true;
        return;
      }
      var id = 'f-' + f.key;
      var input = f.short
        ? '<input type="text" id="' + id + '" name="' + f.key + '" maxlength="' + (f.key === 'displayName' ? 60 : 1000) + '"' +
          (f.key === 'displayName' ? ' autocomplete="nickname"' : ' autocomplete="off"') +
          ' placeholder="' + esc(f.placeholder || '') + '" value="' + esc(values[f.key] || '') + '">'
        : '<textarea id="' + id + '" name="' + f.key + '" maxlength="1000" rows="1" placeholder="' + esc(f.placeholder || '') + '">' +
          esc(values[f.key] || '') + '</textarea>';
      html += '<div class="field" data-key="' + f.key + '">' +
        '<label for="' + id + '">' + esc(f.label) + (f.required ? '' : '<span class="opt">Optional</span>') + '</label>' +
        (f.hint ? '<p class="hint">' + esc(f.hint) + '</p>' : '') + input +
        '<div class="error" id="' + id + '-err">Your Santa needs this one!</div></div>';
    });
    if (open) html += '</div>';
    html += '<div class="form-actions">' +
      '<button type="submit" class="btn big" style="flex:1" id="send">' +
      (isEdit ? 'Save changes' : 'Send it' + icon('arrow_forward')) + '</button>' +
      (isEdit ? '<button type="button" class="link-btn" id="cancel">Cancel</button>' : '') +
      '</div></form>';
    if (!isEdit) html = UI.eventHTML(view.event) + html;

    app.innerHTML = html;
    var form = document.getElementById('form');
    form.addEventListener('input', function (e) {
      var field = e.target.closest('.field');
      if (field && e.target.value.trim()) field.classList.remove('invalid');
    });
    form.addEventListener('submit', submit);
    autogrow(form);
    var cancel = document.getElementById('cancel');
    if (cancel) cancel.onclick = function () { editing = false; render(); window.scrollTo(0, 0); };
    if (!isEdit) form.elements.displayName.addEventListener('input', function () {
      document.getElementById('f-displayName-err').textContent = 'Your Santa needs this one!';
    });
  }

  /** Let textareas grow with their text (some browsers can't do this in CSS yet). */
  function autogrow(root) {
    if (CSS.supports && CSS.supports('field-sizing', 'content')) return;
    root.querySelectorAll('textarea').forEach(function (t) {
      var fit = function () { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
      t.addEventListener('input', fit);
      fit();
    });
  }

  async function submit(e) {
    e.preventDefault();
    var form = e.target;
    var answers = {};
    var firstBad = null;
    window.SANTA_FIELDS.forEach(function (f) {
      if (!f.key) return;
      var el = form.elements[f.key];
      answers[f.key] = el.value.trim();
      var field = el.closest('.field');
      var bad = !!f.required && !answers[f.key];
      field.classList.toggle('invalid', bad);
      el.setAttribute('aria-invalid', bad ? 'true' : 'false');
      if (bad) el.setAttribute('aria-describedby', el.id + '-err'); else el.removeAttribute('aria-describedby');
      if (bad && !firstBad) firstBad = el;
    });
    if (firstBad) { firstBad.focus(); firstBad.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }

    var btn = document.getElementById('send');
    var wasEdit = !!token;
    btn.disabled = true;
    btn.textContent = wasEdit ? 'Saving…' : 'Sending…';
    try {
      if (wasEdit) {
        view = await API.call('participant.submit', { token: token, answers: answers });
      } else {
        view = await API.call('participant.join', { answers: answers });
        token = view.token;
        remember(token);
        // Put the private code in the address bar so bookmarking this page just works.
        history.replaceState(null, '', privateLink());
      }
      editing = false;
      window.scrollTo(0, 0);
      if (wasEdit) {
        render();
        FX.toast('Saved! Your Santa will see the update.');
      } else if (view.stage === 'matched') {
        await FX.celebrate(null, "You're the last elf in!", 'Everyone has checked in, so names have been drawn. Time to find out who you got…', 3400);
        render();
      } else {
        await FX.celebrate(null, 'Your list is off to the North Pole!', 'Names get drawn once everyone has checked in. Come back to this page to see who you got.');
        render();
      }
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Try again';
      if (err.code === 'name_taken') {
        var nameEl = form.elements.displayName;
        nameEl.closest('.field').classList.add('invalid');
        document.getElementById('f-displayName-err').textContent = err.message;
        nameEl.focus(); nameEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
        return;
      }
      FX.toast(err.message || 'That didn’t go through. Try again?', 'error');
    }
  }

  // ---- Waiting -------------------------------------------------------------

  /** "Not you?" for a shared phone. In the header the name is right above it, so it just says "you". */
  function notMeHTML(inHeader) {
    var who = inHeader ? 'you' : esc((view.me && view.me.displayName) || firstName(view));
    return '<button class="link-btn" id="not-me">Not ' + who + '? Answer your own questions</button>';
  }

  /** Your answers. With linkAbove, the private link is already shown higher up, so only "Not you?" stays here. */
  /**
   * Your answers, plus (optionally) the private-link section after them.
   * opts.link: show the private-link section; opts.notMe: include "Not you?" in it.
   */
  function mineHTML(opts) {
    opts = opts || { link: true, notMe: true };
    var body = UI.answersHTML(view.me, { thin: true }) +
      '<button class="btn secondary small" id="edit" style="margin-top:24px">Edit my answers</button>';
    // On the reveal page your own answers matter less, so they fold away behind a tap.
    var section = opts.collapsed
      ? '<details class="block mine"><summary><h2>Your answers</h2><span class="chev" aria-hidden="true"></span></summary>' + body + '</details>'
      : '<section class="block"><div class="block-head"><h2>Your answers</h2></div>' + body + '</section>';
    return section + (opts.link ? privateLinkHTML(opts.notMe) : '');
  }

  function privateLinkHTML(notMe) {
    return '<section class="block private-link"><h3>Your private link</h3>' +
        '<p class="muted">This phone remembers you. To check from another device, save this link. It’s just for you, so don’t share it.</p>' +
        '<div class="row"><button class="btn secondary small" id="copy-mine">Copy my link</button>' +
        (notMe ? '<span class="spacer"></span>' + notMeHTML() : '') + '</div>' +
      '</section>';
  }

  function bindEdit() {
    var b = document.getElementById('edit');
    if (b) b.onclick = function () { editing = true; render(); window.scrollTo(0, 0); };
    var c = document.getElementById('copy-mine');
    if (c) c.onclick = async function () {
      try { await navigator.clipboard.writeText(privateLink()); FX.toast('Copied! Save it somewhere safe.'); }
      catch (e) { window.prompt('Copy your private link:', privateLink()); }
    };
    var n = document.getElementById('not-me');
    if (n) n.onclick = function () { remember(''); location.href = signUpLink(); };
  }

  function renderWaiting() {
    var p = view.progress;
    var left = p.total - p.submitted;
    if (view.reshuffling) {
      setHeader('Making room at the table', 'The organizer is reshuffling names. Check back soon!');
    } else {
      // Say who this page belongs to right away, in case a phone or tablet is shared.
      setHeader('You’re on the list, ' + ((view.me && view.me.displayName) || 'elf') + '!',
        'Names get drawn and paired up when everyone finishes. Need to tweak something? Edit your answers below.');
    }
    skyActions.innerHTML = notMeHTML(true);
    var details = UI.eventInnerHTML(view.event);
    app.innerHTML =
      '<section class="block band band-cream checkin' + (details ? ' split' : '') + '">' +
        (p.total
          // With a headcount: the big "5/9" count.
          ? '<div class="checkin-count">' +
              '<div class="count">' + p.submitted + '<span>/' + p.total + '</span></div>' +
              '<p class="count-label">' + (p.submitted === 1 ? 'elf has' : 'elves have') + ' checked in</p>' +
              '<p class="lead">' + (left === 0 && view.reshuffling ? 'The new draw is on its way. ' : '') +
              'Bookmark this page. Your match will show up right here.</p>' +
            '</div>'
          // Open sign-up (no total to count toward): lead with saving the private link instead.
          : '<div class="checkin-count bookmark"><div class="block-head"><h2>Bookmark this page</h2></div>' +
              '<p class="lead">Your match will show up right here. Save this link, it’s just for you so don’t share it.</p>' +
              '<button class="btn secondary small" id="copy-mine">Copy my link</button>' +
            '</div>') +
        (details ? '<div class="checkin-details">' + details + '</div>' : '') +
      // "Not you?" now lives up top, so it's left out of the sections below.
      '</section>' + mineHTML({ link: !!p.total, notMe: false });
    bindEdit();
  }

  // ---- Matched -------------------------------------------------------------

  function renderMatched(replay) {
    var m = view.match;
    var reveal = view.firstView || replay;
    setHeader('Your mission awaits', 'Shh… it’s a secret.');

    var html = '';
    if (view.plotTwist) {
      html += UI.noticeHTML('apricot', 'Plot twist!', 'The elves reshuffled the names. Here’s your new match.');
    }
    html += '<section class="block band band-pine reveal' + (reveal ? ' full' : '') + '" id="reveal">';
    if (reveal) {
      html += '<div class="kicker">You are the Secret Santa for…</div>' +
        '<div class="scratch" id="scratch"><div class="under">' +
        '<div class="name">' + esc(m.displayName) + '</div></div></div>' +
        '<p class="scratch-hint" id="hint">Scratch the wrapping with your finger</p>' +
        '<button class="link-btn" id="tap">Or tap to reveal</button>';
    } else {
      html += revealedHeadHTML(m, false);
    }
    html += '</section><div id="after"></div>';
    app.innerHTML = html;

    fitNames();
    if (reveal) {
      var card = window.SantaScratch(document.getElementById('scratch'), function () { onRevealed(replay); });
      document.getElementById('tap').onclick = function () { card.reveal(); };
    } else {
      showAfter(false);
    }
  }

  /** Keep the big match name on one line (re-run once the display font has loaded). */
  function fitNames() {
    var run = function () {
      document.querySelectorAll('.scratch .name, .match-name').forEach(function (el) { UI.fitText(el, 24); });
    };
    run();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(run);
  }

  // Refit after the phone rotates or the window changes width.
  var refit;
  window.addEventListener('resize', function () { clearTimeout(refit); refit = setTimeout(fitNames, 150); });

  function revealedHeadHTML(m, animate) {
    return '<div class="kicker">You are the Secret Santa for</div>' +
      '<div class="match-name' + (animate ? ' pop-in' : '') + '">' + esc(m.displayName) + '</div>' +
      '<p class="muted">Here’s everything they told the elves. Happy shopping!</p>' +
      '<button class="link-btn" id="replay" style="margin-top:8px">Replay the reveal</button>';
  }

  function onRevealed(replay) {
    var rect = document.getElementById('scratch').getBoundingClientRect();
    FX.confetti({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    var hint = document.getElementById('hint'); if (hint) hint.remove();
    var tap = document.getElementById('tap'); if (tap) tap.remove();
    if (!replay) {
      API.call('participant.revealed', { token: token }).catch(function () { /* not critical */ });
      view.firstView = false;
    }
    setTimeout(function () {
      var box = document.getElementById('reveal');
      box.classList.remove('full');
      box.innerHTML = revealedHeadHTML(view.match, true);
      fitNames();
      showAfter(true);
    }, 900);
  }

  function showAfter(animate) {
    document.getElementById('after').innerHTML =
      // No title here: the match's name sits right above in the green band.
      '<section class="block wishlist" aria-label="' + esc(view.match.displayName) + '’s wishlist clues">' +
        UI.answersHTML(view.match, { skipName: true, thin: true, animate: animate }) + '</section>' +
      UI.eventHTML(view.event) +
      mineHTML({ link: true, notMe: true, collapsed: true });
    document.getElementById('replay').onclick = function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      renderMatched(true);
    };
    bindEdit();
  }

  load();
})();
