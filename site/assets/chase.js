'use strict';
// Die Verfolgung: die Esc-Taste bricht aus, flieht beim Scrollen am Tastaturkabel durch die Seite,
// das Maennchen rennt hinterher, und unten kann man sie wieder einfangen.
(function () {
  const strings = JSON.parse(document.getElementById('strings').textContent);
  const $ = (id) => document.getElementById(id);
  const world = $('world'), svg = $('cable'), canvas = $('chase');
  const [sheath, wire] = svg.querySelectorAll('path');
  const ctx = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const socket = $('socket'), socket2 = $('socket2');
  const keyIn = (s) => s.querySelector('.escKey');

  const WIGGLE = 0.9, JUMP = 1.5, LAND = 2.35, BEHIND = 165;
  const DARK = '#1d1b19';

  let time = calm ? LAND + 1 : 0;
  let last = performance.now();
  let layout = null;
  let at = 0;           // Position der Taste auf dem Kabel (Laenge in px)
  let chaserAt = 0;
  let facing = 1, chaserFacing = 1;
  let duckUntil = -9, hopAt = -9, flinchAt = -9;
  let bubble = null;
  let nextBlink = 3, nextCrack = 8, crack = null, pokes = 0;
  let caught = null;    // { at, from } waehrend sie unten in der Fassung sitzt
  let broke = false, landed = false;
  const dust = [];

  const puff = (x, y, count = 14) => {
    if (calm) return;
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      dust.push({ x: x + side * Math.random() * 18, y, vx: side * (40 + Math.random() * 150), vy: -Math.random() * 90, r: 3 + Math.random() * 6, age: 0 });
    }
  };

  // Beim Ausbruch laeuft eine Welle durch die Tastatur und die Ueberschrift fliegt auseinander
  function breakout() {
    const from = socket.getBoundingClientRect();
    window.dispatchEvent(new CustomEvent('whipcap:kick', { detail: { x: from.left + from.width / 2, y: from.top, power: 900 } }));
    if (calm) return;
    for (const k of $('keyboard').querySelectorAll('.key[data-code]')) {
      const box = k.getBoundingClientRect();
      k.style.animationDelay = `${Math.hypot(box.left - from.left, box.top - from.top) * 0.00085}s`;
      k.classList.add('wave');
      k.addEventListener('animationend', () => k.classList.remove('wave'), { once: true });
    }
  }
  const pointer = { x: 0, y: 0 };

  const say = (text, life = 1.8) => { bubble = { text, at: time, life }; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const beep = (name) => { if (window.whipSound && Sfx[name]) Sfx[name](); };

  // ---------- Kabel verlegen ----------
  function rect(el) {
    const r = el.getBoundingClientRect(), w = world.getBoundingClientRect();
    return { left: r.left - w.left, right: r.right - w.left, top: r.top - w.top, bottom: r.bottom - w.top, width: r.width, height: r.height };
  }

  function measure() {
    const width = world.clientWidth;
    const wide = width >= 900;
    const kb = rect($('keyboard')), kb2 = rect($('keyboard2'));
    const first = rect(socket), end = rect(socket2);
    const size = clamp(width / 760, 0.95, 1.7);
    const perch = { x: clamp(width * 0.72, first.right + 80, width - 70), y: kb.top + 4 };
    const goal = { x: clamp(end.left + end.width / 2 + 130, 60, width - 70), y: kb2.top + 4 };
    const inner = rect(world.querySelector('.play .inner'));
    const left = Math.max(46, inner.left - 52), right = width - left;
    const stageBox = rect($('playStage'));

    const points = [perch];
    if (wide) {
      const sec = (name) => rect(world.querySelector('.' + name));
      // rechts an der Tastatur vorbei, nicht quer ueber die Tasten
      const beside = Math.min(width - 24, Math.max(right, kb.right + 30));
      points.push({ x: beside, y: perch.y + 24 });
      const play = sec('play');
      points.push({ x: beside, y: play.top - 50 }, { x: left, y: play.top + 66 });
      // hinter dem Chatfeld vorbei
      points.push({ x: left, y: stageBox.top - 20 }, { x: stageBox.left + 190, y: stageBox.bottom - 24 }, { x: left, y: stageBox.bottom + 110 });
      let side = left;
      for (const name of ['dark', 'wall', 'seen', 'record', 'catch']) {
        const s = sec(name), other = side === left ? right : left;
        points.push({ x: side, y: s.top - 56 }, { x: other, y: s.top + 64 });
        side = other;
      }
      points.push({ x: side, y: goal.y - 200 });
    }
    points.push(goal);

    // y muss streng wachsen, damit man zu jeder Hoehe genau eine Stelle findet
    let d = `M ${points[0].x} ${points[0].y}`;
    let prev = points[0];
    for (const p of points.slice(1)) {
      const y = Math.max(p.y, prev.y + 14);
      const mid = (prev.y + y) / 2;
      d += ` C ${prev.x} ${mid}, ${p.x} ${mid}, ${p.x} ${y}`;
      prev = { x: p.x, y };
    }
    svg.setAttribute('width', width);
    svg.setAttribute('height', world.scrollHeight);
    sheath.setAttribute('d', d);
    wire.setAttribute('d', d);
    svg.classList.toggle('off', !wide);
    layout = { wide, size: wide ? size * 0.82 : size * 0.75, perch, goal, length: sheath.getTotalLength(), stage: stageBox, dark: rect(world.querySelector('.dark')), first, end };
  }

  const pointAt = (length) => sheath.getPointAtLength(clamp(length, 0, layout.length));

  function lengthAtY(y) {
    let a = 0, b = layout.length;
    for (let i = 0; i < 22; i++) {
      const m = (a + b) / 2;
      if (pointAt(m).y < y) a = m;
      else b = m;
    }
    return a;
  }

  function targetLength() {
    const end = layout.goal.y - innerHeight * 0.74;
    const progress = clamp(scrollY / Math.max(1, end), 0, 1);
    if (!layout.wide) return progress > 0.5 ? layout.length : 0;
    return lengthAtY(layout.perch.y + (layout.goal.y - layout.perch.y) * progress);
  }

  // Hinterm Chatfeld ist die echte Figur zu sehen, dort verschwindet die gezeichnete
  const inside = (p, box, before, after) => p.y > box.top + before && p.y < box.bottom + after;
  const hidden = (p) => inside(p, layout.stage, -20, 60);
  const hiding = (p) => hidden(p) || inside(p, layout.dark, 40, -40);

  // ---------- Zeichnen ----------
  function fit() {
    const ratio = devicePixelRatio || 1;
    const w = Math.round(innerWidth * ratio), h = Math.round(innerHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
  }

  function key(p, size, m) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(size, size);
    Draw.mascot(ctx, { x: 0, y: 0, sx: 1, sy: 1, tilt: 0, blink: false, lookX: 0, lookY: 0, eyes: 'open', armL: 0, armR: 0, legs: 0, ...m });
    ctx.restore();
  }

  // Das Maennchen im Laufschritt, mit der aufgerollten Peitsche in der Hand
  function runner(p, size, dir, step, running) {
    const swing = running ? Math.sin(step) : 0;
    const lift = running ? Math.abs(Math.cos(step)) * 3 : Math.sin(time * 5) * 1.2;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(size * dir, size);
    ctx.lineCap = ctx.lineJoin = 'round';
    const hip = { x: 0, y: -24 - lift }, neck = { x: running ? 9 : 3, y: -48 - lift };
    const hand = { x: neck.x + 17, y: neck.y + 6 - swing * 5 };
    const lines = [
      [hip, { x: -swing * 9 + 1, y: -12 - lift / 2 }, { x: -swing * 17 - 3, y: swing > 0 ? -5 : 0 }],
      [hip, { x: swing * 9 + 4, y: -12 - lift / 2 }, { x: swing * 17 + 3, y: swing < 0 ? -5 : 0 }],
      [hip, neck],
      [neck, { x: neck.x - 11, y: neck.y + 9 }, { x: neck.x - 12 + swing * 9, y: neck.y + 20 }],
      [neck, { x: neck.x + 8, y: neck.y + 11 }, hand]
    ];
    const head = { x: neck.x + 3, y: neck.y - 11 };
    for (const [color, width] of [['#fff', 9], [DARK, 4.4]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.fillStyle = '#fffdf7';
      for (const [a, ...rest] of lines) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        for (const q of rest) ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(head.x, head.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = DARK;
    ctx.beginPath();
    ctx.arc(head.x + 3, head.y - 2, 1.6, 0, Math.PI * 2);
    ctx.arc(head.x + 7.5, head.y - 2, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7a3e1d';
    ctx.lineWidth = 3;
    for (const r of [9, 6.5]) {
      ctx.beginPath();
      ctx.arc(hand.x + 4, hand.y + 9, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    return { x: p.x + hand.x * size * dir, y: p.y + hand.y * size };
  }

  function whipLine(from, to, age) {
    const reach = Math.min(1, age / 0.14);
    const end = { x: from.x + (to.x - from.x) * reach, y: from.y + (to.y - from.y) * reach };
    ctx.strokeStyle = '#7a3e1d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.bezierCurveTo(from.x + (end.x - from.x) * 0.2, from.y - 70 * (1 - reach) - 30, end.x - (end.x - from.x) * 0.3, end.y + 34, end.x, end.y);
    ctx.stroke();
    if (age > 0.14) {
      Draw.impact(ctx, end.x, end.y, age - 0.14, 1);
      Draw.crackText(ctx, end.x, end.y - 36, age - 0.14, strings.crack);
    }
  }

  const arc = (a, b, t, height) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * height });

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    fit();
    if (!layout) measure();
    const offset = world.getBoundingClientRect();
    const screen = (p) => ({ x: p.x + offset.left, y: p.y + offset.top });

    const first = keyIn(socket);
    first.classList.toggle('wiggle', time > WIGGLE && time < JUMP);
    first.classList.toggle('gone', time >= JUMP);

    // Bewegung entlang des Kabels
    const target = time < LAND ? 0 : targetLength();
    const step = calm || !layout.wide ? target - at : (target - at) * Math.min(1, dt * 4.5);
    const before = pointAt(at);
    at += step;
    let p = pointAt(at);
    const speed = Math.abs(step) / Math.max(dt, 0.001);
    const running = !calm && layout.wide && speed > 40;
    if (Math.abs(p.x - before.x) > 0.4) facing = Math.sign(p.x - before.x);

    const size = layout.size;
    const lastKey = keyIn(socket2);
    let m = null, pos = screen(p), scale = size;

    if (time >= JUMP && time < LAND) {
      const t = (time - JUMP) / (LAND - JUMP);
      const from = { x: layout.first.left + layout.first.width / 2, y: layout.first.bottom };
      pos = screen(arc(from, layout.perch, t, 90));
      scale = 0.8 + (size - 0.8) * t;
      const tilt = t * Math.PI * 2;
      pos.y -= 30 * scale * (1 - Math.cos(tilt));
      pos.x -= Math.sin(tilt) * 30 * scale;
      m = { tilt, eyes: 'happy', armL: -14, armR: -14 };
    } else if (time >= LAND) {
      const since = time - LAND;
      const spring = since < 1 ? Math.exp(-since * 5) * Math.cos(since * 20) : 0;
      const breath = Math.sin(time * 2.6);
      m = { sx: 1 + spring * 0.3, sy: 1 - spring * 0.34 + breath * 0.02, armL: breath, armR: breath };
      if (running) {
        const phase = at / 11;
        m.tilt = facing * 0.16;
        m.legs = Math.sin(phase) > 0 ? 6 : 0;
        m.armL = Math.sin(phase) * 10;
        m.armR = -m.armL;
        m.lookX = -facing;
        m.eyes = 'wide';
        pos.y -= Math.abs(Math.sin(phase)) * 7;
      } else {
        m.lookX = clamp((pointer.x - pos.x) / 220, -1, 1);
        m.lookY = clamp((pointer.y - pos.y + 34 * size) / 160, -1, 1);
        if (time > nextBlink + 0.13) nextBlink = time + 2 + Math.random() * 3;
        m.blink = time > nextBlink;
      }
      if (time - hopAt < 0.5) pos.y -= Math.sin((time - hopAt) / 0.5 * Math.PI) * 46;
      if (time < duckUntil) Object.assign(m, { sy: 0.34, sx: 1.28, eyes: 'wide', blink: false });
      if (time - flinchAt < 0.5) Object.assign(m, { sy: 0.7, sx: 1.18, eyes: 'squint' });
    }

    // unten eingefangen
    if (caught) {
      const age = time - caught.at;
      const hole = screen({ x: layout.end.left + layout.end.width / 2, y: layout.end.bottom });
      if (age < 0.65) {
        const t = age / 0.65;
        pos = arc(pos, hole, t, 120);
        scale = size + (0.8 - size) * t;
        m = { eyes: 'wide', tilt: t * Math.PI * 2, armL: -14, armR: -14 };
      } else if (age < 5) {
        if (lastKey.classList.contains('gone')) say(strings.chase.caught, 2.4);
        lastKey.classList.remove('gone');
        lastKey.classList.toggle('wiggle', age > 4);
        m = null;
        pos = { x: hole.x, y: hole.y - 50 };
      } else {
        caught = null;
        lastKey.classList.add('gone');
        lastKey.classList.remove('wiggle');
        hopAt = time;
        say(strings.chase.again);
      }
    }

    const away = layout.wide && time >= LAND && !caught && hiding(p);
    if (!broke && time >= JUMP) { broke = true; if (!calm) breakout(); }
    if (!landed && time >= LAND) { landed = true; puff(layout.perch.x, layout.perch.y, 20); }

    // das Maennchen
    const chaserTarget = at - BEHIND;
    const chaserBefore = pointAt(chaserAt);
    chaserAt += (Math.max(0, chaserTarget) - chaserAt) * Math.min(1, dt * 5);
    const q = pointAt(chaserAt);
    const chasing = Math.abs(q.y - chaserBefore.y) / Math.max(dt, 0.001) > 25 || Math.abs(q.x - chaserBefore.x) / Math.max(dt, 0.001) > 25;
    if (Math.abs(q.x - chaserBefore.x) > 0.4) chaserFacing = Math.sign(q.x - chaserBefore.x);
    else if (!chasing && Math.abs(p.x - q.x) > 4) chaserFacing = Math.sign(p.x - q.x);

    if (layout.wide && chaserAt > 120 && !hidden(q)) {
      const where = screen(q);
      const hand = runner(where, size * 0.95, chaserFacing, chaserAt / 13, chasing);
      // wenn beide stehen, holt er ab und zu aus
      if (!chasing && !running && !caught && !away && time > nextCrack) {
        nextCrack = time + 6 + Math.random() * 5;
        crack = { at: time };
        flinchAt = time + 0.16;
        beep('crack');
        say(strings.chase.whip, 1.2);
      }
      if (crack && time - crack.at < 0.7) whipLine(hand, { x: pos.x, y: pos.y - 30 * scale }, time - crack.at);
    }

    // Fahrtwind
    if (m && running && !away) {
      ctx.strokeStyle = 'rgba(255, 210, 63, 0.9)';
      ctx.lineCap = 'round';
      const dx = p.x - before.x, dy = p.y - before.y, d = Math.hypot(dx, dy) || 1;
      for (const [off, len, w] of [[-18, 46, 4], [4, 66, 3], [24, 34, 4]]) {
        const sx = pos.x - (dx / d) * 40 * scale - (dy / d) * off * scale;
        const sy = pos.y - 30 * scale - (dy / d) * 40 * scale + (dx / d) * off * scale;
        const stretch = Math.min(1.6, speed / 500);
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - (dx / d) * len * stretch, sy - (dy / d) * len * stretch);
        ctx.stroke();
      }
    }
    for (let i = dust.length - 1; i >= 0; i--) {
      const g = dust[i];
      g.age += dt;
      if (g.age > 0.6) { dust.splice(i, 1); continue; }
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.vx *= 0.9;
      g.vy *= 0.9;
      const at2 = screen(g);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.9 * (1 - g.age / 0.6)})`;
      ctx.strokeStyle = `rgba(21, 18, 31, ${0.5 * (1 - g.age / 0.6)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(at2.x, at2.y, g.r * (0.6 + g.age), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (m && time >= JUMP && !away) key(pos, scale, m);
    if (bubble && !away && time - bubble.at < bubble.life) {
      Draw.bubble(ctx, bubble.text, clamp(pos.x, 100, innerWidth - 100), pos.y - 66 * scale, time - bubble.at, bubble.life);
    }
    spot = away || !m ? null : { x: pos.x, y: pos.y, size: scale };
    requestAnimationFrame(frame);
  }

  let spot = null;

  // ---------- Bedienung ----------
  window.addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; });
  const keys = (code) => document.querySelectorAll(`.key[data-code="${CSS.escape(code)}"]`);
  window.addEventListener('keydown', (e) => {
    keys(e.code).forEach((k) => k.classList.add('down'));
    if (e.code === 'Escape' && time >= LAND) {
      duckUntil = time + 1.6;
      say(strings.hero.ducks);
      window.dispatchEvent(new CustomEvent('whipcap:kick', { detail: { x: innerWidth / 2, y: innerHeight * 0.4, power: 380 } }));
    }
  });
  window.addEventListener('keyup', (e) => keys(e.code).forEach((k) => k.classList.remove('down')));
  window.addEventListener('blur', () => document.querySelectorAll('.key.down').forEach((k) => k.classList.remove('down')));
  document.addEventListener('pointerdown', (e) => {
    const k = e.target.closest && e.target.closest('.key[data-code]');
    if (!k) return;
    k.classList.add('down');
    setTimeout(() => k.classList.remove('down'), 140);
  });
  socket.addEventListener('click', () => { if (time >= LAND) say(strings.hero.socket); });
  // die Zeichenflaeche ist durchklickbar, darum der Treffer-Test hier
  document.addEventListener('click', (e) => {
    if (!spot || time < LAND || e.target.closest('a, button, input')) return;
    if (Math.abs(e.clientX - spot.x) > 40 * spot.size || e.clientY > spot.y || e.clientY < spot.y - 60 * spot.size) return;
    hopAt = time;
    puff(pointAt(at).x, pointAt(at).y);
    say(strings.chase.poke[pokes++ % strings.chase.poke.length]);
    beep('squeak');
  });

  function capture() {
    if (!caught) caught = { at: time };
  }
  $('catchButton').addEventListener('click', capture);
  socket2.addEventListener('click', capture);

  keyIn(socket2).classList.add('gone');
  new ResizeObserver(() => { layout = null; }).observe(world);
  window.addEventListener('resize', () => { layout = null; });
  document.fonts.ready.then(() => { layout = null; });
  requestAnimationFrame(frame);
})();
