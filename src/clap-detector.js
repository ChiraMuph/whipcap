'use strict';
// Klatsch-Erkennung. Ein Klatschen ist: laut, ploetzlich, mit viel Energie
// zwischen 600 Hz (hohl geklatscht) und 7,5 kHz (hell), und nach weniger als 100 ms wieder weg.
(function (root) {
  const BAND = [600, 7500];
  const FULL = [100, 12000];
  const MIN_SHARE = 0.3;    // Anteil des Klatsch-Bands an der Gesamtenergie
  const MIN_ATTACK = 4;     // Faktor gegenueber den letzten Millisekunden
  const MID_MS = 45;        // schon hier ist ein Klatschen deutlich leiser (eine Silbe nicht)
  const MID_RATIO = 0.4;
  const DECAY_MS = 90;      // danach muss der Knall abgeklungen sein
  const DECAY_RATIO = 0.18;
  const COOLDOWN_MS = 400;
  const DOUBLE_MS = [150, 450]; // Abstand der beiden Schlaege beim Doppelklatschen
  const DOUBLE_RATIO = 0.4;     // leisere Nachklaenge (Echo) zaehlen nicht

  // Lautstaerke-Schwelle zur Empfindlichkeit (0..100)
  const QUIETEST = 0.4, RANGE = 0.05;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  class ClapDetector {
    static minPeakFor(sensitivity) {
      return QUIETEST * Math.pow(RANGE, clamp(sensitivity, 0, 100) / 100);
    }

    constructor({ sampleRate = 48000, fftSize = 1024 } = {}) {
      this.binHz = sampleRate / fftSize;
      this.floor = 1e-9;
      this.history = [];
      this.pending = null;
      this.blockedUntil = 0;
      this.last = null; // letztes Klatschen { start, peak, doubled }
      this.muted = [];
      this.setSensitivity(55);
    }

    // 0 = unempfindlich, 100 = sehr empfindlich
    setSensitivity(value) {
      const s = clamp(value, 0, 100) / 100;
      this.minPeak = ClapDetector.minPeakFor(value);
      this.minRise = Math.pow(10, (22 - 13 * s) / 10);
    }

    // Empfindlichkeit so, dass die Schwelle beim halben leisesten Klatschen liegt
    static sensitivityFor(peaks) {
      const target = 0.5 * Math.min(...peaks);
      const s = (Math.log(target / QUIETEST) / Math.log(RANGE)) * 100;
      return Math.round(clamp(s, 15, 92));
    }

    _secondClap(t) {
      const since = this.last && !this.last.doubled ? t - this.last.start : -1;
      return since >= DOUBLE_MS[0] && since <= DOUBLE_MS[1];
    }

    // Zeitfenster (ms), in dem eigene Soundeffekte nicht zaehlen
    suppress(from, to) {
      this.muted.push([from, to]);
    }

    _energy(freqDb, [lo, hi]) {
      const a = Math.max(1, Math.round(lo / this.binHz));
      const b = Math.min(freqDb.length - 1, Math.round(hi / this.binHz));
      let sum = 0;
      for (let i = a; i <= b; i++) sum += Math.pow(10, freqDb[i] / 10);
      return sum;
    }

    process(t, freqDb, samples) {
      let peak = 0;
      for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
      const band = this._energy(freqDb, BAND);
      const share = band / (this._energy(freqDb, FULL) + 1e-15);

      // Referenz fuer den Anstieg: der Pegel kurz vor diesem Frame
      this.history = this.history.filter((h) => t - h.t <= 70);
      const older = this.history.filter((h) => t - h.t >= 20);
      const before = older.length ? Math.min(...older.map((h) => h.band)) : this.floor;
      this.history.push({ t, band });

      this.muted = this.muted.filter(([, to]) => to > t);
      const isMuted = this.muted.some(([from]) => t >= from);

      let clap = false, double = false, clapPeak = 0;
      if (isMuted) {
        this.pending = null;
      } else if (this.pending) {
        const p = this.pending;
        if (band > p.max) { p.max = band; p.maxAt = t; }
        if (t - p.start < 40) p.peak = Math.max(p.peak, peak);
        if (t - p.start >= MID_MS && p.mid === undefined) p.mid = band / p.max;
        if (t - p.start >= DECAY_MS) {
          // Kurzer Transient: Energie ist wieder deutlich unter dem Maximum
          if (p.mid < MID_RATIO && band < p.max * DECAY_RATIO && p.maxAt - p.start < 40) {
            if (this._secondClap(p.start) && p.peak >= this.last.peak * DOUBLE_RATIO) {
              double = true;
              this.last.doubled = true;
              clapPeak = p.peak;
              this.blockedUntil = p.start + COOLDOWN_MS;
            } else if (p.start >= this.blockedUntil) {
              clap = true;
              clapPeak = p.peak;
              this.last = { start: p.start, peak: p.peak, doubled: false };
              this.blockedUntil = p.start + COOLDOWN_MS;
            }
          }
          this.pending = null;
        }
      } else if (
        (t >= this.blockedUntil || this._secondClap(t)) &&
        peak >= this.minPeak &&
        share >= MIN_SHARE &&
        band >= this.floor * this.minRise &&
        band >= before * MIN_ATTACK
      ) {
        this.pending = { start: t, max: band, maxAt: t, peak };
      }

      if (!this.pending) this.floor = Math.max(1e-9, this.floor * 0.97 + band * 0.03);
      return { clap, double, peak: clapPeak, level: peak };
    }
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { ClapDetector };
  else root.ClapDetector = ClapDetector;
})(this);
