/**
 * Delight layer: background snowfall, confetti bursts, toasts.
 * Everything checks "reduce motion" (an OS accessibility setting) and calms down if it's on.
 */
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var COLORS = ['#FFA85B', '#24B37E', '#C12946', '#FAFAFA', '#F3DFC9'];

  function fitCanvas(canvas) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }

  /** Gentle snow drifting inside an element (the night-sky header). */
  function snowfall(host) {
    var canvas = document.createElement('canvas');
    canvas.className = 'snowfall';
    canvas.setAttribute('aria-hidden', 'true');
    host.prepend(canvas);
    var size = fitCanvas(canvas);
    var flakes = [];
    var count = Math.round(size.w / 9);
    for (var i = 0; i < count; i++) {
      flakes.push({
        x: Math.random() * size.w, y: Math.random() * size.h,
        r: 0.8 + Math.random() * 2.2, s: 0.25 + Math.random() * 0.6,
        d: Math.random() * Math.PI * 2, o: 0.35 + Math.random() * 0.55
      });
    }
    function draw() {
      size.ctx.clearRect(0, 0, size.w, size.h);
      flakes.forEach(function (f) {
        size.ctx.globalAlpha = f.o;
        size.ctx.fillStyle = '#FAFAFA';
        size.ctx.beginPath();
        size.ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        size.ctx.fill();
      });
    }
    function tick() {
      flakes.forEach(function (f) {
        f.d += 0.01;
        f.y += f.s;
        f.x += Math.sin(f.d) * 0.3;
        if (f.y > size.h + 4) { f.y = -4; f.x = Math.random() * size.w; }
      });
      draw();
      if (!document.hidden) requestAnimationFrame(tick); else setTimeout(tick, 500);
    }
    window.addEventListener('resize', function () { size = fitCanvas(canvas); });
    if (reduce) draw(); else requestAnimationFrame(tick);
  }

  /** A burst of confetti and snowflakes over the whole screen. */
  function confetti(opts) {
    if (reduce) return;
    opts = opts || {};
    var canvas = document.createElement('canvas');
    canvas.className = 'confetti';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    var size = fitCanvas(canvas);
    var originX = opts.x != null ? opts.x : size.w / 2;
    var originY = opts.y != null ? opts.y : size.h * 0.45;
    var pieces = [];
    var palette = opts.colors || COLORS.slice(0, 3);
    var n = opts.count || 140;
    for (var i = 0; i < n; i++) {
      var angle = Math.random() * Math.PI * 2;
      var speed = 4 + Math.random() * 9;
      var flake = Math.random() < 0.25;
      pieces.push({
        x: originX, y: originY,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 6,
        w: 6 + Math.random() * 6, h: 8 + Math.random() * 8,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
        color: flake ? '#FAFAFA' : palette[i % palette.length],
        flake: flake, life: 0
      });
    }
    var start = performance.now();
    function tick(t) {
      var elapsed = t - start;
      size.ctx.clearRect(0, 0, size.w, size.h);
      pieces.forEach(function (p) {
        p.vy += p.flake ? 0.08 : 0.25;
        p.vx *= p.flake ? 0.96 : 0.985;
        p.vy *= p.flake ? 0.96 : 0.99;
        p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        var alpha = Math.max(0, 1 - Math.max(0, elapsed - 1800) / 900);
        size.ctx.globalAlpha = alpha;
        size.ctx.save();
        size.ctx.translate(p.x, p.y);
        size.ctx.rotate(p.rot);
        size.ctx.fillStyle = p.color;
        if (p.flake) {
          size.ctx.shadowColor = 'rgba(4,5,39,.25)';
          size.ctx.shadowBlur = 2;
          size.ctx.beginPath();
          size.ctx.arc(0, 0, p.w / 2.4, 0, Math.PI * 2);
          size.ctx.fill();
        } else {
          size.ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 2)) + 2);
        }
        size.ctx.restore();
      });
      if (elapsed < 2800) requestAnimationFrame(tick); else canvas.remove();
    }
    requestAnimationFrame(tick);
  }

  var LOOP = '<svg class="loop" viewBox="0 0 240 150" fill="none" aria-hidden="true"><path d="M4 128c34 6 62-8 78-34 14-24 6-54-16-52-24 2-22 40 4 56 30 18 74 4 96-26 16-22 28-48 66-58" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>';

  /** A full-screen "yay" moment that dismisses itself. (The first argument is unused; kept so old calls still work.) */
  function celebrate(_unused, title, text, ms) {
    return new Promise(function (resolve) {
      var el = document.createElement('div');
      el.className = 'celebrate';
      el.setAttribute('role', 'status');
      el.innerHTML = LOOP + '<div class="inner"><h2></h2><p></p></div><div class="tap">Tap anywhere to continue</div>';
      el.querySelector('h2').textContent = title;
      el.querySelector('p').textContent = text;
      document.body.appendChild(el);
      setTimeout(function () { confetti({ colors: ['#FFA85B', '#24B37E', '#FAFAFA', '#F3DFC9'] }); }, 150);
      var done = function () {
        el.classList.add('out');
        setTimeout(function () { el.remove(); resolve(); }, 350);
      };
      var timer = setTimeout(done, ms || 3000);
      el.addEventListener('click', function () { clearTimeout(timer); done(); });
    });
  }

  var toastTimer;
  /** A short message that pops up from the bottom. (The icon argument is ignored.) */
  function toast(text) {
    var el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = text;
    requestAnimationFrame(function () { el.classList.add('show'); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }

  window.SantaFX = { snowfall: snowfall, confetti: confetti, celebrate: celebrate, toast: toast, reduceMotion: reduce };
})();
