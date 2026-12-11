'use strict';
// Alle Sounds werden live synthetisiert
(function (root) {
  let ctx = null;
  let master = null;
  let noise = null;

  function ensure() {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createDynamicsCompressor();
      const gain = ctx.createGain();
      gain.gain.value = 0.55;
      master.connect(gain).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function noiseSource(filterType, freq, q) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    src.connect(filter).connect(gain).connect(master);
    return { src, filter, gain };
  }

  // Ansteigendes Zischen waehrend Ausholen und Hieb
  function whoosh(duration) {
    ensure();
    const t = ctx.currentTime;
    const { src, filter, gain } = noiseSource('bandpass', 300, 2.2);
    filter.frequency.setValueAtTime(300, t);
    filter.frequency.exponentialRampToValueAtTime(600, t + duration * 0.55);
    filter.frequency.exponentialRampToValueAtTime(3600, t + duration);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + duration * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.5, t + duration * 0.95);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration + 0.05);
    src.start(t);
    src.stop(t + duration + 0.08);
  }

  function crack() {
    ensure();
    const t = ctx.currentTime;
    const snap = noiseSource('highpass', 1800, 0.7);
    snap.gain.gain.setValueAtTime(1.4, t);
    snap.gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    snap.src.start(t, Math.random() * 0.5);
    snap.src.stop(t + 0.07);

    const click = ctx.createOscillator();
    const gain = ctx.createGain();
    click.type = 'square';
    click.frequency.setValueAtTime(2400, t);
    click.frequency.exponentialRampToValueAtTime(120, t + 0.025);
    gain.gain.setValueAtTime(0.7, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    click.connect(gain).connect(master);
    click.start(t);
    click.stop(t + 0.035);
  }

  // Retro-Quiek oder Boing, bewusst tief gefiltert (sonst "hoert" der Detektor mit)
  function squeak() {
    ensure();
    const t = ctx.currentTime + 0.07;
    const pitch = 0.82 + Math.random() * 0.36;
    const boing = Math.random() < 0.45;

    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    osc.type = boing ? 'triangle' : 'square';
    if (boing) {
      osc.frequency.setValueAtTime(170 * pitch, t);
      osc.frequency.exponentialRampToValueAtTime(520 * pitch, t + 0.09);
      osc.frequency.exponentialRampToValueAtTime(140 * pitch, t + 0.3);
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = 19;
      depth.gain.value = 45;
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + 0.32);
    } else {
      osc.frequency.setValueAtTime(480 * pitch, t);
      osc.frequency.exponentialRampToValueAtTime(820 * pitch, t + 0.06);
      osc.frequency.exponentialRampToValueAtTime(300 * pitch, t + 0.2);
    }
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(boing ? 0.4 : 0.22, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    osc.connect(lp).connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + 0.34);
  }

  // Zwei helle Toene: Claude ist fertig
  function pling() {
    ensure();
    [[880, 0], [1318.5, 0.13]].forEach(([freq, delay]) => {
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.3, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }

  // Drei dumpfe Happen
  function munch() {
    ensure();
    [0, 0.22, 0.44].forEach((delay) => {
      const t = ctx.currentTime + delay;
      const bite = noiseSource('lowpass', 1100, 1);
      bite.gain.gain.setValueAtTime(0.001, t);
      bite.gain.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
      bite.gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      bite.src.start(t, Math.random() * 0.5);
      bite.src.stop(t + 0.15);
    });
  }

  root.Sfx = { whoosh, crack, squeak, pling, munch };
})(window);
