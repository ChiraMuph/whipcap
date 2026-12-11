'use strict';
// Knoepfe, Chatfeld und Zustandsliste steuern die beiden Buehnen.
(function () {
  const s = JSON.parse(document.getElementById('strings').textContent);
  const $ = (id) => document.getElementById(id);
  const play = $('playFrame'), show = $('stateFrame');
  const send = (frame, cmd, arg) => frame.contentWindow.postMessage({ cmd, arg }, '*');

  // ---------- Chatfeld ----------
  const status = (frame, value) => send(frame, 'status', { state: 'idle', doneAt: 0, ...value });
  let back = 0;
  function forAWhile(value) {
    clearTimeout(back);
    status(play, value);
    back = setTimeout(() => status(play, {}), 4500);
  }

  const actions = {
    whip: () => send(play, 'whip'),
    cookie: () => send(play, 'cookie'),
    read: () => forAWhile({ state: 'working', activity: 'read' }),
    code: () => forAWhile({ state: 'working', activity: 'code' }),
    done: () => status(play, { doneAt: Date.now() }),
    sleep: () => send(play, 'sleep'),
    helmet: () => send(play, 'helmet')
  };

  $('chat').addEventListener('submit', (e) => {
    e.preventDefault();
    const typed = $('word').value.toLowerCase().split(/[^\p{L}]+/u);
    const action = Object.keys(actions).find((name) => s.words[name].some((w) => typed.some((t) => t.startsWith(w))));
    if (action) actions[action]();
    else send(play, 'say', s.unknown);
    $('word').value = '';
  });

  $('doWhip').addEventListener('click', actions.whip);
  $('whipSpot').addEventListener('click', actions.whip);
  $('doCookie').addEventListener('click', actions.cookie);
  $('petSpot').addEventListener('click', () => send(play, 'pet'));

  // ---------- Mikrofon und Ton ----------
  let listening = false;
  const hint = $('playHint');
  const normalHint = hint.textContent;
  $('doClap').setAttribute('aria-pressed', 'false');
  $('doClap').addEventListener('click', () => {
    listening = !listening;
    send(play, 'mic', listening);
    $('doClap').setAttribute('aria-pressed', listening);
    if (!listening) hint.textContent = normalHint;
  });

  let sound = false;
  $('doSound').addEventListener('click', () => {
    sound = !sound;
    window.whipSound = sound;
    send(play, 'sound');
    $('doSound').textContent = sound ? s.soundOff : s.soundOn;
    $('doSound').setAttribute('aria-pressed', sound);
  });

  // ---------- Zustaende und Statusdatei ----------
  const STATES = {
    read: { state: 'working', activity: 'read' },
    code: { state: 'working', activity: 'code' },
    run: { state: 'working', activity: 'run' },
    failed: { state: 'working', activity: 'run', failed: true },
    permission: { state: 'permission', activity: 'run' },
    done: { state: 'done', activity: 'code' }
  };
  const since = Date.now() - 72_000;

  function showState(name) {
    const v = STATES[name];
    const at = Date.now();
    const file = { state: v.state, at, since, project: s.folder, activity: v.activity, failedAt: v.failed ? at : 0 };
    $('json').textContent = JSON.stringify(file, null, 2);
    status(show, {
      state: v.state === 'done' ? 'idle' : v.state,
      activity: v.activity,
      project: s.folder,
      since: v.state === 'done' ? 0 : since,
      failedAt: file.failedAt,
      doneAt: v.state === 'done' ? at : 0,
      doneProject: s.folder
    });
    for (const button of document.querySelectorAll('[data-state]')) {
      button.setAttribute('aria-pressed', button.dataset.state === name);
    }
  }
  for (const button of document.querySelectorAll('[data-state]')) {
    button.addEventListener('click', () => showState(button.dataset.state));
  }

  // ---------- Nachrichten der Buehnen ----------
  const squash = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    $('playTitle').animate(
      [{ fontStretch: '112%', transform: 'scaleY(1)' }, { fontStretch: '150%', transform: 'scaleY(0.62)', offset: 0.18 },
        { fontStretch: '84%', transform: 'scaleY(1.1)', offset: 0.5 }, { fontStretch: '112%', transform: 'scaleY(1)' }],
      { duration: 520, easing: 'ease-out' });
  };

  window.addEventListener('message', (e) => {
    if (!e.data || !e.data.whipcap) return;
    if (e.source === show.contentWindow && e.data.event === 'ready') showState('read');
    if (e.source !== play.contentWindow) return;
    if (e.data.event === 'impact' && (e.data.kind === 'hit' || e.data.kind === 'mega')) squash();
    if (e.data.event === 'mic' && listening) {
      if (e.data.state === 'on') hint.textContent = s.listening;
      if (e.data.state === 'blocked') hint.textContent = s.micBlocked;
    }
  });
  // falls die Buehne schon geladen war, bevor dieses Skript lief
  show.addEventListener('load', () => setTimeout(() => showState('read'), 100));
  $('json').textContent = JSON.stringify({ state: 'working', at: Date.now(), since, project: s.folder, activity: 'read', failedAt: 0 }, null, 2);

  // ---------- Vorfuehr-Hieb: einmal, wenn die Buehne zum ersten Mal zu sehen ist ----------
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const seen = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      seen.disconnect();
      setTimeout(() => send(play, 'whip'), 900);
    }, { threshold: 1 });
    seen.observe($('playStage'));
  }

  // ---------- Download, solange nichts veroeffentlicht ist ----------
  for (const button of document.querySelectorAll('[data-unpublished]')) {
    button.addEventListener('click', () => { button.nextElementSibling.hidden = false; });
  }
})();
