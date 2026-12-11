'use strict';
// Figuren und Effekte. Alle Masse in logischen Pixeln (Buehne 560 x 170).
(function (root) {
  const DARK = '#1d1b19';
  const RIM = 'rgba(255,250,240,0.95)';
  // Tastenkappe
  const CAP_TOP = '#f4f5fb';
  const CAP_SIDE = '#b9bfda';
  const CAP_EDGE = '#3b3f63';

  // Mittelgelenk zweier Knochen (bend = Richtung des Knicks)
  function joint(a, b, l1, l2, bend) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01) || 0.01;
    const base = Math.atan2(dy, dx);
    const ang = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
    return { x: a.x + Math.cos(base + ang * bend) * l1, y: a.y + Math.sin(base + ang * bend) * l1 };
  }

  function stickSkeleton(pose, x, ground) {
    const sit = pose.sit || 0; // 1 = sitzt am Boden, Beine nach vorn
    const hip = { x: x + pose.lean * 0.25, y: ground - 39 + pose.crouch + sit * 29 };
    const neck = { x: hip.x + pose.lean, y: hip.y - 33 };
    const shoulder = { x: neck.x - pose.lean * 0.12, y: neck.y + 5 };
    const head = { x: neck.x + pose.lean * 0.3 + pose.headDx, y: neck.y - 12.5 + pose.headDy };
    const hand = { x: shoulder.x + pose.handX, y: shoulder.y + pose.handY };
    const elbow = joint(shoulder, hand, 20, 20, pose.bend);
    const other = { x: shoulder.x + 17 - pose.lean * 0.5 - sit * 30, y: shoulder.y + 29 + pose.crouch * 0.3 };
    const otherElbow = joint(shoulder, other, 18, 18, -1);
    const footL = { x: x - 17 - sit * 13, y: ground };
    const footR = { x: x + 15 - sit * 35, y: ground };
    const kneeL = joint(hip, footL, 21, 21, 1);
    const kneeR = joint(hip, footR, 21, 21, sit > 0.5 ? 1 : -1);
    // Griff zeigt in Verlaengerung des Unterarms
    const fx = hand.x - elbow.x, fy = hand.y - elbow.y;
    const fl = Math.hypot(fx, fy) || 1;
    const grip = { x: hand.x + (fx / fl) * 13, y: hand.y + (fy / fl) * 13 };
    return { hip, neck, shoulder, head, hand, elbow, other, otherElbow, footL, footR, kneeL, kneeR, grip };
  }

  function stickman(ctx, s, face) {
    const limbs = [
      [s.hip, s.neck],
      [s.hip, s.kneeL, s.footL, { x: s.footL.x - 6, y: s.footL.y }],
      [s.hip, s.kneeR, s.footR, { x: s.footR.x - 6, y: s.footR.y }],
      [s.shoulder, s.otherElbow, s.other],
      [s.shoulder, s.elbow, s.hand]
    ];
    const strokeAll = () => {
      for (const limb of limbs) {
        ctx.beginPath();
        ctx.moveTo(limb[0].x, limb[0].y);
        for (const p of limb.slice(1)) ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(s.head.x, s.head.y, 12, 0, Math.PI * 2);
      ctx.stroke();
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = RIM;
    ctx.lineWidth = 7.5;
    strokeAll();

    // Kopf hell fuellen, damit das Gesicht immer lesbar ist
    ctx.fillStyle = '#fdf8ee';
    ctx.beginPath();
    ctx.arc(s.head.x, s.head.y, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = DARK;
    ctx.lineWidth = 3.6;
    strokeAll();

    // Gesicht (schaut nach links)
    const hx = s.head.x - 3 + face.look, hy = s.head.y - 2;
    ctx.fillStyle = DARK;
    ctx.lineWidth = 1.7;
    for (const ex of [-4, 3]) {
      if (face.blink) {
        ctx.beginPath();
        ctx.moveTo(hx + ex - 1.8, hy);
        ctx.lineTo(hx + ex + 1.8, hy);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(hx + ex, hy, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (face.fierce) {
      ctx.beginPath();
      ctx.moveTo(hx - 7, hy - 6); ctx.lineTo(hx - 2, hy - 3.5);
      ctx.moveTo(hx + 7, hy - 6); ctx.lineTo(hx + 2, hy - 3.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(hx - 0.5, hy + 7, 3, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(hx - 4, hy + 6.5);
      ctx.quadraticCurveTo(hx, hy + 8.5, hx + 4, hy + 5);
      ctx.stroke();
    }

    if (face.santa) santaHat(ctx, s.head.x, s.head.y - 8, 23);

    // Peitschengriff
    ctx.strokeStyle = RIM;
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(s.hand.x, s.hand.y); ctx.lineTo(s.grip.x, s.grip.y); ctx.stroke();
    ctx.strokeStyle = '#6b3b1f';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = DARK;
    ctx.beginPath(); ctx.arc(s.hand.x, s.hand.y, 3.2, 0, Math.PI * 2); ctx.fill();
  }

  // Muetze mit der Unterkante bei (x, y), Zipfel haengt nach rechts
  function santaHat(ctx, x, y, w) {
    ctx.save();
    ctx.translate(x, y);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-w * 0.45, 0);
    ctx.quadraticCurveTo(-w * 0.15, -w * 0.85, w * 0.3, -w * 0.6);
    ctx.lineTo(w * 0.68, -w * 0.18);
    ctx.lineTo(w * 0.34, -w * 0.3);
    ctx.lineTo(w * 0.45, 0);
    ctx.closePath();
    ctx.fillStyle = '#d8342c';
    ctx.strokeStyle = DARK;
    ctx.lineWidth = 1.6;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath();
    ctx.roundRect(-w * 0.52, -2.5, w * 1.04, 6, 3);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w * 0.7, -w * 0.15, Math.max(3, w * 0.11), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Kurzer Arm mit Handschuh; erst heller Saum, dann dunkel, damit er ueberall sichtbar ist
  function limb(ctx, from, to, hand) {
    ctx.lineCap = 'round';
    for (const [color, extra] of [[RIM, 3.4], [CAP_EDGE, 0]]) {
      ctx.strokeStyle = ctx.fillStyle = color;
      ctx.lineWidth = 4 + extra;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(to.x, to.y, hand + extra / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Umriss der Tastenkappe: unten breiter als oben, runde Ecken
  function capShape(ctx) {
    ctx.beginPath();
    ctx.moveTo(-17, -51);
    ctx.lineTo(17, -51);
    ctx.quadraticCurveTo(23, -51, 24, -45);
    ctx.lineTo(28.5, -18);
    ctx.quadraticCurveTo(30, -12, 23, -12);
    ctx.lineTo(-23, -12);
    ctx.quadraticCurveTo(-30, -12, -28.5, -18);
    ctx.lineTo(-24, -45);
    ctx.quadraticCurveTo(-23, -51, -17, -51);
    ctx.closePath();
  }

  // Die Figur: eine Taste mit zwei Beinen.
  // m: { x, y, sx, sy, tilt, blink, lookX, lookY, eyes: 'open'|'wide'|'squint'|'focus'|'happy',
  //      armL, armR, legs, helmet, santa, glasses, facepalm }
  function mascot(ctx, m) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.tilt);
    ctx.scale(m.sx, m.sy);

    capShape(ctx);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = RIM;
    ctx.lineWidth = 6;
    ctx.stroke();
    // Arme und Beine setzen am Rand an und liegen hinter der Kappe
    limb(ctx, { x: -24, y: -28 }, { x: -36, y: -26 + m.armL }, 3.6);
    if (!m.facepalm) limb(ctx, { x: 24, y: -28 }, { x: 36, y: -26 + m.armR }, 3.6);
    limb(ctx, { x: -10, y: -14 }, { x: -11, y: -2.5 }, 3);
    limb(ctx, { x: 10, y: -14 }, { x: 11, y: -2.5 - m.legs }, 3);

    capShape(ctx);
    ctx.fillStyle = CAP_SIDE;
    ctx.fill();
    ctx.strokeStyle = CAP_EDGE;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // Mulde oben: dort sitzt das Gesicht
    ctx.beginPath();
    ctx.roundRect(-22, -48, 44, 31, 7);
    ctx.fillStyle = CAP_TOP;
    ctx.fill();
    ctx.fillStyle = CAP_EDGE;
    ctx.font = '700 6px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('esc', -19, -43);

    const eyeY = -34;
    for (const [i, ex] of [-10, 10].entries()) {
      if (m.eyes === 'happy' || m.eyes === 'squint') {
        // ^ ^ beziehungsweise > <
        const dir = i === 0 ? 1 : -1;
        const points = m.eyes === 'happy'
          ? [[ex - 5, eyeY + 2], [ex, eyeY - 3], [ex + 5, eyeY + 2]]
          : [[ex - 4 * dir, eyeY - 5], [ex + 3 * dir, eyeY], [ex - 4 * dir, eyeY + 5]];
        ctx.strokeStyle = DARK;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(...points[0]);
        ctx.lineTo(...points[1]);
        ctx.lineTo(...points[2]);
        ctx.stroke();
        continue;
      }
      const wide = m.eyes === 'wide';
      const w = wide ? 13 : 10;
      const h = m.blink ? 2.4 : wide ? 16 : m.eyes === 'focus' ? 8 : 13;
      ctx.beginPath();
      ctx.roundRect(ex - w / 2, eyeY - h / 2, w, h, Math.min(w, h) / 2);
      ctx.fillStyle = m.blink ? DARK : '#fff';
      ctx.fill();
      if (m.blink) continue;
      ctx.strokeStyle = DARK;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      const ps = wide ? 2.4 : 3.6; // Pupillenradius
      const maxX = Math.max(0, w / 2 - ps - 0.6), maxY = Math.max(0, h / 2 - ps - 0.6);
      const px = ex + m.lookX * maxX, py = eyeY + m.lookY * maxY;
      ctx.fillStyle = DARK;
      ctx.beginPath();
      ctx.arc(px, py, ps, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(px - 1.6, py - 1.8, 1.8, 1.8);
    }

    if (m.eyes === 'happy') {
      ctx.fillStyle = DARK;
      ctx.beginPath();
      ctx.arc(0, -25, 5, 0, Math.PI);
      ctx.fill();
    } else if (m.eyes === 'wide' || m.eyes === 'squint') {
      ctx.fillStyle = DARK;
      ctx.beginPath();
      ctx.ellipse(0, -21, 3.6, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (m.helmet) {
      ctx.beginPath();
      ctx.arc(0, -49, 21, Math.PI, 0);
      ctx.rect(-26, -49, 52, 4);
      ctx.strokeStyle = RIM;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = '#7a5a00';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffcc1f';
      ctx.fill();
      ctx.fillStyle = '#fff2b0';
      ctx.fillRect(-3, -68, 6, 17);
    } else if (m.santa) {
      santaHat(ctx, 0, -49, 38);
    }
    if (m.glasses) {
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const ex of [-10, 10]) ctx.roundRect(ex - 8, eyeY - 8, 16, 16, 6);
      ctx.moveTo(-2, eyeY - 2);
      ctx.lineTo(2, eyeY - 2);
      ctx.moveTo(-18, eyeY - 2);
      ctx.lineTo(-25, eyeY - 5);
      ctx.moveTo(18, eyeY - 2);
      ctx.lineTo(25, eyeY - 5);
      ctx.strokeStyle = DARK;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (m.facepalm) {
      // Mund nach unten, eine Hand vor einem Auge
      ctx.strokeStyle = DARK;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-3, -19, 5, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      limb(ctx, { x: 29, y: -20 }, { x: 18, y: -28 }, 2);
      // flache Hand mit Fingern
      ctx.save();
      ctx.translate(10, -33);
      ctx.rotate(-0.3);
      ctx.beginPath();
      ctx.roundRect(-10, -8, 22, 16, 7);
      for (const y of [-3, 2]) {
        ctx.moveTo(-10, y);
        ctx.lineTo(-1, y);
      }
      ctx.fillStyle = CAP_SIDE;
      ctx.strokeStyle = CAP_EDGE;
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function cookie(ctx, x, y, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
    ctx.strokeStyle = RIM;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#d8a15a';
    ctx.strokeStyle = '#6b3b1f';
    ctx.lineWidth = 1.6;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4a2711';
    for (const [dx, dy] of [[-3, -3], [3, -1], [-1, 3], [4, 4], [-5, 1]]) {
      ctx.beginPath();
      ctx.arc(dx, dy, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Zahnrad: Claude laesst gerade einen Befehl laufen
  function gear(ctx, x, y, time) {
    ctx.save();
    ctx.translate(x, y);
    star(ctx, 0, 0, 10, 7, 8, time * 2.4);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = RIM;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#9aa7b4';
    ctx.strokeStyle = DARK;
    ctx.lineWidth = 1.6;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = '#fffdf7';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Stoppuhr-Schildchen, rechtsbuendig an x
  function timer(ctx, x, y, text) {
    ctx.save();
    ctx.font = '700 10.5px Consolas, monospace';
    const w = ctx.measureText(text).width + 10;
    ctx.beginPath();
    ctx.roundRect(x - w, y - 15, w, 15, 5);
    ctx.fillStyle = 'rgba(28,27,25,0.85)';
    ctx.strokeStyle = RIM;
    ctx.lineWidth = 1.2;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fffdf7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x - w / 2, y - 7);
    ctx.restore();
  }

  function keyboard(ctx, x, y, time) {
    ctx.fillStyle = '#2f2d2a';
    ctx.strokeStyle = RIM;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x - 30, y - 12, 60, 13, 3);
    ctx.stroke();
    ctx.fill();
    const hot = Math.floor(time * 23) % 18;
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = i === hot || i === (hot + 7) % 18 ? '#ffd166' : '#d8d4ca';
      ctx.fillRect(x - 26 + (i % 9) * 6, y - 10 + Math.floor(i / 9) * 5, 4, 3);
    }
  }

  function star(ctx, x, y, outer, inner, points, rot) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 ? inner : outer;
      const a = rot + (i * Math.PI) / points;
      ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
  }

  function impact(ctx, x, y, age, size = 1) {
    if (age < 0 || age > 0.35) return;
    const grow = Math.min(1, age / 0.06) * size;
    ctx.save();
    ctx.globalAlpha = 1 - Math.max(0, (age - 0.15) / 0.2);
    star(ctx, x, y, 26 * grow, 10 * grow, 9, age * 3);
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = DARK;
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
    star(ctx, x, y, 13 * grow, 5 * grow, 7, -age * 4);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.restore();
  }

  function crackText(ctx, x, y, age, text = 'CRACK!') {
    if (age > 0.6) return;
    const pop = age < 0.12 ? 0.5 + (age / 0.12) * 0.75 : 1.25 - Math.min(0.25, (age - 0.12) * 2);
    ctx.save();
    ctx.globalAlpha = 1 - Math.max(0, (age - 0.4) / 0.2);
    ctx.translate(x, y - age * 14);
    ctx.rotate(-0.16);
    ctx.scale(pop, pop);
    ctx.font = '900 17px "Segoe UI Black", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = DARK;
    ctx.lineWidth = 5;
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  function bubble(ctx, text, anchorX, bottom, age, life) {
    if (age < 0 || age > life) return;
    const pop = Math.min(1, age / 0.14);
    ctx.save();
    ctx.globalAlpha = Math.min(1, (life - age) / 0.25);
    ctx.font = '600 11.5px "Segoe UI", sans-serif';
    const w = ctx.measureText(text).width + 18;
    const h = 22;
    const x = Math.max(5, anchorX - w / 2);
    const y = bottom - h;
    ctx.translate(anchorX, bottom + 7);
    ctx.scale(0.6 + 0.4 * pop, 0.6 + 0.4 * pop);
    ctx.translate(-anchorX, -(bottom + 7));
    ctx.beginPath();
    ctx.moveTo(x + 9, y);
    ctx.arcTo(x + w, y, x + w, y + h, 9);
    ctx.arcTo(x + w, y + h, x, y + h, 9);
    ctx.lineTo(anchorX + 6, y + h);
    ctx.lineTo(anchorX - 2, y + h + 8);
    ctx.lineTo(anchorX - 6, y + h);
    ctx.arcTo(x, y + h, x, y, 9);
    ctx.arcTo(x, y, x + w, y, 9);
    ctx.closePath();
    ctx.fillStyle = '#fffdf7';
    ctx.strokeStyle = DARK;
    ctx.lineWidth = 1.8;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = DARK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + w / 2, y + h / 2 + 0.5);
    ctx.restore();
  }

  function particle(ctx, p) {
    const fade = Math.min(1, (p.life - p.age) / 0.2);
    ctx.save();
    ctx.globalAlpha = Math.max(0, fade);
    ctx.translate(p.x, p.y);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = DARK;
    ctx.lineWidth = 1.2;
    if (p.type === 'spark') {
      ctx.rotate(Math.atan2(p.vy, p.vx));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.roundRect(-5, -1.6, 10, 3.2, 1.6);
      ctx.stroke();
      ctx.fill();
    } else if (p.type === 'sweat') {
      ctx.rotate(Math.atan2(p.vy, p.vx) - Math.PI / 2);
      ctx.fillStyle = '#8fd3ff';
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.bezierCurveTo(5, 0, 3, -4, 0, -4);
      ctx.bezierCurveTo(-3, -4, -5, 0, 0, 6);
      ctx.stroke();
      ctx.fill();
    } else if (p.type === 'heart') {
      ctx.fillStyle = '#ff5f87';
      ctx.beginPath();
      ctx.moveTo(0, 5);
      ctx.bezierCurveTo(-9, -1, -5, -8, 0, -3);
      ctx.bezierCurveTo(5, -8, 9, -1, 0, 5);
      ctx.stroke();
      ctx.fill();
    } else if (p.type === 'confetti') {
      ctx.rotate(p.age * 9 + p.vx);
      ctx.fillStyle = p.color;
      ctx.fillRect(-3, -1.8, 6, 3.6);
    } else if (p.type === 'snow') {
      ctx.beginPath();
      ctx.arc(Math.sin(p.age * 2 + p.life * 9) * 5, 0, p.size, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = 'rgba(90,120,160,0.7)';
      ctx.lineWidth = 0.8;
      ctx.fill();
      ctx.stroke();
    } else if (p.type === 'crumb') {
      ctx.rotate(p.age * 8);
      ctx.fillStyle = '#d8a15a';
      ctx.strokeRect(-2, -2, 4, 4);
      ctx.fillRect(-2, -2, 4, 4);
    } else if (p.type === 'star') {
      star(ctx, 0, 0, 5, 2.2, 5, p.age * 6);
      ctx.fillStyle = '#ffd23f';
      ctx.stroke();
      ctx.fill();
    } else {
      ctx.font = '700 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.strokeStyle = DARK;
      ctx.lineWidth = 3;
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, 0, 0);
    }
    ctx.restore();
  }

  root.Draw = { santaHat, stickSkeleton, stickman, mascot, keyboard, cookie, gear, timer, impact, crackText, bubble, particle };
})(window);
