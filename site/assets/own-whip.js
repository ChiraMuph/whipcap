'use strict';
// Selbst peitschen: ein Seil haengt am Mauszeiger, eine schnelle Bewegung laesst die Spitze knallen.
(function () {
  const s = JSON.parse(document.getElementById('strings').textContent);
  const canvas = document.getElementById('ownWhip');
  const ctx = canvas.getContext('2d');
  const button = document.getElementById('doOwn');
  const hint = document.getElementById('ownHint');
  const play = document.getElementById('playFrame');

  const COUNT = 24, SEGMENT = 11, CRACK_SPEED = 34, PAUSE = 450;
  let points = [];
  let hand = null;
  let active = false;
  let crack = null; // { x, y, at }
  let lastCrack = 0;

  const reset = (x, y) => { points = Array.from({ length: COUNT }, (_, i) => ({ x, y: y + i * SEGMENT, px: x, py: y + i * SEGMENT })); };

  function step() {
    for (let i = 1; i < COUNT; i++) {
      const p = points[i];
      const vx = (p.x - p.px) * 0.985, vy = (p.y - p.py) * 0.985;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + 0.55;
    }
    points[0].x = hand.x;
    points[0].y = hand.y;
    // Abstaende halten; zur Spitze hin leichter, damit sie schnalzt
    for (let round = 0; round < 14; round++) {
      for (let i = 1; i < COUNT; i++) {
        const a = points[i - 1], b = points[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const off = (d - SEGMENT) / d;
        const share = i === 1 ? 1 : 0.62;
        if (i > 1) { a.x += dx * off * (1 - share); a.y += dy * off * (1 - share); }
        b.x -= dx * off * share;
        b.y -= dy * off * share;
      }
    }
  }

  function snap(tip) {
    lastCrack = performance.now();
    crack = { x: tip.x, y: tip.y, at: lastCrack };
    if (window.whipSound) Sfx.crack();
    // Treffer, wenn die Spitze in der Naehe der Taste knallt
    const box = canvas.getBoundingClientRect();
    const key = document.getElementById('petSpot').getBoundingClientRect();
    const x = tip.x + box.left, y = tip.y + box.top;
    if (x > key.left - 40 && x < key.right + 40 && y > key.top - 40 && y < key.bottom + 40) {
      play.contentWindow.postMessage({ cmd: 'ouch' }, '*');
    }
  }

  function frame() {
    if (!active) return;
    const ratio = devicePixelRatio || 1;
    const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);

    if (hand) {
      step();
      const tip = points[COUNT - 1];
      if (Math.hypot(tip.x - tip.px, tip.y - tip.py) > CRACK_SPEED && performance.now() - lastCrack > PAUSE) snap(tip);
      ctx.lineCap = 'round';
      for (const [color, extra] of [['#fff', 3], ['#7a3e1d', 0]]) {
        ctx.strokeStyle = color;
        for (let i = 1; i < COUNT; i++) {
          ctx.lineWidth = 7 * (1 - i / COUNT) + 1.6 + extra;
          ctx.beginPath();
          ctx.moveTo(points[i - 1].x, points[i - 1].y);
          ctx.lineTo(points[i].x, points[i].y);
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#15121f';
      ctx.beginPath();
      ctx.arc(hand.x, hand.y, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    if (crack) {
      const age = (performance.now() - crack.at) / 1000;
      Draw.impact(ctx, crack.x, crack.y, age, 1.1);
      Draw.crackText(ctx, crack.x, crack.y - 34, age, s.crack);
    }
    requestAnimationFrame(frame);
  }

  function setActive(on) {
    active = on;
    hand = null;
    crack = null;
    canvas.hidden = !on;
    hint.hidden = !on;
    button.textContent = on ? s.ownStop : s.own;
    button.setAttribute('aria-pressed', on);
    if (on) requestAnimationFrame(frame);
  }

  canvas.addEventListener('pointermove', (e) => {
    const box = canvas.getBoundingClientRect();
    const next = { x: e.clientX - box.left, y: e.clientY - box.top };
    if (!hand) reset(next.x, next.y);
    hand = next;
  });
  canvas.addEventListener('pointerleave', () => { hand = null; });
  button.addEventListener('click', () => setActive(!active));
  window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && active) setActive(false); });
})();
