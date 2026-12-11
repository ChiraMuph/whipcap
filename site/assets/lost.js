'use strict';
// 404: die leere Fassung, und die Taste rennt davon
(function () {
  const canvas = document.getElementById('runner');
  const ctx = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function frame(now) {
    const t = now / 1000;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#15121f';
    ctx.strokeStyle = '#2536c4';
    ctx.lineWidth = 4;
    ctx.setLineDash([9, 7]);
    ctx.beginPath();
    ctx.roundRect(40, 92, 96, 96, 14);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    const run = calm ? 0.45 : (t * 0.22) % 1.25;
    const x = 190 + run * 560;
    const m = {
      x, y: 188 - (calm ? 0 : Math.abs(Math.sin(t * 13)) * 8), sx: 1, sy: 1, tilt: 0.14, blink: false,
      lookX: -1, lookY: 0, eyes: 'wide', armL: Math.sin(t * 13) * 9, armR: -Math.sin(t * 13) * 9,
      legs: Math.sin(t * 13) > 0 ? 5 : 0
    };
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.scale(1.5, 1.5);
    ctx.translate(-m.x, -m.y);
    Draw.mascot(ctx, m);
    ctx.restore();
    if (!calm) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
