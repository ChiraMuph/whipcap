'use strict';
// Fahndungsfoto und Verbrecherkartei: die Pannen vor der Messwand, mit dem Zeichencode des Overlays
(function () {
  const strings = JSON.parse(document.getElementById('strings').textContent);
  const EDGE = '#3b3f63', SIDE = '#b9bfda', INK = '#15121f';
  const base = { x: 0, y: 0, sx: 1, sy: 1, tilt: 0, blink: false, lookX: 0, lookY: 0, eyes: 'open', armL: 0, armR: 0, legs: 0 };
  const dot = (ctx, x, y, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };

  const scenes = [
    // Die Lupe: ein Kreis am Stiel statt einer Hand
    (ctx) => {
      ctx.scale(2.4, 2.4);
      Draw.mascot(ctx, { ...base, tilt: 0.07 });
      ctx.strokeStyle = EDGE;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(30, -22);
      ctx.lineTo(12, -34);
      ctx.stroke();
      dot(ctx, 11, -35, 9, EDGE);
      dot(ctx, 11, -35, 5.5, SIDE);
    },
    // Wo sind seine Beine?
    (ctx) => {
      ctx.scale(2, 2);
      const pose = { lean: 7, crouch: 2, handX: -17, handY: 22, headDx: -3, headDy: 5, bend: -1, sit: 1 };
      const skeleton = Draw.stickSkeleton(pose, 10, 0);
      Draw.stickman(ctx, skeleton, { blink: true, look: 0, fierce: false });
      new Whip(skeleton.grip, 0, 400).draw(ctx);
    },
    // Haende ohne Arme
    (ctx) => {
      ctx.scale(2.4, 2.4);
      Draw.mascot(ctx, base);
      ctx.fillStyle = '#e8eaf6';
      for (const [x, y, w, h] of [[-33.5, -33, 4.5, 14], [29, -33, 4.5, 14], [-16, -9.5, 10, 4.5], [6, -9.5, 10, 4.5]]) ctx.fillRect(x, y, w, h);
      dot(ctx, -37, -26, 3.8, EDGE);
      dot(ctx, 37, -26, 3.8, EDGE);
    }
  ];

  // Messwand mit Hoehen in Tasteneinheiten
  function wall(ctx, width, ground) {
    ctx.fillStyle = '#e8eaf6';
    ctx.fillRect(0, 0, width, ground + 20);
    ctx.font = '700 11px Atkinson, sans-serif';
    ctx.textBaseline = 'bottom';
    for (let i = 1; i <= 6; i++) {
      const y = ground - i * 32;
      ctx.fillStyle = '#c3c8e4';
      ctx.fillRect(0, y, width, i % 2 ? 1 : 2);
      ctx.fillStyle = '#6a6f96';
      ctx.fillText(`${(i / 2).toLocaleString(document.documentElement.lang)}u`, 6, y - 1);
    }
  }

  // Tafel, die bei Verbrecherfotos unten steht
  function board(ctx, width, y, text) {
    ctx.fillStyle = INK;
    ctx.fillRect(0, y, width, ctx.canvas.height - y);
    ctx.fillStyle = '#fff';
    ctx.font = '800 26px Anybody, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, width / 2, y + (ctx.canvas.height - y) / 2 + 1);
    ctx.textAlign = 'left';
  }

  function draw() {
    for (const canvas of document.querySelectorAll('[data-mug]')) {
      const ctx = canvas.getContext('2d');
      const poster = canvas.dataset.mug === 'wanted';
      const { width, height } = canvas;
      const ground = poster ? height - 22 : height - 70;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);
      wall(ctx, width, ground);
      ctx.save();
      ctx.translate(width / 2 + (canvas.dataset.mug === '1' ? 10 : 0), ground);
      if (poster) {
        ctx.scale(2.6, 2.6);
        Draw.mascot(ctx, { ...base, lookX: 0.9, armL: 4, armR: 4 });
      } else {
        scenes[Number(canvas.dataset.mug)](ctx);
      }
      ctx.restore();
      if (!poster) board(ctx, width, height - 52, `${strings.attempt} ${Number(canvas.dataset.mug) + 1}`);
    }
  }

  draw();
  document.fonts.ready.then(draw);
})();
