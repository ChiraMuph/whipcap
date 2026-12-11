'use strict';
(async function () {
  const lang = new URLSearchParams(location.search).get('lang') || navigator.language;
  const t = I18n.make(lang);
  document.documentElement.lang = lang;
  I18n.apply(document, t);
  const $ = (id) => document.getElementById(id);

  // Die beiden Figuren als Standbild
  const ctx = $('scene').getContext('2d');
  const ground = 122;
  Draw.mascot(ctx, {
    x: 54, y: ground, sx: 1.25, sy: 1.25, tilt: 0, blink: false, lookX: 1, lookY: 0,
    eyes: 'wide', armL: -8, armR: -8, legs: 0
  });
  const pose = { lean: 4, crouch: 3, handX: -24, handY: 10, headDx: 0, headDy: 0, bend: -1 };
  const skeleton = Draw.stickSkeleton(pose, 408, ground);
  Draw.stickman(ctx, skeleton, { blink: false, look: -1, fierce: false });
  new Whip(skeleton.grip, ground, 472).draw(ctx);

  const showConnected = (connected) => {
    $('connect').textContent = t(connected ? 'connected' : 'connectButton');
    $('connect').disabled = connected;
  };

  const now = await window.setup.get();
  // Beim ersten Mal ist alles aus; spaeter zeigt das Fenster den aktuellen Stand
  $('mic').checked = now.onboarded && localStorage.getItem('micOn') !== 'false';
  $('autostart').checked = now.autostart;
  showConnected(now.connected);

  $('connect').addEventListener('click', async () => showConnected(await window.setup.connect()));
  $('start').addEventListener('click', () => window.setup.finish({ mic: $('mic').checked, autostart: $('autostart').checked }));
})();
