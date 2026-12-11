'use strict';
// Bruecke zwischen Website und Overlay-Code: ersetzt das, was in der App der Hauptprozess liefert.
(function () {
  // Auf einer Website startet nie etwas von selbst
  localStorage.setItem('micOn', 'false');
  localStorage.setItem('soundOn', 'false');
  localStorage.removeItem('stats');
  localStorage.removeItem('hits');

  const on = {};
  const register = (name) => (fn) => { on[name] = fn; };
  const toPage = (message) => { if (parent !== window) parent.postMessage({ whipcap: true, ...message }, '*'); };

  window.overlay = {
    onHover: register('hover'), onLocked: register('locked'), onCrack: register('crack'), onMic: register('mic'),
    onStatus: register('status'), onAttached: register('attached'),
    setLocked() {}, setHotRects() {}, close() {}, dragStart() {}, dragMove() {}, dragEnd() {},
    impact: (kind) => toPage({ event: 'impact', kind })
  };

  const commands = {
    whip: () => on.crack(),
    swing: (kind) => window.whipTest.swing(kind),
    cookie: () => window.whipTest.cookie(),
    pet: () => window.whipTest.pet(),
    sleep: () => window.whipTest.sleep(),
    say: (text) => window.whipTest.say(text),
    ouch: () => window.whipTest.ouch(),
    helmet: () => window.whipTest.setHits(8),
    status: (value) => on.status(value),
    mic: (value) => on.mic(value),
    sound: () => document.getElementById('btnSound').click()
  };

  window.addEventListener('message', (e) => {
    if (e.source !== parent || !e.data || !Object.hasOwn(commands, e.data.cmd)) return;
    commands[e.data.cmd](e.data.arg);
  });

  window.addEventListener('load', () => {
    on.attached(true);
    new MutationObserver(() => toPage({ event: 'mic', state: document.body.dataset.mic }))
      .observe(document.body, { attributes: true, attributeFilter: ['data-mic'] });
    toPage({ event: 'ready' });
  });
})();
