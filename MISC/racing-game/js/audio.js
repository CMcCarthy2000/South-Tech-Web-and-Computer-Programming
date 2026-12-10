(function () {
  'use strict';

  const RADIO_STATIONS = [
    { id: 'off', name: 'RADIO OFF', genre: 'Ambient City', bpm: 0, root: 0 },
    { id: 'rls', name: 'RADIO LOS SANTOS', genre: 'West Coast Hip-Hop', bpm: 96, root: 55 },
    { id: 'nsp', name: 'NON-STOP-POP FM', genre: 'Electro Synth Pop', bpm: 122, root: 73.4 },
    { id: 'lsr', name: 'LOS SANTOS ROCK', genre: 'Classic Highway Rock', bpm: 112, root: 65.4 },
    { id: 'wcc', name: 'WEST COAST CLASSICS', genre: '90s G-Funk Synth', bpm: 92, root: 49 },
  ];

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.initialized = false;
      this.masterGain = null;
      this.osc1 = null;
      this.osc2 = null;
      this.engineGain = null;
      this.engineFilter = null;
      this.screechGain = null;
      this.nitroGain = null;
      this.sirenOsc = null;
      this.sirenGain = null;

      this.stationIndex = 1; // Default Radio Los Santos
      this.radioTimer = 0;
      this.radioStep = 0;
    }

    init() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume();
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.38;
      this.masterGain.connect(this.ctx.destination);

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 340;
      this.engineFilter.Q.value = 2.5;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      this.osc1 = this.ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc1.frequency.value = 55;

      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = 'triangle';
      this.osc2.frequency.value = 110;

      this.osc1.connect(this.engineFilter);
      this.osc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      this.osc1.start();
      this.osc2.start();

      // Police Siren
      this.sirenOsc = this.ctx.createOscillator();
      this.sirenOsc.type = 'sawtooth';
      this.sirenOsc.frequency.value = 650;
      const sirenFilter = this.ctx.createBiquadFilter();
      sirenFilter.type = 'lowpass';
      sirenFilter.frequency.value = 1600;
      this.sirenGain = this.ctx.createGain();
      this.sirenGain.gain.value = 0;
      this.sirenOsc.connect(sirenFilter);
      sirenFilter.connect(this.sirenGain);
      this.sirenGain.connect(this.masterGain);
      this.sirenOsc.start();

      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) output[i] = Math.random() * 2 - 1;

      const screechSrc = this.ctx.createBufferSource();
      screechSrc.buffer = noiseBuffer;
      screechSrc.loop = true;
      const screechFilter = this.ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1450;
      screechFilter.Q.value = 5.5;
      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;
      screechSrc.connect(screechFilter);
      screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.masterGain);
      screechSrc.start();

      const nitroSrc = this.ctx.createBufferSource();
      nitroSrc.buffer = noiseBuffer;
      nitroSrc.loop = true;
      const nitroFilter = this.ctx.createBiquadFilter();
      nitroFilter.type = 'bandpass';
      nitroFilter.frequency.value = 620;
      nitroFilter.Q.value = 1.1;
      this.nitroGain = this.ctx.createGain();
      this.nitroGain.gain.value = 0;
      nitroSrc.connect(nitroFilter);
      nitroFilter.connect(this.nitroGain);
      this.nitroGain.connect(this.masterGain);
      nitroSrc.start();

      this.initialized = true;
    }

    setMuted(mute) {
      this.muted = mute;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.38, this.ctx.currentTime, 0.04);
      }
    }

    setStation(index) {
      this.stationIndex = ((index % RADIO_STATIONS.length) + RADIO_STATIONS.length) % RADIO_STATIONS.length;
      return RADIO_STATIONS[this.stationIndex];
    }

    updateCarAudio(car, active, dt, wantedLevel, nearestCopDist) {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      if (!active || !car) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.08);
        this.screechGain.gain.setTargetAtTime(0, now, 0.05);
        this.nitroGain.gain.setTargetAtTime(0, now, 0.05);
        this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
        return;
      }

      const rpmNorm = Math.max(0, Math.min(1, (car.rpm - 900) / 7200));
      const baseFreq = 44 + rpmNorm * 145 + (car.isBoosting ? 24 : 0);
      this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.03);
      this.osc2.frequency.setTargetAtTime(baseFreq * 1.99, now, 0.03);
      this.engineFilter.frequency.setTargetAtTime(220 + rpmNorm * 1400, now, 0.04);
      this.engineGain.gain.setTargetAtTime(0.18 + rpmNorm * 0.14, now, 0.04);

      const screech = car.isDrifting ? Math.min(0.22, 0.06 + car.driftIntensity * 0.16) : 0;
      this.screechGain.gain.setTargetAtTime(screech, now, 0.04);

      const nitroLevel = car.isBoosting ? 0.24 : 0;
      this.nitroGain.gain.setTargetAtTime(nitroLevel, now, 0.05);

      // LAPD Siren
      if (wantedLevel > 0 && nearestCopDist < 220) {
        const vol = Math.max(0.02, 0.14 * (1 - nearestCopDist / 220));
        const wail = 680 + Math.sin(now * 4.8) * 260;
        this.sirenOsc.frequency.setTargetAtTime(wail, now, 0.03);
        this.sirenGain.gain.setTargetAtTime(vol, now, 0.06);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
      }

      // Procedural GTA Radio Groove
      const st = RADIO_STATIONS[this.stationIndex];
      if (st && st.bpm > 0 && !this.muted && dt) {
        this.radioTimer += dt;
        const stepDur = 60 / st.bpm / 2; // 8th notes
        if (this.radioTimer >= stepDur) {
          this.radioTimer -= stepDur;
          this.triggerRadioStep(st, this.radioStep++);
        }
      }
    }

    triggerRadioStep(st, step) {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      const s = step % 8;

      // Kick / bass on beats 0, 3, 4, 6
      if (s === 0 || s === 4 || (st.id === 'rls' && s === 3) || (st.id === 'nsp' && s % 2 === 0)) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = st.id === 'lsr' ? 'sawtooth' : 'sine';
        const scale = [1, 1.189, 1.335, 1.498][Math.floor(step / 8) % 4];
        osc.frequency.setValueAtTime(st.root * scale, now);
        osc.frequency.exponentialRampToValueAtTime(st.root * 0.75, now + 0.16);
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.19);
      }

      // Lead synth arpeggio / G-funk whistle
      if (s % 2 === 1 || st.id === 'wcc') {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = st.id === 'wcc' ? 'sine' : st.id === 'nsp' ? 'triangle' : 'square';
        const notes = [4, 4.75, 5.33, 6, 7.1, 6, 5.33, 4.75];
        osc.frequency.setValueAtTime(st.root * notes[s], now);
        g.gain.setValueAtTime(0.035, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.15);
      }
    }

    playBeep(freq, duration) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + duration);
    }

    playImpact(strength) {
      if (!this.initialized || !this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.18);
      const vol = Math.min(0.42, 0.08 + strength * 0.02);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.22);
    }
  }

  window.GameAudio = { SoundEngine, RADIO_STATIONS };
})();
