/** Small shared helpers for building the pages. */
(function () {
  /** Escape text before putting it into HTML, so answers can never inject code. */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function icon(name) {
    return '<span class="icon" aria-hidden="true">' + esc(name) + '</span>';
  }

  function formatDate(iso) {
    if (!iso) return '';
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    var d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(iso);
    if (isNaN(d)) return iso;
    var opts = { weekday: 'short', month: 'short', day: 'numeric' };
    if (!m) { opts.hour = 'numeric'; opts.minute = '2-digit'; }
    return d.toLocaleDateString(undefined, opts);
  }

  /** Answer cards. Empty answers are skipped. */
  function answersHTML(answers, opts) {
    opts = opts || {};
    var items = window.SANTA_FIELDS.filter(function (f) {
      return f.key && answers[f.key] && !(opts.skipName && f.key === 'displayName');
    });
    if (!items.length) return '<p class="hint">No answers yet.</p>';
    return '<div class="answers' + (opts.animate ? ' rise' : '') + '">' + items.map(function (f) {
      return '<div class="answer">' + icon(f.icon) +
        '<div><div class="label">' + esc(f.label) + '</div><div class="value">' + esc(answers[f.key]) + '</div></div></div>';
    }).join('') + '</div>';
  }

  /** Event details card. Returns '' if nothing is set. */
  function eventHTML(ev) {
    if (!ev) return '';
    var parts = [];
    if (ev.budget) parts.push(['payments', 'Budget', ev.budget]);
    if (ev.date) parts.push(['event', 'Gift exchange', formatDate(ev.date)]);
    if (ev.location) parts.push(['location_on', 'Where', ev.location]);
    if (!parts.length && !ev.note) return '';
    return '<section class="card"><div class="card-head">' + icon('redeem') + '<h2>The details</h2></div>' +
      '<div class="event">' + parts.map(function (p) {
        return '<div class="event-item">' + icon(p[0]) + '<div><div class="label">' + esc(p[1]) +
          '</div><div class="value">' + esc(p[2]) + '</div></div></div>';
      }).join('') +
      (ev.note ? '<div class="event-note">' + esc(ev.note) + '</div>' : '') +
      '</div></section>';
  }

  function loadingHTML(text) {
    return '<div class="loading" role="status"><div class="ornament" aria-hidden="true"></div><p>' + esc(text) + '</p></div>';
  }

  var LOADING_LINES = ['Checking the list twice…', 'Asking the elves…', 'Untangling the lights…', 'Warming up the cocoa…'];
  function loadingLine() { return LOADING_LINES[Math.floor(Math.random() * LOADING_LINES.length)]; }

  /** A confirm dialog that returns a Promise<boolean>. */
  function confirmDialog(title, text, yesLabel, danger) {
    return new Promise(function (resolve) {
      var d = document.createElement('dialog');
      d.innerHTML = '<h2></h2><p></p><div class="row"><button class="btn secondary" value="no">Cancel</button>' +
        '<button class="btn" value="yes"></button></div>';
      d.querySelector('h2').textContent = title;
      d.querySelector('p').textContent = text;
      var yes = d.querySelector('[value=yes]');
      yes.textContent = yesLabel || 'Yes';
      if (danger) yes.classList.add('danger');
      document.body.appendChild(d);
      d.addEventListener('click', function (e) {
        if (e.target === d) d.close('no');
        var v = e.target.closest('button') && e.target.closest('button').value;
        if (v) d.close(v);
      });
      d.addEventListener('close', function () { resolve(d.returnValue === 'yes'); d.remove(); });
      d.showModal();
      d.querySelector('[value=no]').focus();
    });
  }

  window.SantaUI = {
    esc: esc, icon: icon, formatDate: formatDate, answersHTML: answersHTML, eventHTML: eventHTML,
    loadingHTML: loadingHTML, loadingLine: loadingLine, confirmDialog: confirmDialog
  };
})();
