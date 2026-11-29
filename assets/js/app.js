/**
 * Participant page. One personal link (?t=…) moves through three stages:
 *   form → waiting (until everyone's in) → matched (the reveal)
 */
(function () {
  var UI = window.SantaUI, FX = window.SantaFX, API = window.SantaAPI;
  var esc = UI.esc, icon = UI.icon;

  // Forgive a stray second "?" (e.g. "?t=abc?mock=1") by cutting the code off there.
  var token = (new URLSearchParams(location.search).get('t') || '').split('?')[0].trim();
  var app = document.getElementById('app');
  var titleEl = document.getElementById('title');
  var ledeEl = document.getElementById('lede');

  var view = null;     // latest data from the server
  var editing = false; // showing the form to edit answers

  FX.snowfall(document.getElementById('sky'));
  if (API.isMock) document.body.insertAdjacentHTML('beforeend', '<div class="mock-flag">Test mode</div>');

  function setHeader(title, lede) {
    titleEl.textContent = title;
    ledeEl.textContent = lede || '';
    document.title = title + ' · Secret Santa';
  }

  function firstName(v) {
    var n = (v.me && v.me.displayName) || v.listName || '';
    return n.split(/\s+/)[0];
  }

  async function load() {
    app.innerHTML = UI.loadingHTML(UI.loadingLine());
    try {
      view = await API.call('participant.get', { token: token });
      render();
    } catch (e) {
      renderError(e);
    }
  }

  function renderError(e) {
    if (e.code === 'bad_link' && API.isMock) {
      setHeader('Test mode', '');
      app.innerHTML = '<section class="card" style="text-align:center">' +
        '<p>Test links come from the test version of Santa HQ. Add a few pretend people there, then copy one of their links.</p>' +
        '<p style="margin-top:16px"><a class="btn" href="admin.html?mock=1">' + icon('shield_person') + 'Open test Santa HQ</a></p></section>';
    } else if (e.code === 'bad_link') {
      setHeader('This sleigh took a wrong turn', '');
      app.innerHTML = '<section class="card" style="text-align:center">' +
        '<p>' + esc(e.message) + ' Double-check the link you were sent, or ask the organizer for a fresh one.</p></section>';
    } else {
      setHeader('Uh oh, a snow delay', '');
      app.innerHTML = '<section class="card" style="text-align:center"><p>' + esc(e.message || 'Something went wrong.') +
        '</p><p style="margin-top:16px"><button class="btn" id="retry">' + icon('refresh') + 'Try again</button></p></section>';
      document.getElementById('retry').onclick = load;
    }
  }

  function render() {
    if (editing || view.stage === 'form') return renderForm();
    if (view.stage === 'waiting') return renderWaiting();
    return renderMatched();
  }

  // ---- Form ----------------------------------------------------------------

  function renderForm() {
    var isEdit = !!view.me;
    var values = view.me || { displayName: view.listName };
    if (isEdit) setHeader('Update your list', 'Your Secret Santa always sees your latest answers.');
    else setHeader('Hi ' + firstName(view) + '!', 'Tell your Secret Santa what makes you merry. It only takes a few minutes.');

    var html = isEdit ? '' : UI.eventHTML(view.event);
    html += '<form class="card paper" id="form" novalidate>';
    var open = false;
    window.SANTA_FIELDS.forEach(function (f) {
      if (f.section) {
        if (open) html += '</div>';
        html += '<div class="form-section"><h3>' + icon(f.sectionIcon) + esc(f.section) + '</h3>' +
          (f.note ? '<p class="hint" style="margin:-8px 0 16px;color:var(--ink-soft)">' + esc(f.note) + '</p>' : '');
        open = true;
        return;
      }
      var id = 'f-' + f.key;
      var input = f.short
        ? '<input type="text" id="' + id + '" name="' + f.key + '" maxlength="' + (f.key === 'displayName' ? 60 : 1000) + '"' +
          (f.key === 'displayName' ? ' autocomplete="nickname"' : ' autocomplete="off"') +
          ' placeholder="' + esc(f.placeholder || '') + '" value="' + esc(values[f.key] || '') + '">'
        : '<textarea id="' + id + '" name="' + f.key + '" maxlength="1000" rows="2" placeholder="' + esc(f.placeholder || '') + '">' +
          esc(values[f.key] || '') + '</textarea>';
      html += '<div class="field" data-key="' + f.key + '">' +
        '<label for="' + id + '">' + icon(f.icon) + esc(f.label) + (f.required ? '' : ' <span class="opt">(optional)</span>') + '</label>' +
        (f.hint ? '<p class="hint">' + esc(f.hint) + '</p>' : '') + input +
        '<div class="error" id="' + id + '-err">Your Santa needs this one!</div></div>';
    });
    if (open) html += '</div>';
    html += '<div class="row" style="margin-top:24px">' +
      (isEdit ? '<button type="button" class="btn secondary" id="cancel">Cancel</button>' : '') +
      '<button type="submit" class="btn big" style="flex:1" id="send">' + icon(isEdit ? 'check' : 'send') +
      (isEdit ? 'Save changes' : 'Send to the North Pole') + '</button></div></form>';

    app.innerHTML = html;
    var form = document.getElementById('form');
    form.addEventListener('input', function (e) {
      var field = e.target.closest('.field');
      if (field && e.target.value.trim()) field.classList.remove('invalid');
    });
    form.addEventListener('submit', submit);
    var cancel = document.getElementById('cancel');
    if (cancel) cancel.onclick = function () { editing = false; render(); window.scrollTo(0, 0); };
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
    var wasEdit = !!view.me;
    btn.disabled = true;
    btn.innerHTML = icon('hourglass_top') + (wasEdit ? 'Saving…' : 'Sending…');
    try {
      view = await API.call('participant.submit', { token: token, answers: answers });
      editing = false;
      window.scrollTo(0, 0);
      if (wasEdit) {
        render();
        FX.toast('Changes saved. Your Santa will see them.', 'check_circle');
      } else if (view.stage === 'matched') {
        await FX.celebrate('celebration', "You're the last elf in!", 'Everyone has checked in, so names have been drawn. Time to find out who you got…', 3200);
        render();
      } else {
        await FX.celebrate('mark_email_read', 'Your list is off to the North Pole!', 'We’ll draw names as soon as everyone has checked in.');
        render();
      }
    } catch (err) {
      btn.disabled = false;
      btn.innerHTML = icon('send') + 'Try again';
      FX.toast(err.message || 'That didn’t go through. Try again?', 'error');
    }
  }

  // ---- Waiting -------------------------------------------------------------

  function mineHTML() {
    return '<section class="card"><details class="mine"><summary>' + icon('list_alt') + 'Your answers' +
      '<span class="icon chev" aria-hidden="true">expand_more</span></summary>' +
      UI.answersHTML(view.me) +
      '<button class="btn secondary small" id="edit">' + icon('edit') + 'Edit my answers</button></details></section>';
  }

  function bindEdit() {
    var b = document.getElementById('edit');
    if (b) b.onclick = function () { editing = true; render(); window.scrollTo(0, 0); };
  }

  function renderWaiting() {
    var p = view.progress;
    var pct = p.total ? Math.round((p.submitted / p.total) * 100) : 0;
    var left = p.total - p.submitted;
    if (view.reshuffling) {
      setHeader('Making room at the table', 'The organizer is reshuffling names. Check back soon!');
    } else {
      setHeader("You're on the list!", 'Names get drawn the moment everyone is in.');
    }
    app.innerHTML =
      '<section class="card progress-wrap">' +
        '<div class="progress-count">' + p.submitted + '<small> / ' + p.total + '</small></div>' +
        '<p>' + (left > 0
          ? 'elves have checked in. Waiting on ' + left + ' more ' + (left === 1 ? 'elf' : 'elves') + '…'
          : view.reshuffling ? 'elves have checked in. The new draw is on its way.' : 'elves have checked in!') + '</p>' +
        '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="' + p.total + '" aria-valuenow="' + p.submitted + '"><span style="width:0%"></span></div>' +
        '<p class="hint" style="color:var(--ink-soft);font-size:14px">Bookmark this page. Your match will show up right here.</p>' +
        '<button class="btn ghost" id="refresh" style="margin-top:8px">' + icon('refresh') + 'Check again</button>' +
      '</section>' +
      UI.eventHTML(view.event) + mineHTML();
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { app.querySelector('.progress > span').style.width = Math.max(pct, 4) + '%'; });
    });
    document.getElementById('refresh').onclick = load;
    bindEdit();
  }

  // ---- Matched -------------------------------------------------------------

  function renderMatched(replay) {
    var m = view.match;
    var reveal = view.firstView || replay;
    setHeader('Your mission awaits', 'Shh… it’s a secret.');

    var html = '';
    if (view.plotTwist) {
      html += '<div class="banner">' + icon('shuffle') + '<div><strong>Plot twist!</strong>' +
        'The elves reshuffled the names. Here’s your new match.</div></div>';
    }
    html += '<section class="card reveal" id="reveal">';
    if (reveal) {
      html += '<div class="kicker">You are the Secret Santa for…</div>' +
        '<div class="scratch" id="scratch"><div class="under">' + icon('featured_seasonal_and_gifts') +
        '<div class="name">' + esc(m.displayName) + '</div></div></div>' +
        '<p class="scratch-hint" id="hint">' + icon('touch_app') + 'Scratch the card with your finger</p>' +
        '<button class="btn ghost" id="tap">Or tap to reveal</button>';
    } else {
      html += revealedHeadHTML(m, false);
    }
    html += '</section><div id="after"></div>';
    app.innerHTML = html;

    if (reveal) {
      var card = window.SantaScratch(document.getElementById('scratch'), function () { onRevealed(replay); });
      document.getElementById('tap').onclick = function () { card.reveal(); };
    } else {
      showAfter(false);
    }
  }

  function revealedHeadHTML(m, animate) {
    return '<div class="kicker">You are the Secret Santa for</div>' +
      '<div class="match-name' + (animate ? ' pop-in' : '') + '">' + esc(m.displayName) + '</div>' +
      '<p style="color:var(--ink-soft)">Here’s everything they told the elves. Happy shopping!</p>' +
      '<button class="btn ghost" id="replay" style="margin-top:8px">' + icon('replay') + 'Replay reveal</button>';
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
      document.getElementById('reveal').innerHTML = revealedHeadHTML(view.match, true);
      showAfter(true);
    }, 900);
  }

  function showAfter(animate) {
    document.getElementById('after').innerHTML =
      '<section class="card paper"><div class="card-head">' + icon('redeem') +
        '<h2>' + esc(view.match.displayName) + '’s wishlist clues</h2></div>' +
        UI.answersHTML(view.match, { skipName: true, animate: animate }) + '</section>' +
      UI.eventHTML(view.event) + mineHTML();
    document.getElementById('replay').onclick = function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      renderMatched(true);
    };
    bindEdit();
  }

  load();
})();
