'use strict';
// Spielt synthetische Signale durch den Detektor, so wie es der AnalyserNode im Browser tut.
const test = require('node:test');
const assert = require('node:assert');
const { ClapDetector } = require('../src/clap-detector.js');

const SR = 48000;
const N = 1024;
const HOP = 480; // 10 ms

// Reproduzierbares Rauschen
function rng(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const c = Math.cos(ang * k), s = Math.sin(ang * k);
        const a = i + k, b = a + len / 2;
        const tr = re[b] * c - im[b] * s;
        const ti = re[b] * s + im[b] * c;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
      }
    }
  }
}

// Wie AnalyserNode: Blackman-Fenster, Betrag / N, in dB
function analyse(samples) {
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const w = 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / N) + 0.08 * Math.cos((4 * Math.PI * i) / N);
    re[i] = samples[i] * w;
  }
  fft(re, im);
  const db = new Float32Array(N / 2);
  for (let i = 0; i < N / 2; i++) db[i] = 20 * Math.log10(Math.hypot(re[i], im[i]) / N + 1e-12);
  return db;
}

function run(signal, sensitivity = 55, setup) {
  const det = new ClapDetector({ sampleRate: SR, fftSize: N });
  det.setSensitivity(sensitivity);
  if (setup) setup(det);
  const hits = [];
  for (let end = N; end <= signal.length; end += HOP) {
    const frame = signal.subarray(end - N, end);
    const t = (end / SR) * 1000;
    if (det.process(t, analyse(frame), frame).clap) hits.push(t);
  }
  return hits;
}

function room(seconds, seed = 7) {
  const r = rng(seed);
  const s = new Float32Array(Math.round(seconds * SR));
  for (let i = 0; i < s.length; i++) s[i] = r() * 0.002;
  return s;
}

// Resonanter Bandpass, damit Rauschen wie ein Klatschen (um 2 kHz) klingt
function bandpass(f0, q) {
  const w = (2 * Math.PI * f0) / SR, a = Math.sin(w) / (2 * q);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => {
    const y = (a * x - a * x2 + 2 * Math.cos(w) * y1 - (1 - a) * y2) / (1 + a);
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
}

function addClap(s, at, amp = 0.7, seed = 11) {
  const r = rng(seed), f = bandpass(2200, 0.9);
  const start = Math.round(at * SR);
  const burst = new Float32Array(Math.round(0.06 * SR));
  let max = 0;
  for (let i = 0; i < burst.length; i++) {
    burst[i] = f(r()) * Math.exp(-i / (0.009 * SR));
    max = Math.max(max, Math.abs(burst[i]));
  }
  for (let i = 0; i < burst.length; i++) s[start + i] += (burst[i] / max) * amp;
  return s;
}

function addSpeech(s, at, dur, amp = 0.5) {
  const start = Math.round(at * SR);
  for (let i = 0; i < dur * SR; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.02) * Math.min(1, (dur - t) / 0.05);
    let v = 0;
    for (let h = 1; h <= 25; h++) {
      const f = 140 * h;
      const formant = Math.exp(-(((f - 600) / 300) ** 2)) + 0.35 * Math.exp(-(((f - 1700) / 300) ** 2)) + 0.03;
      v += Math.sin(2 * Math.PI * f * t) * formant;
    }
    s[start + i] += v * env * amp * 0.35;
  }
  return s;
}

test('erkennt ein einzelnes Klatschen genau einmal', () => {
  const hits = run(addClap(room(1.5), 0.6));
  assert.strictEqual(hits.length, 1);
  assert.ok(hits[0] > 600 && hits[0] < 780, `Latenz zu gross: ${hits[0] - 600} ms`);
});

test('erkennt mehrere Klatscher hintereinander', () => {
  const s = room(3);
  addClap(s, 0.5, 0.7, 11);
  addClap(s, 1.1, 0.5, 23);
  addClap(s, 1.7, 0.8, 37);
  assert.strictEqual(run(s).length, 3);
});

test('Cooldown: Doppelschlag innerhalb 200 ms loest nur einmal aus', () => {
  const s = room(1.5);
  addClap(s, 0.5);
  addClap(s, 0.7, 0.7, 23);
  assert.strictEqual(run(s).length, 1);
});

test('ignoriert Sprache', () => {
  const s = room(3);
  addSpeech(s, 0.4, 0.5);
  addSpeech(s, 1.2, 0.18);
  addSpeech(s, 1.8, 0.8, 0.8);
  assert.strictEqual(run(s).length, 0);
});

test('ignoriert leises Tastaturtippen', () => {
  const s = room(2);
  for (let i = 0; i < 10; i++) addClap(s, 0.3 + i * 0.13, 0.05, 50 + i);
  assert.strictEqual(run(s).length, 0);
});

