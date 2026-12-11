'use strict';
// Suchaktion: eine dunkle Wand aus Tasten, eine davon ist sie. Die Maus ist die Taschenlampe.
(function () {
  const strings = JSON.parse(document.getElementById('strings').textContent);
  const canvas = document.getElementById('hunt');
  const ctx = canvas.getContext('2d');
  const status = document.getElementById('huntStatus');
  const again = document.getElementById('huntAgain');
  const giveUp = document.getElementById('huntGiveUp');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const INK = '#15121f';
  const LABELS = 'QWERTZUIOPASDFGHJKLYXCVBNM1234567890#+<>?!;:';

  let width = 0, height = 0, cell = 60, cols = 0, rows = 0;
  let keys = [];
  let her = null;          // die Taste, unter der sie steckt
  const wall = document.createElement('canvas');
  const light = { x: 0, y: 0, used: false };
  let time = 0, last = 0, visible = false, looping = false;
  let started = 0, found = null, pressed = null;

  function cap(g, x, y, w, label, sink = 0, color = '#e9ebf7') {
    const h = w;
    g.fillStyle = INK;
    g.beginPath();
    g.roundRect(x, y + sink, w, h + 7 - sink, 11);
    g.fill();
    g.fillStyle = '#9aa0c4';
    g.beginPath();
    g.roundRect(x + 2, y + 2 + sink, w - 4, h + 2 - sink, 10);
    g.fill();
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x + 4, y + 3 + sink, w - 8, h - 8, 8);
    g.fill();
    g.fillStyle = '#3b3f63';
    g.font = `700 ${Math.round(w * 0.24)}px Atkinson, sans-serif`;
    g.textBaseline = 'top';
    g.fillText(label, x + 10, y + 9 + sink);
  }

  function hide() {
    const gap = 10, step = cell + gap;
    const offsetX = (width - cols * step + gap) / 2;
    keys = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // jede zweite Reihe ist versetzt, wie bei einer Tastatur
        keys.push({ x: offsetX + c * step + (r % 2) * step * 0.28 - step * 0.14, y: (height - rows * (step + 4) + 8) / 2 + r * (step + 4), label: LABELS[Math.floor(Math.random() * LABELS.length)] });
      }
    }
    her = keys[Math.floor(Math.random() * keys.length)];
    found = null;
    started = 0;
    pressed = null;
    light.used = false;
    again.hidden = true;
    giveUp.hidden = false;
    status.textContent = '';
    paintWall();
  }

  function paintWall() {
    const ratio = devicePixelRatio || 1;
    wall.width = width * ratio;
    wall.height = height * ratio;
    const g = wall.getContext('2d');
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.fillStyle = '#1b289a';
    g.fillRect(0, 0, width, height);
    for (const k of keys) if (k !== her) cap(g, k.x, k.y, cell, k.label);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || (w === width && h === height)) return;
    width = w;
    height = h;
    const ratio = devicePixelRatio || 1;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    cell = Math.max(44, Math.min(68, Math.floor(w / 14)));
    cols = Math.floor((w - 20) / (cell + 10));
    rows = Math.floor((h - 20) / (cell + 14));
    light.x = w / 2;
    light.y = h / 2;
    hide();
  }

  // ihre Tarnung: eine normale Taste, die ab und zu blinzelt und deren Fuesse hervorschauen
  function disguise() {
    const x = her.x, y = her.y;
    ctx.fillStyle = INK;
    for (const dx of [0.32, 0.68]) {
      ctx.beginPath();
      ctx.arc(x + cell * dx, y + cell + 9 + Math.sin(time * 3 + dx * 9) * 1.5, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    cap(ctx, x, y, cell, her.label);
    if (time % 2.6 < 0.9) {
      const look = Math.max(-1, Math.min(1, (light.x - x - cell / 2) / 90)) * 2.5;
      for (const dx of [0.38, 0.62]) {
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(x + cell * dx, y + cell * 0.54, cell * 0.095, cell * 0.12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(x + cell * dx + look, y + cell * 0.55, cell * 0.05, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    resize();
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(wall, 0, 0, width, height);
    if (pressed && time - pressed.at < 0.2) {
      ctx.fillStyle = '#1b289a';
      ctx.fillRect(pressed.key.x - 1, pressed.key.y - 1, cell + 2, cell + 9);
      cap(ctx, pressed.key.x, pressed.key.y, cell, pressed.key.label, 6, '#ffd23f');
    }

    // solange niemand sucht, schwenkt die Lampe von selbst
    if (!light.used && !found && !calm) {
      light.x = width / 2 + Math.sin(time * 0.7) * width * 0.34;
      light.y = height / 2 + Math.sin(time * 1.13) * height * 0.28;
    }

    if (!found) {
      disguise();
      const radius = Math.max(120, Math.min(190, width * 0.17));
      const beam = ctx.createRadialGradient(light.x, light.y, radius * 0.45, light.x, light.y, radius);
      beam.addColorStop(0, 'rgba(10, 8, 22, 0)');
      beam.addColorStop(1, 'rgba(10, 8, 22, 0.965)');
      ctx.fillStyle = beam;
      ctx.fillRect(0, 0, width, height);
      // nach einer Weile verraet sie sich
      if (started && time - started > 14 && time % 5 < 1.4) {
        Draw.bubble(ctx, strings.hunt.giggle, Math.max(60, Math.min(width - 60, her.x + cell / 2)), her.y - 4, time % 5, 1.4);
      }
    } else {
      const age = time - found.at;
      ctx.fillStyle = `rgba(10, 8, 22, ${Math.min(0.55, age)})`;
      ctx.fillRect(0, 0, width, height);
      const t = Math.min(1, age / 0.7);
      const from = { x: her.x + cell / 2, y: her.y + cell };
      const to = { x: width / 2, y: height / 2 + 90 };
      const x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 150;
      const size = 1 + 2.2 * t;
      const land = age > 0.7 ? Math.exp(-(age - 0.7) * 5) * Math.cos((age - 0.7) * 20) : 0;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(size, size);
      Draw.mascot(ctx, {
        x: 0, y: 0, sx: 1 + land * 0.3, sy: 1 - land * 0.3, tilt: t < 1 ? t * Math.PI * 2 : 0, blink: false,
        lookX: 0, lookY: 0, eyes: age < 1.6 ? 'wide' : 'happy', armL: t < 1 ? -14 : Math.sin(time * 6) * 4, armR: t < 1 ? -14 : -Math.sin(time * 6) * 4, legs: 0
      });
      ctx.restore();
      if (age > 0.7) Draw.bubble(ctx, found.text, width / 2, y - 66 * size, Math.min(age - 0.7, 1), 99);
    }

    if (visible) requestAnimationFrame(frame);
    else looping = false;
  }

  function start() {
    if (looping) return;
    looping = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  const point = (e) => {
    const box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const shine = (e) => {
    Object.assign(light, point(e), { used: true });
    if (!started) started = time;
  };
  const inKey = (p, k) => p.x >= k.x && p.x <= k.x + cell && p.y >= k.y && p.y <= k.y + cell + 8;

  function reveal(text) {
    found = { at: time, text };
    status.textContent = text;
    again.hidden = false;
    giveUp.hidden = true;
    if (window.whipSound) Sfx.pling();
  }

  canvas.addEventListener('pointermove', shine);
  canvas.addEventListener('pointerdown', (e) => {
    shine(e);
    if (found) return;
    const p = point(e);
    if (inKey(p, her)) {
      const seconds = Math.max(0.1, time - started).toLocaleString(document.documentElement.lang, { maximumFractionDigits: 1 });
      reveal(strings.hunt.found.replace('{s}', seconds));
    } else {
      const key = keys.find((k) => inKey(p, k));
      if (key) pressed = { key, at: time };
    }
  });
  giveUp.addEventListener('click', () => reveal(strings.hunt.gaveUp));
  again.addEventListener('click', hide);

  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible) start();
  }).observe(canvas);
  document.fonts.ready.then(() => { if (width) paintWall(); });
})();
