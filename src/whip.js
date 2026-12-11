'use strict';
// Peitsche als Punktkette. Im Leerlauf aufgerollt in der Hand; beim Ausholen und
// Hieb wird die Form gefuehrt, damit die Spitze immer genau trifft.
(function (root) {
  const COUNT = 64;
  const REST = 300; // Laenge in Ruhe
  const LOOP = 17;  // Radius der aufgerollten Schlaufen

  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp01 = (t) => Math.max(0, Math.min(1, t));
  const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };

  class Whip {
    constructor(anchor, ground, width) {
      this.ground = ground;
      this.width = width;
      this.pts = [];
      for (let i = 0; i < COUNT; i++) this.pts.push(this._coilPoint(i, anchor, 0));
      this.from = null;
    }

    get tip() { return this.pts[COUNT - 1]; }

    // Form der aufgerollten Peitsche: kurzes Stueck, 2,5 Schlaufen, baumelndes Ende
    _coilPoint(i, anchor, time) {
      const a = (i / (COUNT - 1)) * REST;
      const lead = 8, loops = 2.5 * Math.PI * 2 * LOOP;
      let x, y;
      if (a <= lead) {
        x = anchor.x;
        y = anchor.y + a;
      } else {
        const theta = Math.min(a - lead, loops) / LOOP;
        const turn = theta / (Math.PI * 2);
        const r = LOOP + turn * 1.6;
        x = anchor.x - turn * 2.2 - Math.sin(theta) * r;
        y = anchor.y + lead + LOOP - Math.cos(theta) * r;
        if (a - lead > loops) y += a - lead - loops;
      }
      x += Math.sin(time * 1.7) * 2.2 * ((y - anchor.y) / 40);
      return { x, y: Math.min(y, this.ground) };
    }

    // Leerlauf und Einholen nach dem Hieb
    coil(anchor, time, dt) {
      const k = Math.min(1, dt * 11);
      this.pts.forEach((q, i) => {
        const to = this._coilPoint(i, anchor, time);
        const w = i ? k : 1;
        q.x = lerp(q.x, to.x, w);
        q.y = lerp(q.y, to.y, w);
      });
    }

    snapshot() {
      this.from = this.pts.map((q) => ({ x: q.x, y: q.y }));
    }

    _place(i, x, y) {
      const q = this.pts[i];
      q.x = x;
      q.y = Math.min(y, this.ground);
    }

    // Ausholen: Schnur schwingt in einem Bogen nach hinten, Spitze folgt verzoegert
    windup(anchor, t) {
      const c1 = { x: anchor.x + 22, y: anchor.y - 50 };
      const c2 = { x: anchor.x + 54, y: this.ground - 152 };
      const end = { x: anchor.x + 10, y: this.ground - 30 };
      for (let i = 0; i < COUNT; i++) {
        const s = i / (COUNT - 1);
        const u = 1 - s;
        const bx = u * u * u * anchor.x + 3 * u * u * s * c1.x + 3 * u * s * s * c2.x + s * s * s * end.x;
        const by = u * u * u * anchor.y + 3 * u * u * s * c1.y + 3 * u * s * s * c2.y + s * s * s * end.y;
        const w = smooth((t - s * 0.35) / 0.65);
        const f = this.from[i];
        this._place(i, i ? lerp(f.x, Math.min(bx, this.width - 7), w) : anchor.x, i ? lerp(f.y, by, w) : anchor.y);
      }
    }

    // Hieb: eine Schlaufe rollt sich vom Griff bis zum Ziel ab
    strike(anchor, target, t) {
      const dx = target.x - anchor.x, dy = target.y - anchor.y;
      const dist = Math.hypot(dx, dy);
      const ux = dx / dist, uy = dy / dist;
      let nx = -uy, ny = ux;
      if (ny > 0) { nx = -nx; ny = -ny; }
      const front = Math.pow(clamp01(t), 1.35) * dist;
      const radius = Math.min(40, dist * 0.05) * (1 - t) + 4;
      const blend = smooth(t / 0.3);
      for (let i = 0; i < COUNT; i++) {
        const a = (i / (COUNT - 1)) * dist;
        let along = a;
        let up = Math.sin((a / dist) * Math.PI * 2 - t * 9) * 5 * (1 - t);
        const extra = a - front;
        if (extra > 0) {
          if (extra < Math.PI * radius) {
            along = front + Math.sin(extra / radius) * radius;
            up += (1 - Math.cos(extra / radius)) * radius;
          } else {
            along = front - (extra - Math.PI * radius);
            up += 2 * radius;
          }
        }
        const x = anchor.x + ux * along + nx * up;
        const y = anchor.y + uy * along + ny * up;
        const f = this.pts[i];
        this._place(i, i ? lerp(f.x, Math.min(x, this.width - 7), t >= 1 ? 1 : blend) : x, i ? lerp(f.y, y, t >= 1 ? 1 : blend) : y);
      }
    }

    draw(ctx) {
      const p = this.pts;
      const path = (from, to) => {
        ctx.beginPath();
        ctx.moveTo(p[from].x, p[from].y);
        for (let i = from + 1; i < to; i++) {
          ctx.quadraticCurveTo(p[i].x, p[i].y, (p[i].x + p[i + 1].x) / 2, (p[i].y + p[i + 1].y) / 2);
        }
        ctx.lineTo(p[to].x, p[to].y);
      };
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const parts = [[0, 22, 3.8], [21, 43, 2.7], [42, COUNT - 1, 1.7]];
      ctx.strokeStyle = 'rgba(255,248,235,0.92)';
      for (const [a, b, w] of parts) { ctx.lineWidth = w + 2.6; path(a, b); ctx.stroke(); }
      ctx.strokeStyle = '#4a2a16';
      for (const [a, b, w] of parts) { ctx.lineWidth = w; path(a, b); ctx.stroke(); }

      // Quaste an der Spitze
      const tip = p[COUNT - 1], prev = p[COUNT - 6];
      const ang = Math.atan2(tip.y - prev.y, tip.x - prev.x);
      for (const spread of [-0.5, 0, 0.5]) {
        ctx.beginPath();
        ctx.moveTo(tip.x, tip.y);
        ctx.lineTo(tip.x + Math.cos(ang + spread) * 7, Math.min(this.ground + 1, tip.y + Math.sin(ang + spread) * 7));
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = 'rgba(255,248,235,0.92)';
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#4a2a16';
        ctx.stroke();
      }
    }
  }

  root.Whip = Whip;
})(window);
