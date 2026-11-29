/**
 * Scratch-off card. Paints a frosty layer on a canvas over the name.
 * Dragging erases it. Once about half is cleared, the rest melts away
 * and onDone() fires.
 */
(function () {
  function scratchCard(wrap, onDone) {
    var canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    wrap.appendChild(canvas);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = wrap.clientWidth, h = wrap.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    // Gift wrap: midnight paper, snow speckles, an apricot ribbon and a tag.
    ctx.fillStyle = '#040527';
    ctx.fillRect(0, 0, w, h);
    for (var i = 0; i < 70; i++) {
      ctx.fillStyle = 'rgba(250,250,250,' + (0.25 + Math.random() * 0.6) + ')';
      var x = Math.random() * w, y = Math.random() * h, s = Math.random() * 2 + 0.6;
      ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#FFA85B';
    ctx.fillRect(w * 0.68 - 12, 0, 24, h);
    ctx.fillRect(0, h * 0.62 - 12, w, 24);
    function label() {
      ctx.save();
      ctx.font = '16px "Boldonse", "Arial Black", sans-serif';
      var text = 'Scratch me!';
      var tw = ctx.measureText(text).width + 36;
      ctx.translate(w * 0.36, h * 0.32);
      ctx.rotate(-0.06);
      ctx.fillStyle = '#FAFAFA';
      roundRect(ctx, -tw / 2, -24, tw, 48, 24);
      ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#040527'; ctx.stroke();
      ctx.fillStyle = '#040527';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 0, 3);
      ctx.restore();
    }
    // Draw the tag once the display font is ready (falls back after a moment).
    if (document.fonts && document.fonts.load) {
      Promise.race([document.fonts.load('16px "Boldonse"'), new Promise(function (r) { setTimeout(r, 1200); })])
        .then(function () { if (!moves) label(); });
    } else label();

    var drawing = false, last = null, done = false, moves = 0;
    var brush = Math.max(22, w / 11);

    function pos(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    function scratch(p) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = brush;
      ctx.beginPath();
      ctx.moveTo(last ? last.x : p.x, last ? last.y : p.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      last = p;
      if (++moves % 8 === 0) check();
    }
    function cleared() {
      var data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      var clear = 0, total = 0;
      for (var i = 3; i < data.length; i += 4 * 16) { total++; if (data[i] < 40) clear++; }
      return clear / total;
    }
    function check() {
      if (!done && cleared() > 0.5) finish();
    }
    function finish() {
      if (done) return;
      done = true;
      canvas.classList.add('cleared');
      setTimeout(function () { canvas.remove(); }, 700);
      if (navigator.vibrate) navigator.vibrate(30);
      onDone();
    }

    canvas.addEventListener('pointerdown', function (e) {
      drawing = true; last = null;
      canvas.setPointerCapture(e.pointerId);
      scratch(pos(e));
    });
    canvas.addEventListener('pointermove', function (e) { if (drawing) scratch(pos(e)); });
    ['pointerup', 'pointercancel'].forEach(function (t) {
      canvas.addEventListener(t, function () { drawing = false; last = null; check(); });
    });

    return { reveal: finish };
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  window.SantaScratch = scratchCard;
})();
