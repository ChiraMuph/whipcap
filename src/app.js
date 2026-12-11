'use strict';
(function () {
  // Die Buehne ist so gross wie das Fenster; die Figuren stehen an dessen Enden
  const PAD_LEFT = 90, PAD_RIGHT = 120, GROUND_PAD = 10;
  const MASCOT_X = PAD_LEFT;
  let stageW = window.innerWidth;
  let GROUND = window.innerHeight - GROUND_PAD;
  let STICK_X = stageW - PAD_RIGHT;

  // Zeitplan eines Hiebs (Sekunden)
  const T_WIND = 0.28;
  const T_IMPACT = 0.46;
  const T_HOLD = 0.58;
  const T_END = 1.1;
  const GRAB_TIME = 1.1; // so lange haelt das Maskottchen die Peitsche fest
  const COMBO_WINDOW = 2.2;
  const SLEEP_AFTER = 5 * 60_000; // ohne Klatschen, Klicks und Claude
  const TIMER_AFTER = 30_000;     // ab dieser Dauer laeuft die Stoppuhr mit
  const MOOD_TIME = 60;           // gute Laune nach einem Keks
  const COOKIE_FLIGHT = 0.7;

  // Ab so vielen Hieben am Tag wird das Maskottchen frecher
  const HELMET_AT = 8, DUCK_AT = 15, GRAB_AT = 25;

  const params = new URLSearchParams(location.search);
  const lang = params.get('lang') || navigator.language;
  const t = I18n.make(lang);
  document.documentElement.lang = lang;
  I18n.apply(document, t);

  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const $ = (id) => document.getElementById(id);

  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp01 = (t) => Math.max(0, Math.min(1, t));
  const ease = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  // Gespeicherte Einstellungen
  const store = {
    get(key, fallback) {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    },
    set(key, v) { localStorage.setItem(key, JSON.stringify(v)); }
  };
  let attached = false;
  let sensitivity = store.get('sensitivity', 55);
  let micOn = store.get('micOn', true);
  let soundOn = store.get('soundOn', true);

  // ---------- Zaehler ----------
  const today = () => new Date().toLocaleDateString('sv');
  let stats = Stats.load(store.get('stats', null), store.get('hits', null));
  const hitsToday = () => Stats.day(stats, today()).hits;

  function showCount() {
    $('count').textContent = hitsToday();
    const day = Stats.day(stats, today()), week = Stats.week(stats, today());
    for (const key in day) {
      $(`${key}Day`).textContent = day[key];
      $(`${key}Week`).textContent = week[key];
    }
  }

  function record(key, n = 1) {
    stats = Stats.add(stats, today(), key, n);
    store.set('stats', stats);
    showCount();
  }

  // ---------- Zustand ----------
  let time = 0;
  let swing = null;        // { t, hit, kind: 'hit'|'mega'|'duck'|'grab' }
  let queued = false;
  let reaction = { kind: 'hit', at: -99 };
  let typingUntil = -99;
  let petUntil = -99;
  let cheerAt = -99;
  let note = { text: '', at: -99, life: 2 };
  let claudeState = 'idle';
  let claude = { project: '', activity: '', since: 0 };
  let lastDone = Date.now();
  let lastFail = Date.now();
  let failAt = -99;
  let cookie = null;       // fliegender Keks: { t, from }
  let munchAt = -99;
  let moodUntil = -99;
  let lastActive = Date.now();
  let wokeAt = 0;
  let sit = 0;             // 0 = steht, 1 = sitzt
  let xmas = new Date().getMonth() === 11;
  let calibration = null;  // { peaks, until }
  let lastLine = -1;
  let combo = 0;
  let lastTrigger = -99;
  const particles = [];
  const trail = [];

  const say = (text, life = 2, delay = 0) => { note = { text, at: time + delay, life }; };

  // ---------- Schlafen ----------
  const asleep = () => claudeState === 'idle' && !swing && !calibration && Date.now() - lastActive > SLEEP_AFTER;

  function wake() {
    const slept = asleep();
    lastActive = Date.now();
    if (slept) {
      wokeAt = Date.now();
      say(t('woke'), 1.8);
    }
    return slept;
  }

  const idlePose = () => {
    const breath = Math.sin(time * 2.1);
    return {
      lean: Math.sin(time * 0.9) * 1.2,
      crouch: 1.8 + breath * 1.8,
      handX: -22 + Math.sin(time * 1.3) * 1.5,
      handY: 14 + breath * 0.8,
      headDx: Math.sin(time * 0.53) * 1.4,
      headDy: breath * 0.5,
      bend: -1,
      sit: 0
    };
  };
  const WIND = { lean: 13, crouch: 5, handX: 27, handY: -19, headDx: 0, headDy: 0, bend: 1, sit: 0 };
  const STRIKE = { lean: -17, crouch: 8, handX: -38, handY: -3, headDx: -3, headDy: 2, bend: -1, sit: 0 };
  const FOLLOW = { lean: -13, crouch: 7, handX: -32, handY: 14, headDx: -2, headDy: 1, bend: -1, sit: 0 };
  const STUMBLE = { lean: -26, crouch: 12, handX: -39, handY: 6, headDx: -4, headDy: 3, bend: -1, sit: 0 };
  const SIT = { lean: 6, crouch: 1, handX: 21, handY: 21, headDx: -2, headDy: 0, bend: -1, sit: 1 };

  const mix = (a, b, t) => {
    const out = {};
    for (const k in a) out[k] = lerp(a[k], b[k], t);
    return out;
  };

  let pose = idlePose();
  let poseFrom = pose;
  let skeleton = Draw.stickSkeleton(pose, STICK_X, GROUND);
  let whip = new Whip(skeleton.grip, GROUND, stageW);

  // Wohin die Spitze zielt
  function targetFor(kind) {
    if (kind === 'duck') return { x: MASCOT_X - 20, y: GROUND - 72 };
    if (kind === 'grab') return { x: MASCOT_X + 37, y: GROUND - 28 };
    return { x: MASCOT_X + 28, y: GROUND - 31 };
  }

  function chooseKind() {
    const n = hitsToday();
    if (n >= GRAB_AT && Math.random() < 0.2) return 'grab';
    if (n >= DUCK_AT && Math.random() < 0.25) return 'duck';
    return 'hit';
  }

  // ---------- Ausloesen ----------
  function startSwing(kind = chooseKind()) {
    swing = { t: 0, hit: false, kind };
    poseFrom = pose;
    whip.snapshot();
    trail.length = 0;
    if (soundOn) {
      Sfx.whoosh(T_IMPACT);
      // Den eigenen Knall nicht als Klatschen werten
      const impactMs = performance.now() + T_IMPACT * 1000;
      mic.suppress(impactMs - 60, impactMs + 170);
    }
  }

  function trigger() {
    wake();
    combo = time - lastTrigger < COMBO_WINDOW ? combo + 1 : 1;
    lastTrigger = time;
    if (swing && !swing.hit) queued = true;
    else startSwing();
  }

  // Doppelklatschen: aus dem laufenden Hieb wird ein Doppelknall
  function megaStrike() {
    wake();
    if (swing && !swing.hit) swing.kind = 'mega';
    else startSwing('mega');
  }

  function spawn(type, x, y, vx, vy, life, extra) {
    particles.push({ type, x, y, vx, vy, life, age: 0, ...extra });
  }

  function countHit(points) {
    const before = hitsToday();
    const n = before + points;
    record('hits', points);
    const crossed = (at) => before < at && n >= at;
    if (crossed(GRAB_AT)) return t('grabWarning');
    if (crossed(DUCK_AT)) return t('duckWarning');
    if (crossed(HELMET_AT)) return t('helmetWarning');
    return null;
  }

  function onImpact(kind) {
    reaction = { kind, at: time };
    if (window.overlay.impact) window.overlay.impact(kind); // nur die Website hoert zu
    if (kind === 'duck') {
      say(pick(t('duckLines')), 1.8, 0.1);
      return;
    }
    if (kind === 'grab') {
      say(t('grabbed'), 1.6, 0.1);
      if (soundOn) Sfx.squeak();
      return;
    }

    const mega = kind === 'mega';
    moodUntil = -99; // ein Treffer verdirbt die Keks-Laune
    const milestone = countHit(mega ? 2 : 1);
    const lines = t('lines');
    let i = Math.floor(Math.random() * lines.length);
    if (i === lastLine) i = (i + 1) % lines.length;
    lastLine = i;
    let text = hitsToday() > HELMET_AT && Math.random() < 0.35 ? pick(t('helmetLines')) : lines[i];
    if (combo >= 3) {
      text = t('combo', { n: combo });
      typingUntil = time + 3.4;
    }
    if (mega) text = t('megaLine');
    say(milestone || text, mega || milestone ? 2.6 : 2, mega ? 0.5 : 0.18);

    const target = targetFor(kind);
    for (let k = 0; k < (mega ? 40 : 16); k++) {
      const a = rand(0, Math.PI * 2), v = rand(60, mega ? 300 : 190);
      spawn('spark', target.x, target.y, Math.cos(a) * v, Math.sin(a) * v - 30, rand(0.25, 0.6),
        { color: k % 2 ? '#ffd23f' : '#ff7a3d', g: 260 });
    }
    for (let k = 0; k < 5; k++) {
      spawn('sweat', MASCOT_X + rand(-24, 20), GROUND - 52, rand(-80, 60), rand(-110, -50), rand(0.5, 0.85), { g: 330 });
    }
    for (let k = 0; k < (mega ? 8 : 3); k++) {
      spawn('star', MASCOT_X + rand(-10, 10), GROUND - 54, rand(-55, 55), rand(-80, -40), rand(0.7, 1.0), { g: 120 });
    }
    if (soundOn) {
      Sfx.crack();
      Sfx.squeak();
      if (mega) setTimeout(() => { Sfx.crack(); Sfx.squeak(); }, 130);
    }
  }

  // ---------- Reaktionen auf Claude ----------
  function celebrate(project) {
    cheerAt = time;
    say(project ? t('doneOf', { project }) : pick(t('doneLines')), 2.4);
    const colors = ['#ff5f87', '#ffd23f', '#7ee787', '#79c0ff', '#b58cff'];
    for (let k = 0; k < 28; k++) {
      spawn('confetti', MASCOT_X + rand(-14, 14), GROUND - 52, rand(-75, 75), rand(-130, -40), rand(0.8, 1.4),
        { color: pick(colors), g: 190 });
    }
    if (soundOn) {
      Sfx.pling();
      mic.suppress(performance.now(), performance.now() + 700);
    }
  }

  function setClaudeStatus({ state, doneAt, doneProject = '', project = '', activity = '', since = 0, failedAt = 0 }) {
    claudeState = state;
    claude = { project, activity, since };
    if (state !== 'idle') lastActive = Date.now();
    if (failedAt > lastFail) {
      lastFail = failedAt;
      failAt = time;
      say(t('ohNo'), 2, 0.15);
    }
    if (doneAt > lastDone) {
      lastDone = doneAt;
      lastActive = Date.now();
      record('tasks');
      celebrate(doneProject);
    }
  }

  // ---------- Keks ----------
  function throwCookie() {
    if (cookie) return;
    wake();
    cookie = { t: 0, from: { x: skeleton.other.x, y: skeleton.other.y } };
    say(t('forYou'), 0.9);
  }

  function updateCookie(dt) {
    if (!cookie) return;
    cookie.t += dt;
    if (cookie.t < COOKIE_FLIGHT) return;
    cookie = null;
    munchAt = time;
    moodUntil = time + MOOD_TIME;
    record('cookies');
    say(pick(t('cookieLines')), 2.2, 0.2);
    if (soundOn) {
      Sfx.munch();
      mic.suppress(performance.now(), performance.now() + 900);
    }
  }

  function cookiePosition() {
    const k = clamp01(cookie.t / COOKIE_FLIGHT);
    return {
      x: lerp(cookie.from.x, MASCOT_X + 4, k),
      y: lerp(cookie.from.y, GROUND - 22, k) - Math.sin(k * Math.PI) * 62
    };
  }

  function pet() {
    wake();
    if (time < petUntil - 1) return;
    petUntil = time + 2.2;
    say(pick(t('petLines')), 1.8);
  }

  // ---------- Update ----------
  let nextBlinkS = 2, nextBlinkM = 3;
  let glanceUntil = 0, nextGlance = 1.5;
  let codeTimer = 0, heartTimer = 0;

  // Wie stark das Maskottchen beim Festhalten zieht (0..1)
  const pull = () => (swing && swing.hit && swing.kind === 'grab'
    ? ease((swing.t - T_IMPACT) / 0.5) * (1 - ease((swing.t - T_IMPACT - GRAB_TIME + 0.2) / 0.2)) : 0);

  function updateSwing(dt) {
    sit = swing ? 0 : sit + ((asleep() ? 1 : 0) - sit) * Math.min(1, dt * 4);
    if (!swing) {
      pose = mix(idlePose(), SIT, sit);
      skeleton = Draw.stickSkeleton(pose, STICK_X, GROUND);
      whip.coil(skeleton.grip, time, dt);
      return;
    }
    swing.t += dt;
    const t = swing.t;
    const hold = swing.kind === 'grab' ? T_IMPACT + GRAB_TIME : T_HOLD;
    const end = hold + (T_END - T_HOLD);
    if (t < T_WIND) pose = mix(poseFrom, WIND, ease(t / (T_WIND * 0.85)));
    else if (t < T_IMPACT) pose = mix(WIND, STRIKE, ease((t - T_WIND) / (T_IMPACT - T_WIND) * 1.6));
    else if (t < hold) {
      pose = swing.kind === 'grab'
        ? mix(STRIKE, STUMBLE, pull())
        : mix(STRIKE, FOLLOW, ease((t - T_IMPACT) / (hold - T_IMPACT)));
    } else pose = mix(FOLLOW, idlePose(), ease((t - hold) / (end - hold)));
    skeleton = Draw.stickSkeleton(pose, STICK_X, GROUND);

    const target = targetFor(swing.kind);
    if (t < T_WIND) {
      whip.windup(skeleton.grip, t / T_WIND);
    } else if (!swing.hit) {
      const k = clamp01((t - T_WIND) / (T_IMPACT - T_WIND));
      whip.strike(skeleton.grip, target, k);
      trail.push({ x: whip.tip.x, y: whip.tip.y, at: time });
      if (k >= 1) { swing.hit = true; onImpact(swing.kind); }
    } else if (t < hold) {
      target.x -= pull() * 22;
      whip.strike(skeleton.grip, target, 1);
    } else {
      whip.coil(skeleton.grip, time, dt);
    }

    if (queued && swing.hit && t >= hold) { queued = false; startSwing(); }
    else if (t >= end) swing = null;
  }

  let snowTimer = 0, snoreTimer = 0, crumbTimer = 0;

  function updateParticles(dt) {
    snowTimer -= dt;
    if (xmas && snowTimer <= 0) {
      snowTimer = 0.2;
      const x = (Math.random() < 0.5 ? MASCOT_X : STICK_X) + rand(-60, 60);
      const life = rand(2.4, 3.4);
      spawn('snow', x, GROUND - rand(95, 125), rand(-6, 6), rand(24, 34), life, { size: rand(1.2, 2.4) });
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      p.vy += (p.g || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.age >= p.life) particles.splice(i, 1);
    }
    while (trail.length && time - trail[0].at > 0.14) trail.shift();
  }

  // ---------- Maskottchen ----------
  function typingPose(m, dt, speed, interval) {
    const tap = Math.sin(time * speed);
    m.eyes = 'focus';
    m.blink = false;
    m.lookX = Math.sin(time * speed * 0.26) * 0.7;
    m.lookY = 1;
    m.armL = 7 + tap * 5;
    m.armR = 7 - tap * 5;
    m.sx = 1;
    m.sy = 0.97 + Math.abs(tap) * 0.03;
    m.y = GROUND;
    codeTimer -= dt;
    if (codeTimer <= 0) {
      codeTimer = interval;
      const bits = ['{ }', ';', '=>', '</>', '0', '1', '( )', '++', 'fix'];
      const colors = ['#7ee787', '#79c0ff', '#ffd23f', '#ff9bce'];
      spawn('code', m.x + rand(-22, 22), GROUND - 14, rand(-55, 55), rand(-95, -45), rand(0.5, 0.9),
        { text: pick(bits), color: pick(colors), g: 90 });
    }
  }

  function mascotState(dt) {
    const since = time - reaction.at;
    const reacting = since < (reaction.kind === 'mega' ? 1.4 : 1.1);
    const scared = swing && !swing.hit;
    let keyboard = false;
    let gear = false;

    if (time > nextBlinkM + 0.13) nextBlinkM = time + rand(1.6, 4.5);
    if (time > nextGlance) { glanceUntil = time + rand(0.5, 1.3); nextGlance = glanceUntil + rand(0.8, 2.6); }
    const glancing = time < glanceUntil;

    const bounce = Math.sin(time * 3.1);
    const m = {
      x: MASCOT_X, y: GROUND - Math.max(0, Math.sin(time * 1.55)) ** 6 * 4,
      sx: 1 - bounce * 0.018, sy: 1 + bounce * 0.028, tilt: 0,
      blink: time > nextBlinkM,
      lookX: glancing ? 1 : Math.sin(time * 0.7) * 0.35,
      lookY: glancing ? -0.1 : Math.sin(time * 1.1) * 0.4,
      eyes: 'open',
      armL: bounce, armR: -bounce, legs: 0,
      helmet: hitsToday() >= HELMET_AT,
      santa: xmas
    };
    // nervoeses Zittern beim Schielen
    if (glancing) m.lookX += Math.sin(time * 38) * 0.12;

    const holding = swing && swing.hit && swing.kind === 'grab' && swing.t < T_IMPACT + GRAB_TIME;

    if (scared) {
      m.eyes = 'wide';
      m.blink = false;
      m.lookX = 1;
      m.x += Math.sin(time * 70) * 1.2;
      m.armL = m.armR = -6;
      if (swing.kind === 'duck' && swing.t > T_WIND * 0.6) {
        m.sy = 0.5;
        m.sx = 1.25;
      }
    } else if (holding) {
      m.x -= pull() * 22;
      m.tilt = -0.18 * pull();
      m.eyes = 'happy';
      m.blink = false;
      m.armR = 2;
      m.armL = -8;
    } else if (reacting && reaction.kind === 'duck') {
      const down = 1 - ease((since - 0.35) / 0.3);
      m.sy = 1 - 0.5 * down;
      m.sx = 1 + 0.25 * down;
      m.eyes = since > 0.35 ? 'happy' : 'wide';
      m.blink = false;
    } else if (reacting && reaction.kind !== 'grab') {
      // Gedaempfte Feder: erst platt, dann gestreckt
      const spring = Math.exp(-since * 5) * Math.cos(since * 22);
      m.sx = 1 + spring * 0.34;
      m.sy = 1 - spring * 0.38;
      const slide = since < 0.18 ? ease(since / 0.18) : 1 - ease((since - 0.55) / 0.5);
      m.x -= slide * 20;
      m.y = GROUND - (since < 0.3 ? Math.sin((since / 0.3) * Math.PI) * 9 : 0);
      m.tilt = -0.2 * slide;
      m.blink = false;
      m.eyes = since < 0.65 ? 'squint' : 'wide';
      m.lookX = 0.9;
      m.armL = m.armR = since < 0.6 ? -13 : -4;
      m.legs = since > 0.55 && Math.sin(since * 40) > 0 ? 3 : 0;
      if (reaction.kind === 'mega' && since < 0.8) {
        // Salto um die Koerpermitte (Drehpunkt ist sonst der Boden)
        const turn = ease(since / 0.8) * Math.PI * 2;
        m.tilt = -turn;
        m.x = MASCOT_X - Math.sin(turn) * 28;
        m.y = GROUND - Math.sin((since / 0.8) * Math.PI) * 48 - 28 * (1 - Math.cos(turn));
      }
    } else if (cookie) {
      m.eyes = 'wide';
      m.blink = false;
      m.lookX = 0.8;
      m.lookY = -0.8;
      m.armL = m.armR = -12;
    } else if (time - munchAt < 1.8) {
      const chew = Math.abs(Math.sin((time - munchAt) * 14));
      m.eyes = 'happy';
      m.blink = false;
      m.sx = 1 + chew * 0.08;
      m.sy = 1 - chew * 0.09;
      m.armL = m.armR = 4;
      crumbTimer -= dt;
      if (crumbTimer <= 0 && time - munchAt < 1) {
        crumbTimer = 0.09;
        spawn('crumb', MASCOT_X + rand(-8, 8), GROUND - 20, rand(-55, 55), rand(-70, -20), rand(0.35, 0.6), { g: 320 });
      }
    } else if (time < petUntil) {
      m.eyes = 'happy';
      m.blink = false;
      m.tilt = Math.sin(time * 7) * 0.08;
      m.armL = m.armR = -5;
      heartTimer -= dt;
      if (heartTimer <= 0) {
        heartTimer = 0.22;
        spawn('heart', MASCOT_X + rand(-26, 26), GROUND - 50, rand(-12, 12), rand(-48, -28), rand(0.7, 1.1));
      }
    } else if (claudeState === 'permission') {
      // huepfen und winken, bis du reagierst
      m.y = GROUND - Math.abs(Math.sin(time * 6)) * 9;
      m.eyes = 'wide';
      m.blink = false;
      m.lookX = 0.2;
      m.lookY = -0.4;
      m.armL = -14 + Math.sin(time * 14) * 7;
      m.armR = -14 - Math.sin(time * 14) * 7;
    } else if (time - failAt < 2.2) {
      m.facepalm = true;
      m.blink = false;
      m.tilt = 0.07;
      m.sy = 0.95;
      m.armL = 6;
      m.armR = 0;
    } else if (time < typingUntil) {
      typingPose(m, dt, 34, 0.09);
      keyboard = true;
    } else if (time - cheerAt < 1.8) {
      m.y = GROUND - Math.abs(Math.sin((time - cheerAt) * 8)) * 14;
      m.eyes = 'happy';
      m.blink = false;
      m.armL = m.armR = -17;
    } else if (claudeState === 'working' && claude.activity === 'read') {
      // mit Brille Zeile fuer Zeile lesen
      m.glasses = true;
      m.eyes = 'focus';
      m.lookX = ((time * 0.8) % 1) * 1.6 - 0.8;
      m.lookY = 0.6;
      m.armL = m.armR = 5;
    } else if (claudeState === 'working' && claude.activity === 'run') {
      m.lookX = -0.8;
      m.lookY = -0.9;
      m.blink = time > nextBlinkM;
      gear = true;
    } else if (claudeState === 'working') {
      typingPose(m, dt, 17, 0.45);
      keyboard = true;
    } else if (asleep()) {
      const breath = Math.sin(time * 1.6);
      m.blink = true;
      m.x = MASCOT_X;
      m.y = GROUND;
      m.sx = 1.04 - breath * 0.025;
      m.sy = 0.9 + breath * 0.04;
      m.armL = m.armR = 5;
      snoreTimer -= dt;
      if (snoreTimer <= 0) {
        snoreTimer = 0.9;
        spawn('code', MASCOT_X + 24, GROUND - 48, rand(8, 18), rand(-24, -16), 2.2, { text: pick(['z', 'Z']), color: '#bcd9ff' });
      }
    } else if (time < moodUntil) {
      // gute Laune: kleiner Tanz, ab und zu ein Herz
      m.eyes = 'happy';
      m.blink = false;
      m.tilt = Math.sin(time * 4) * 0.07;
      heartTimer -= dt;
      if (heartTimer <= 0) {
        heartTimer = 1.6;
        spawn('heart', MASCOT_X + rand(-24, 24), GROUND - 52, rand(-8, 8), rand(-32, -22), 1.1);
      }
    }
    return { m, keyboard, gear };
  }

  function bubbleNow() {
    if (calibration) return [t('calibrating', { n: calibration.peaks.length }), 1, Infinity];
    const age = time - note.at;
    if (age >= 0 && age <= note.life) return [note.text, age, note.life];
    if (claudeState === 'permission') {
      return [claude.project ? t('permissionOf', { project: claude.project }) : t('permission'), 1, Infinity];
    }
    return null;
  }

  // Laufzeit als m:ss oder h:mm:ss
  function clock(ms) {
    const s = Math.floor(ms / 1000);
    const two = (n) => String(n).padStart(2, '0');
    const h = Math.floor(s / 3600), min = Math.floor(s / 60) % 60;
    return h ? `${h}:${two(min)}:${two(s % 60)}` : `${min}:${two(s % 60)}`;
  }

  // ---------- Rendern ----------
  let view = { w: 0, h: 0, dpr: 0 };

  function fitCanvas() {
    const w = window.innerWidth, h = window.innerHeight, dpr = window.devicePixelRatio || 1;
    if (w !== view.w || h !== view.h || dpr !== view.dpr) {
      view = { w, h, dpr };
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function render(dt) {
    fitCanvas();
    if (time > nextBlinkS + 0.12) nextBlinkS = time + rand(2, 5);

    const { m, keyboard, gear } = mascotState(dt);

    const own = window.ownFigure && window.ownFigure();
    (own || Draw.mascot)(ctx, m);
    if (keyboard) Draw.keyboard(ctx, m.x, GROUND, time);
    if (gear) Draw.gear(ctx, MASCOT_X - 44, GROUND - 50, time);
    const worked = claudeState !== 'idle' && claude.since ? Date.now() - claude.since : 0;
    if (worked > TIMER_AFTER) Draw.timer(ctx, MASCOT_X - 40, GROUND, clock(worked));

    Draw.stickman(ctx, skeleton, {
      santa: xmas,
      blink: !swing && (sit > 0.5 || time > nextBlinkS),
      look: swing ? -1 : Math.sin(time * 0.4) > 0.6 ? 1.5 : 0,
      fierce: Boolean(swing && swing.t < T_HOLD)
    });

    if (trail.length > 1) {
      ctx.lineCap = 'round';
      for (let i = 1; i < trail.length; i++) {
        ctx.strokeStyle = `rgba(255,190,90,${0.75 * (1 - (time - trail[i].at) / 0.14)})`;
        ctx.lineWidth = 1 + i * 0.6;
        ctx.beginPath();
        ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
        ctx.lineTo(trail[i].x, trail[i].y);
        ctx.stroke();
      }
    }
    whip.draw(ctx);

    const since = time - reaction.at;
    const target = targetFor(reaction.kind);
    const mega = reaction.kind === 'mega';
    if (reaction.kind === 'hit' || mega) Draw.impact(ctx, target.x, target.y, since, mega ? 1.8 : 1);
    if (mega) Draw.impact(ctx, target.x - 14, target.y - 24, since - 0.13, 1.3);
    particles.forEach((p) => Draw.particle(ctx, p));
    if (cookie) {
      const at = cookiePosition();
      Draw.cookie(ctx, at.x, at.y, cookie.t * 12);
    }
    if (reaction.kind === 'hit') Draw.crackText(ctx, target.x + 62, target.y - 36, since, t('crack'));
    if (mega) Draw.crackText(ctx, target.x + 95, target.y - 46, since, t('megaCrack'));

    const bubble = bubbleNow();
    if (bubble) Draw.bubble(ctx, bubble[0], MASCOT_X, GROUND - (m.helmet || m.santa ? 80 : 68), bubble[1], bubble[2]);
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    time += dt;
    if (calibration && time > calibration.until) finishCalibration();
    updateSwing(dt);
    updateCookie(dt);
    updateParticles(dt);
    render(dt);
    updateMeter();
    requestAnimationFrame(frame);
  }

  // ---------- Steuerleiste ----------
  const meterPos = (amp) => clamp01((20 * Math.log10(amp + 1e-5) + 50) / 50);

  function updateMeter() {
    const level = meterPos(mic.level);
    $('level').style.transform = `scaleX(${level})`;
    $('level').classList.toggle('loud', mic.level >= (mic.detector ? mic.detector.minPeak : 1));
  }

  function applySensitivity() {
    mic.setSensitivity(sensitivity);
    $('threshold').style.left = `${meterPos(ClapDetector.minPeakFor(sensitivity)) * 100}%`;
    $('slider').value = sensitivity;
  }

  // ---------- Einmessen ----------
  function startCalibration() {
    wake();
    if (document.body.dataset.mic !== 'on') { say(t('micFirst')); return; }
    calibration = { peaks: [], until: time + 15 };
    mic.setSensitivity(92); // beim Einmessen auch leise Klatscher hoeren
  }

  function finishCalibration() {
    const { peaks } = calibration;
    calibration = null;
    if (peaks.length === 3) {
      sensitivity = ClapDetector.sensitivityFor(peaks);
      store.set('sensitivity', sensitivity);
      say(t('calibrated'), 2.2);
    } else {
      say(t('calibrationFailed'), 2.2);
    }
    applySensitivity();
  }

  // Ohne sichtbares Claude-Fenster bleibt es still
  function heard(peak, action) {
    if (!attached) return;
    // Wer schlaeft, wird vom Klatschen nur geweckt
    if (wake() || Date.now() - wokeAt < 600) return;
    if (!calibration) { action(); return; }
    calibration.peaks.push(peak);
    if (calibration.peaks.length === 3) finishCalibration();
  }

  const mic = new Mic({
    onClap: (peak) => heard(peak, trigger),
    onDouble: (peak) => heard(peak, megaStrike),
    onState: (state) => {
      $('btnMic').classList.toggle('off', state !== 'on');
      $('btnMic').title = state === 'blocked' ? t('micBlocked') : state === 'on' ? t('micOn') : t('micOff');
      $('micWarning').hidden = state !== 'blocked';
      document.body.dataset.mic = state;
    }
  });

  function toggleMic() {
    micOn = document.body.dataset.mic === 'blocked' ? true : !micOn;
    store.set('micOn', micOn);
    if (micOn && attached) mic.start();
    else mic.stop();
  }

  $('slider').addEventListener('input', (e) => {
    sensitivity = Number(e.target.value);
    store.set('sensitivity', sensitivity);
    applySensitivity();
  });
  $('btnMic').addEventListener('click', toggleMic);
  $('micWarning').addEventListener('click', toggleMic);
  $('micWarning').title = t('micBlockedHelp');
  $('btnCalibrate').addEventListener('click', startCalibration);
  $('btnTest').addEventListener('click', trigger);
  $('btnSound').classList.toggle('off', !soundOn);
  $('btnSound').addEventListener('click', () => {
    soundOn = !soundOn;
    store.set('soundOn', soundOn);
    $('btnSound').classList.toggle('off', !soundOn);
  });
  $('btnClose').addEventListener('click', () => window.overlay.close());
  $('btnCookie').addEventListener('click', throwCookie);

  let statsTimer = 0;
  $('btnStats').addEventListener('click', () => {
    wake();
    clearTimeout(statsTimer);
    $('stats').hidden = !$('stats').hidden;
    if ($('stats').hidden) return;
    showCount();
    statsTimer = setTimeout(() => { $('stats').hidden = true; }, 6000);
  });

  let locked = false;
  $('btnLock').addEventListener('click', () => {
    layout();
    window.overlay.setLocked(!locked);
  });

  window.overlay.onHover((v) => document.body.classList.toggle('hover', v));
  window.overlay.onLocked((v) => {
    locked = v;
    document.body.classList.toggle('locked', v);
    $('btnLock').classList.toggle('active', v);
    layout();
  });
  window.overlay.onCrack(trigger);
  // Wahl aus dem Einrichtungsfenster
  window.overlay.onMic((on) => {
    micOn = on;
    store.set('micOn', on);
    if (on && attached) mic.start();
    else mic.stop();
  });
  window.overlay.onStatus(setClaudeStatus);
  // Das Mikrofon laeuft nur, solange Claude zu sehen ist
  window.overlay.onAttached((v) => {
    if (v === attached) return;
    attached = v;
    if (!micOn) return;
    if (attached) mic.start();
    else mic.stop();
  });

  // Positioniert Greifflaechen und Leiste und meldet die klickbaren Bereiche
  function layout() {
    const w = window.innerWidth;
    const ground = window.innerHeight - GROUND_PAD;
    if (w !== stageW || ground !== GROUND) {
      stageW = w;
      GROUND = ground;
      STICK_X = w - PAD_RIGHT;
      swing = null;
      queued = false;
      trail.length = 0;
      pose = idlePose();
      skeleton = Draw.stickSkeleton(pose, STICK_X, GROUND);
      whip = new Whip(skeleton.grip, GROUND, stageW);
    }
    const place = (el, r) => Object.assign(el.style, {
      left: `${r.x}px`, top: `${r.y}px`, width: `${r.width}px`, height: `${r.height}px`
    });
    const mascot = { x: MASCOT_X - 40, y: GROUND - 60, width: 80, height: 64 };
    const stick = { x: STICK_X - 62, y: GROUND - 110, width: 94, height: 114 };
    place($('hotMascot'), mascot);
    place($('hotStick'), stick);

    const bar = $('bar');
    const barW = bar.offsetWidth;
    const barX = Math.max(2, Math.min(w - barW - 2, STICK_X - barW / 2));
    bar.style.left = `${barX}px`;
    bar.style.top = `${GROUND - 140}px`;
    // links neben dem Maennchen, damit nichts oben aus dem Fenster ragt
    $('stats').style.left = `${Math.max(2, STICK_X - 250)}px`;
    $('stats').style.top = `${GROUND - 105}px`;
    $('micWarning').style.left = `${STICK_X - 55}px`;
    $('micWarning').style.top = `${GROUND - 135}px`;

    const lock = $('btnLock').getBoundingClientRect();
    window.overlay.setHotRects({
      mascot,
      stick,
      // reicht bis zum Maennchen, damit die Maus ohne Luecke hinauf kann
      bar: { x: barX, y: GROUND - 140, width: barW, height: 32 },
      unlock: { x: lock.x, y: lock.y, width: lock.width, height: lock.height }
    });
  }
  window.addEventListener('resize', layout);

  for (const [id, who] of [['hotMascot', 'mascot'], ['hotStick', 'stick']]) {
    const el = $(id);
    let from = null;
    let stroke = null; // Streicheln: Mausweg ohne gedrueckte Taste
    el.addEventListener('pointerdown', (e) => {
      from = { x: e.screenX, y: e.screenY };
      el.setPointerCapture(e.pointerId);
      window.overlay.dragStart(who);
    });
    el.addEventListener('pointermove', (e) => {
      if (from) {
        window.overlay.dragMove(e.screenX - from.x, e.screenY - from.y);
      } else if (who === 'mascot') {
        if (!stroke || time - stroke.start > 1.5) stroke = { start: time, x: e.screenX, path: 0 };
        stroke.path += Math.abs(e.screenX - stroke.x);
        stroke.x = e.screenX;
        if (stroke.path > 220) { stroke = null; pet(); }
      }
    });
    const end = () => {
      if (!from) return;
      from = null;
      window.overlay.dragEnd();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  // Fuer den Smoke-Test und die Website
  window.whipTest = {
    swing: startSwing,
    pet,
    setHits: (n) => record('hits', n - hitsToday()),
    status: setClaudeStatus,
    cookie: throwCookie,
    sleep: () => { lastActive = 0; moodUntil = -99; },
    clap: () => heard(1, trigger),
    xmas: (on) => { xmas = on; },
    say,
    ouch: () => { wake(); onImpact('hit'); }
  };

  // Eigene Erweiterung: wer will, legt private/local.js ab (kommt weder ins Repository noch in den Installer)
  if (params.has('local')) {
    const script = document.createElement('script');
    script.src = '../private/local.js';
    document.body.append(script);
  }

  showCount();
  layout();
  applySensitivity();
  mic.stop();
  requestAnimationFrame(frame);
})();
