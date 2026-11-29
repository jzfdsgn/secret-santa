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

  /** Answers as label/value rows. Empty answers are skipped. */
  function answersHTML(answers, opts) {
    opts = opts || {};
    var items = window.SANTA_FIELDS.filter(function (f) {
      return f.key && answers[f.key] && !(opts.skipName && f.key === 'displayName');
    });
    if (!items.length) return '<p class="muted">No answers yet.</p>';
    return '<div class="answers' + (opts.thin ? ' thin' : '') + (opts.animate ? ' rise' : '') + '">' + items.map(function (f) {
      return '<div class="answer"><div class="kicker">' + esc(f.label) + '</div>' +
        '<div class="value">' + esc(answers[f.key]) + '</div></div>';
    }).join('') + '</div>';
  }

  /** Event details (heading, budget, note) without a wrapper. Returns '' if nothing is set. */
  function eventInnerHTML(ev) {
    if (!ev || (!ev.budget && !ev.note)) return '';
    // The organizer's note reads as the section's description; the budget sits below it.
    return '<div class="block-head"><h2>The details</h2>' +
        (ev.note ? '<p class="event-note">' + esc(ev.note) + '</p>' : '') + '</div>' +
      (ev.budget ? '<div class="fact"><div class="kicker">Budget</div><div class="value">' + esc(ev.budget) + '</div></div>' : '');
  }

  /** Event details as their own cream band. */
  function eventHTML(ev) {
    var inner = eventInnerHTML(ev);
    return inner ? '<section class="block band band-cream">' + inner + '</section>' : '';
  }

  /** Fill the full-width progress strip under the header (hidden when there's no one yet). */
  function setProgress(done, total) {
    var bar = document.getElementById('progress');
    if (!bar) return;
    // Nothing to show before anyone's on the list, or once everyone is in.
    bar.hidden = !total || done >= total;
    if (bar.hidden) return;
    bar.setAttribute('aria-valuemax', total);
    bar.setAttribute('aria-valuenow', done);
    bar.setAttribute('aria-valuetext', done + ' of ' + total + ' elves checked in');
    bar.classList.toggle('partial', done > 0 && done < total);
    bar.firstElementChild.style.width = (done / total * 100) + '%';
  }

  /** A full-width notice band: title + text, optional extra HTML. */
  function noticeHTML(tone, title, text, extra) {
    return '<section class="block band tight notice band-' + tone + '"><h2>' + esc(title) + '</h2>' +
      (text ? '<p>' + esc(text) + '</p>' : '') + (extra || '') + '</section>';
  }

  /**
   * Shrink a big display name until it fits on one line. If it still won't fit
   * at the smallest size, let it break between words (never mid-word).
   */
  function fitText(el, min) {
    min = min || 24;
    el.style.fontSize = '';
    el.style.whiteSpace = 'nowrap';
    var size = parseFloat(getComputedStyle(el).fontSize);
    var box = el.parentElement;
    var room = function () { return el.scrollWidth <= Math.min(el.clientWidth || Infinity, box.clientWidth - pad(box)); };
    while (!room() && size > min) { size -= 2; el.style.fontSize = size + 'px'; }
    if (!room()) el.style.whiteSpace = 'normal';
  }
  function pad(el) {
    var cs = getComputedStyle(el);
    return parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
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
    esc: esc, icon: icon, formatDate: formatDate, answersHTML: answersHTML, eventHTML: eventHTML, eventInnerHTML: eventInnerHTML, setProgress: setProgress, fitText: fitText, noticeHTML: noticeHTML,
    loadingHTML: loadingHTML, loadingLine: loadingLine, confirmDialog: confirmDialog
  };
})();
