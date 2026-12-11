'use strict';
// Mikrofon -> AnalyserNode -> ClapDetector
(function (root) {
  const FFT_SIZE = 1024;

  class Mic {
    // onState: 'on' | 'off' | 'blocked'
    constructor({ onClap, onDouble, onState }) {
      this.onClap = onClap;
      this.onDouble = onDouble;
      this.onState = onState;
      this.level = 0;
      this.sensitivity = 55;
      this.detector = null;
      this.run = 0;
    }

    setSensitivity(value) {
      this.sensitivity = value;
      if (this.detector) this.detector.setSensitivity(value);
    }

    suppress(fromMs, toMs) {
      if (this.detector) this.detector.suppress(fromMs, toMs);
    }

    async start() {
      this.stop(false);
      const run = this.run;
      try {
        // Browser-Filter aus: Rauschunterdrueckung wuerde das Klatschen wegbuegeln
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
        });
        if (run !== this.run) { stream.getTracks().forEach((t) => t.stop()); return; }
        this.stream = stream;
        this.ctx = new AudioContext();
        await this.ctx.resume();
        const analyser = this.ctx.createAnalyser();
        analyser.fftSize = FFT_SIZE;
        analyser.smoothingTimeConstant = 0;
        this.ctx.createMediaStreamSource(stream).connect(analyser);

        this.detector = new ClapDetector({ sampleRate: this.ctx.sampleRate, fftSize: FFT_SIZE });
        this.detector.setSensitivity(this.sensitivity);
        const freq = new Float32Array(analyser.frequencyBinCount);
        const time = new Float32Array(FFT_SIZE);
        this.timer = setInterval(() => {
          analyser.getFloatFrequencyData(freq);
          analyser.getFloatTimeDomainData(time);
          const result = this.detector.process(performance.now(), freq, time);
          this.level = Math.max(result.level, this.level * 0.88);
          if (result.clap) this.onClap(result.peak);
          if (result.double) this.onDouble(result.peak);
        }, 10);

        // Geraet abgezogen: neu verbinden
        stream.getAudioTracks()[0].addEventListener('ended', () => {
          if (run === this.run) setTimeout(() => run === this.run && this.start(), 1000);
        });
        this.onState('on');
      } catch (err) {
        console.warn('Mikrofon nicht verfuegbar:', err.name, err.message);
        if (run === this.run) this.onState('blocked');
      }
    }

    stop(notify = true) {
      this.run++;
      clearInterval(this.timer);
      if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
      if (this.ctx) this.ctx.close();
      this.stream = this.ctx = this.detector = null;
      this.level = 0;
      if (notify) this.onState('off');
    }
  }

  root.Mic = Mic;
})(window);
