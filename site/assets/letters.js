'use strict';
// Die Ueberschrift fuellt die Breite, und jeder Buchstabe kann weggeschleudert werden.
// Andere Skripte loesen das mit dem Ereignis "whipcap:kick" aus: { x, y, power } im Fenster.
(function () {
  const h1 = document.querySelector('.escape h1');
  const lines = [...h1.children];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  h1.setAttribute('aria-label', lines.map((l) => l.textContent).join(' '));

  const letters = [];
  for (const line of lines) {
    const words = line.textContent.split(' ');
    line.textContent = '';
    line.setAttribute('aria-hidden', 'true');
    words.forEach((word, i) => {
      const box = document.createElement('span');
      box.className = 'word';
      for (const char of word) {
        const el = document.createElement('span');
        el.className = 'letter';
        el.textContent = char;
        box.append(el);
        letters.push({ el, x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0, since: 9 });
      }
      if (i) line.append(' ');
      line.append(box);
    });
  }

  // So gross wie moeglich: die laengere Zeile fuellt den Platz, hoechstens ein Sechstel der Fensterhoehe.
  // Auf schmalen Bildschirmen duerfen die Zeilen umbrechen, dort zaehlt das laengste Wort.
  function fit() {
    h1.style.fontSize = '100px';
    const narrow = innerWidth < 640;
    const widest = Math.max(...lines.map((l) => {
      const words = [...l.querySelectorAll('.word')].map((el) => el.offsetWidth);
      return narrow ? Math.max(...words) : words.reduce((a, b) => a + b, 0) + (words.length - 1) * 24;
    }));
    const size = Math.min((h1.clientWidth / widest) * 98, innerHeight * 0.165, 190);
    h1.style.fontSize = `${Math.max(28, size)}px`;
  }
  fit();
  document.fonts.ready.then(fit);
  window.addEventListener('resize', fit);

  let running = false, last = 0;

  function frame(now) {
    const dt = Math.min(0.032, (now - last) / 1000);
    last = now;
    let moving = false;
    for (const l of letters) {
      l.since += dt;
      if (l.since < 0.5) {
        l.vy += 1500 * dt; // erst fliegen
      } else {
        const k = 120, damp = 11; // dann zurueck an den Platz federn
        l.vx += (-k * l.x - damp * l.vx) * dt;
        l.vy += (-k * l.y - damp * l.vy) * dt;
        l.vr += (-k * l.r - damp * l.vr) * dt;
      }
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      l.r += l.vr * dt;
      const rest = l.since > 0.5 && Math.abs(l.x) + Math.abs(l.y) + Math.abs(l.r) < 0.6 && Math.abs(l.vx) + Math.abs(l.vy) < 6;
      if (rest) l.x = l.y = l.r = l.vx = l.vy = l.vr = 0;
      else moving = true;
      l.el.style.transform = rest ? '' : `translate(${l.x}px, ${l.y}px) rotate(${l.r}deg)`;
    }
    running = moving;
    if (moving) requestAnimationFrame(frame);
  }

  function kick(x, y, power, reach = 900) {
    if (calm) return;
    for (const l of letters) {
      const box = l.el.getBoundingClientRect();
      const dx = box.left + box.width / 2 - x, dy = box.top + box.height / 2 - y;
      const force = power * Math.max(0, 1 - Math.hypot(dx, dy) / reach);
      if (!force) continue;
      l.vx += Math.sign(dx || 1) * force * (0.25 + Math.random() * 0.5);
      l.vy -= force * (0.5 + Math.random() * 0.8);
      l.vr += (Math.random() - 0.5) * force * 1.4;
      l.since = 0;
    }
    if (!running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    }
  }

  window.addEventListener('whipcap:kick', (e) => kick(e.detail.x, e.detail.y, e.detail.power));
  h1.addEventListener('pointerdown', (e) => kick(e.clientX, e.clientY, 620, 260));
})();
