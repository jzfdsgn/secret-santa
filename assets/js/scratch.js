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

    // Frosty foil: silver-blue gradient, sparkles, a ribbon and a label.
    var g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#dfe3ec');
    g.addColorStop(0.45, '#f7f8fb');
    g.addColorStop(0.55, '#e6e8ee');
    g.addColorStop(1, '#c9cfdc');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (var i = 0; i < 90; i++) {
      ctx.fillStyle = 'rgba(255,255,255,' + (0.4 + Math.random() * 0.6) + ')';
      var x = Math.random() * w, y = Math.random() * h, s = Math.random() * 2.2 + 0.4;
      ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#9D3F49';
    ctx.fillRect(w / 2 - 14, 0, 28, h);
    ctx.fillRect(0, h / 2 - 14, w, 28);
    ctx.fillStyle = '#7E3039';
    ctx.fillRect(w / 2 - 14, h / 2 - 14, 28, 28);
    ctx.fillStyle = '#040527';
    ctx.font = '22px "Lilita One", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(250,250,250,.95)';
    roundRect(ctx, w / 2 - 92, h / 2 - 50 - 20, 184, 40, 20);
    ctx.fill();
    ctx.fillStyle = '#040527';
    ctx.fillText('Scratch me!', w / 2, h / 2 - 50);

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