test('ignoriert anhaltendes lautes Rauschen', () => {
  const s = room(2);
  const r = rng(99);
  for (let i = Math.round(0.5 * SR); i < 1.5 * SR; i++) s[i] += r() * 0.4;
  assert.strictEqual(run(s).length, 0);
});

test('Empfindlichkeit aendert die Schwelle', () => {
  const quiet = () => addClap(room(1.5), 0.6, 0.09);
  assert.strictEqual(run(quiet(), 10).length, 0);
  assert.strictEqual(run(quiet(), 95).length, 1);
});

test('suppress() blendet eigene Soundeffekte aus', () => {
  const hits = run(addClap(room(1.5), 0.6), 55, (d) => d.suppress(550, 800));
  assert.strictEqual(hits.length, 0);
});

function runEvents(signal) {
  const det = new ClapDetector({ sampleRate: SR, fftSize: N });
  const events = { claps: 0, doubles: 0, peaks: [] };
  for (let end = N; end <= signal.length; end += HOP) {
    const frame = signal.subarray(end - N, end);
    const r = det.process((end / SR) * 1000, analyse(frame), frame);
    if (r.clap) { events.claps++; events.peaks.push(r.peak); }
    if (r.double) events.doubles++;
  }
  return events;
}

test('Doppelklatschen: erster Schlag zaehlt, zweiter meldet double', () => {
  const s = room(1.8);
  addClap(s, 0.5);
  addClap(s, 0.78, 0.65, 23);
  const e = runEvents(s);
  assert.strictEqual(e.claps, 1);
  assert.strictEqual(e.doubles, 1);
});

test('Klatschen im Abstand von 600 ms ist kein Doppelklatschen', () => {
  const s = room(2);
  addClap(s, 0.5);
  addClap(s, 1.1, 0.7, 23);
  const e = runEvents(s);
  assert.strictEqual(e.claps, 2);
  assert.strictEqual(e.doubles, 0);
});

test('leises Echo ist kein Doppelklatschen', () => {
  const s = room(1.8);
  addClap(s, 0.5, 0.9);
  addClap(s, 0.75, 0.2, 23);
  assert.strictEqual(runEvents(s).doubles, 0);
});

test('meldet die Lautstaerke eines Klatschens fuer das Einmessen', () => {
  const e = runEvents(addClap(room(1.5), 0.6, 0.5));
  assert.ok(Math.abs(e.peaks[0] - 0.5) < 0.05, `peak ${e.peaks[0]}`);
});

test('Einmessen: Schwelle liegt unter dem leisesten Klatschen', () => {
  const s = ClapDetector.sensitivityFor([0.6, 0.3, 0.5]);
  const det = new ClapDetector();
  det.setSensitivity(s);
  assert.ok(det.minPeak < 0.3 && det.minPeak > 0.08, `minPeak ${det.minPeak}`);
});

// Klatscher mit anderem Klang: f0 = Schwerpunkt in Hz
function addTonedClap(s, at, f0, amp = 0.7, seed = 11) {
  const r = rng(seed), f = bandpass(f0, 1.1);
  const burst = new Float32Array(Math.round(0.06 * SR));
  let max = 0;
  for (let i = 0; i < burst.length; i++) {
    burst[i] = f(r()) * Math.exp(-i / (0.009 * SR));
    max = Math.max(max, Math.abs(burst[i]));
  }
  for (let i = 0; i < burst.length; i++) s[Math.round(at * SR) + i] += (burst[i] / max) * amp;
  return s;
}

test('erkennt leiseres Klatschen aus etwas Entfernung', () => {
  for (const seed of [11, 23, 37]) {
    assert.strictEqual(run(addClap(room(1.5), 0.6, 0.09, seed)).length, 1, `seed ${seed}`);
  }
});

test('erkennt hohl und hell klingende Klatscher', () => {
  for (const f0 of [700, 900, 3500, 6000]) {
    for (const seed of [11, 23, 37]) {
      assert.strictEqual(run(addTonedClap(room(1.5), 0.6, f0, 0.5, seed)).length, 1, `${f0} Hz, seed ${seed}`);
    }
  }
});

test('ignoriert kurze Silben und Dumpfes (Faust auf den Tisch)', () => {
  const s = room(4);
  for (let i = 0; i < 6; i++) addSpeech(s, 0.4 + i * 0.3, 0.13, 0.7);
  addTonedClap(s, 2.6, 150, 0.8);
  addTonedClap(s, 3.2, 250, 0.8, 23);
  assert.strictEqual(run(s).length, 0);
});
