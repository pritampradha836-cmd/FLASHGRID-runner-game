/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type MusicMode = 'stopped' | 'playing' | 'shop';

export interface MusicModulationParams {
  mode: MusicMode;
  speedRatio: number; // Effective speed / RUN_SPEED_BASE (1.0+)
  speedMultiplier: number; // 1.0 normal, >1.0 during Speed Boost
  speedBoostActive: boolean;
  invincibilityActive: boolean;
  level: number;
}

// Synthwave chord progression in D minor (4 bars: Dm -> Bb -> F -> C)
// MIDI note numbers for bass root and upper arpeggio chord tones
interface ChordStep {
  bassMidi: number;
  arpMidi: number[];
  leadMidi: number[];
}

const PROGRESSION: ChordStep[] = [
  // Bar 0: Dm (D2 bass; D4, F4, A4, D5, E5 arp)
  { bassMidi: 38, arpMidi: [62, 65, 69, 74, 69, 65, 76, 74], leadMidi: [74, 77, 81, 86] },
  // Bar 1: Bb (Bb1 bass; Bb3, D4, F4, Bb4, C5 arp)
  { bassMidi: 34, arpMidi: [58, 62, 65, 70, 65, 62, 72, 70], leadMidi: [70, 74, 77, 82] },
  // Bar 2: F (F2 bass; F4, A4, C5, F5, G5 arp)
  { bassMidi: 41, arpMidi: [65, 69, 72, 77, 72, 69, 79, 77], leadMidi: [77, 81, 84, 89] },
  // Bar 3: C (C2 bass; C4, E4, G4, C5, D5 arp)
  { bassMidi: 36, arpMidi: [60, 64, 67, 72, 67, 64, 74, 72], leadMidi: [72, 76, 79, 84] },
];

const midiToFreq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

const clamp = (val: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, val));

export class AudioController {
  ctx: AudioContext | null = null;
  masterGain: GainNode | null = null;
  sfxGain: GainNode | null = null;
  musicGain: GainNode | null = null;
  musicFilter: BiquadFilterNode | null = null;
  delayNode: DelayNode | null = null;
  delayFeedbackGain: GainNode | null = null;
  delayWetGain: GainNode | null = null;
  noiseBuffer: AudioBuffer | null = null;

  private isMuted = false;
  private isMusicRunning = false;
  private schedulerTimer: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0; // 0..63 (4 bars of 16th notes)

  // Live modulated synthwave parameters
  private mode: MusicMode = 'stopped';
  private currentBpm = 114;
  private targetBpm = 114;
  private currentPitchFactor = 1.0;
  private targetPitchFactor = 1.0;
  private currentIntensity = 0.0; // 0..1+ power-up / speed intensity
  private targetIntensity = 0.0;
  private speedBoostActive = false;
  private invincibilityActive = false;
  private level = 1;

  constructor() {
    // Lazy initialization on first user gesture
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);

      // Dedicated SFX bus so SFX stay punchy above music
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 1.0;
      this.sfxGain.connect(this.masterGain);

      // Synthwave Music bus with resonant lowpass filter + retro slap/echo delay
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.48;

      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 1400;
      this.musicFilter.Q.value = 2.2;

      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.26;

      this.delayFeedbackGain = this.ctx.createGain();
      this.delayFeedbackGain.gain.value = 0.28;

      this.delayWetGain = this.ctx.createGain();
      this.delayWetGain.gain.value = 0.22;

      // Routing: musicFilter -> musicGain -> masterGain
      //          musicFilter -> delayNode -> delayWetGain -> musicGain
      //          delayNode -> delayFeedbackGain -> delayNode
      this.musicFilter.connect(this.musicGain);
      this.musicFilter.connect(this.delayNode);
      this.delayNode.connect(this.delayFeedbackGain);
      this.delayFeedbackGain.connect(this.delayNode);
      this.delayNode.connect(this.delayWetGain);
      this.delayWetGain.connect(this.musicGain);
      this.musicGain.connect(this.masterGain);

      // Pre-build reusable 1-second white noise buffer for drums & impact SFX
      const sampleRate = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, sampleRate, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < sampleRate; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted: boolean) {
    this.isMuted = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, now, 0.03);
    }
  }

  getMuted(): boolean {
    return this.isMuted;
  }

  startMusic() {
    if (!this.ctx) this.init();
    if (!this.ctx) return;

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (this.isMusicRunning) return;

    this.isMusicRunning = true;
    this.currentStep = 0;
    this.nextStepTime = this.ctx.currentTime + 0.06;

    if (this.musicGain) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(0.48, now, 0.08);
    }

    this.schedulerTimer = window.setInterval(() => this.schedulerTick(), 25);
  }

  stopMusic() {
    this.mode = 'stopped';
    this.isMusicRunning = false;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.ctx && this.musicGain) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(0.0001, now, 0.08);
    }
  }

  /**
   * Modulates synthwave tempo (BPM), harmonic frequency/pitch shift,
   * resonant lowpass filter cutoff, and active power-up intensity layers.
   */
  updateMusicParams(params: MusicModulationParams) {
    this.mode = params.mode;
    this.speedBoostActive = params.speedBoostActive;
    this.invincibilityActive = params.invincibilityActive;
    this.level = params.level;

    if (params.mode === 'stopped') {
      if (this.isMusicRunning) {
        this.stopMusic();
      }
      return;
    }

    // Start music automatically if AudioContext is already initialized and unlocked
    if (!this.isMusicRunning && this.ctx && this.ctx.state === 'running') {
      this.startMusic();
    }

    const multDelta = Math.max(0, params.speedMultiplier - 1);
    const ratioDelta = Math.max(0, params.speedRatio - 1);

    // 1. Tempo modulation driven by speed multiplier + run progression + power-ups
    const shopSlowdown = params.mode === 'shop' ? -24 : 0;
    this.targetBpm = clamp(
      114 +
        ratioDelta * 20 +
        multDelta * 46 +
        (params.invincibilityActive ? 8 : 0) +
        shopSlowdown,
      90,
      182
    );

    // 2. Frequency / Pitch modulation based on current speed multiplier
    // At speedMultiplier = 1.55, lifts pitch smoothly by ~+2 semitones (1.122x)
    // plus subtle progression tension for a clear energetic frequency shift.
    const semitoneLift =
      multDelta * 3.6 +
      Math.min(ratioDelta, 1.2) * 0.45 +
      (params.invincibilityActive ? 0.5 : 0);
    this.targetPitchFactor =
      params.mode === 'shop' ? 1.0 : Math.pow(2, semitoneLift / 12);

    // 3. Intensity (0..1) climbs with speed multiplier, level, and active power-ups
    const powerUpBoost =
      (params.speedBoostActive ? 0.52 : 0) +
      (params.invincibilityActive ? 0.48 : 0);
    this.targetIntensity =
      params.mode === 'shop'
        ? 0.12
        : clamp(0.2 + ratioDelta * 0.22 + multDelta * 0.65 + powerUpBoost, 0.15, 1.0);

    // Smoothly slew live parameters toward targets
    this.currentBpm += (this.targetBpm - this.currentBpm) * 0.12;
    this.currentPitchFactor += (this.targetPitchFactor - this.currentPitchFactor) * 0.1;
    this.currentIntensity += (this.targetIntensity - this.currentIntensity) * 0.12;

    if (this.ctx && this.musicFilter && this.musicGain && this.delayNode && this.delayWetGain) {
      const now = this.ctx.currentTime;

      // Filter cutoff opens dramatically as speed multiplier & power-up intensity climb
      const targetCutoff =
        params.mode === 'shop'
          ? 680
          : clamp(1150 + this.currentIntensity * 3900 + multDelta * 1800, 680, 6800);
      const targetQ =
        params.mode === 'shop'
          ? 1.5
          : clamp(1.8 + this.currentIntensity * 4.5, 1.5, 6.8);
      const targetGain =
        params.mode === 'shop'
          ? 0.28
          : clamp(0.44 + this.currentIntensity * 0.18, 0.3, 0.64);

      this.musicFilter.frequency.setTargetAtTime(targetCutoff, now, 0.08);
      this.musicFilter.Q.setTargetAtTime(targetQ, now, 0.08);
      this.musicGain.gain.setTargetAtTime(targetGain, now, 0.08);

      // Sync stereo echo delay to dotted-eighth of current modulated tempo
      const sixteenthSec = 60 / this.currentBpm / 4;
      const dottedEighth = clamp(sixteenthSec * 3, 0.14, 0.48);
      this.delayNode.delayTime.setTargetAtTime(dottedEighth, now, 0.1);
      this.delayWetGain.gain.setTargetAtTime(
        params.invincibilityActive ? 0.34 : 0.2 + this.currentIntensity * 0.1,
        now,
        0.1
      );
    }
  }

  private schedulerTick() {
    if (!this.ctx || !this.isMusicRunning || this.ctx.state !== 'running') return;

    const scheduleAheadTime = 0.12; // 120ms lookahead
    // Guard against tab-switch catch-up bursts
    if (this.nextStepTime < this.ctx.currentTime - 0.2) {
      this.nextStepTime = this.ctx.currentTime + 0.04;
    }

    while (this.nextStepTime < this.ctx.currentTime + scheduleAheadTime) {
      this.scheduleStep(this.currentStep, this.nextStepTime);
      const secondsPer16th = 60 / this.currentBpm / 4;
      this.nextStepTime += secondsPer16th;
      this.currentStep = (this.currentStep + 1) % 64;
    }
  }

  private scheduleStep(step: number, time: number) {
    if (!this.ctx || !this.musicFilter) return;

    const bar = Math.floor(step / 16);
    const stepInBar = step % 16;
    const chord = PROGRESSION[bar];
    const stepDur = 60 / this.currentBpm / 4;
    const pitch = this.currentPitchFactor;
    const intensity = this.currentIntensity;
    const isShop = this.mode === 'shop';

    // 1. Driving 16th-Note Synthwave Bassline
    // Emphasize downbeats and offbeats for classic Outrun pulse
    const isAccentBass = stepInBar % 4 === 0 || stepInBar % 4 === 2;
    const bassFreq = midiToFreq(chord.bassMidi) * pitch;
    const bassVol = isShop
      ? (stepInBar % 4 === 0 ? 0.18 : 0.07)
      : (isAccentBass ? 0.24 : 0.15) * (0.9 + intensity * 0.25);
    this.triggerSynthBass(bassFreq, time, stepDur * 0.88, bassVol, intensity);

    // 2. Drums (skipped / minimal in Shop lounge mode)
    if (!isShop) {
      // Four-on-the-floor kick on beats 1, 2, 3, 4 (steps 0, 4, 8, 12)
      if (stepInBar % 4 === 0) {
        this.triggerKick(time, 0.42 + intensity * 0.16);
      }

      // Gated 80s snare on beats 2 & 4 (steps 4, 12)
      if (stepInBar === 4 || stepInBar === 12) {
        this.triggerSnare(time, 0.22 + intensity * 0.14);
      }

      // Hi-hats: offbeat 8ths normally, escalating to 16th-note drive during power-ups or high speed
      const highEnergyHats = this.speedBoostActive || this.invincibilityActive || intensity > 0.62;
      if (highEnergyHats || stepInBar % 2 === 1) {
        const isOffbeat = stepInBar % 4 === 2;
        this.triggerHiHat(time, isOffbeat ? 0.095 : 0.045, isOffbeat ? 0.065 : 0.03);
      }
    }

    // 3. Shimmering Synthwave Arpeggiator
    const arpPatternActive = isShop ? stepInBar % 4 === 0 : stepInBar % 2 === 0 || intensity > 0.45;
    if (arpPatternActive) {
      const arpNote = chord.arpMidi[stepInBar % chord.arpMidi.length];
      const arpFreq = midiToFreq(arpNote) * pitch;
      const arpVol = isShop ? 0.09 : 0.085 + intensity * 0.085;
      this.triggerArpNote(arpFreq, time, stepDur * (isShop ? 2.4 : 1.35), arpVol, false);

      // During Speed Boost or Invincibility, double with an intense upper-register shimmer
      if (!isShop && (this.speedBoostActive || this.invincibilityActive)) {
        const shimmerOffset = this.invincibilityActive ? 19 : 12;
        const highFreq = midiToFreq(arpNote + shimmerOffset) * pitch;
        this.triggerArpNote(highFreq, time, stepDur * 0.9, 0.075, true);
      }
    }

    // 4. Power-Up Hyperdrive / Invincibility Overdrive Lead & Harmonic Pad
    if (!isShop && (this.speedBoostActive || this.invincibilityActive || this.level >= 2)) {
      const leadSteps = this.speedBoostActive || this.invincibilityActive
        ? [0, 3, 6, 8, 11, 14]
        : [0, 6, 12];
      const leadIdx = leadSteps.indexOf(stepInBar);
      if (leadIdx !== -1) {
        const noteMidi = chord.leadMidi[leadIdx % chord.leadMidi.length];
        const leadFreq = midiToFreq(noteMidi) * pitch;
        const leadVol = this.speedBoostActive || this.invincibilityActive ? 0.11 : 0.055;
        this.triggerPowerLead(leadFreq, time, stepDur * 2.1, leadVol, this.invincibilityActive);
      }
    }
  }

  private triggerSynthBass(freq: number, time: number, dur: number, volume: number, intensity: number) {
    if (!this.ctx || !this.musicFilter) return;

    const saw = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    saw.type = 'sawtooth';
    saw.frequency.setValueAtTime(freq, time);

    sub.type = 'triangle';
    sub.frequency.setValueAtTime(freq * 0.5, time);

    // Per-note filter pluck that opens higher with intensity
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(3.2 + intensity * 3.0, time);
    filter.frequency.setValueAtTime(280 + intensity * 1400, time);
    filter.frequency.exponentialRampToValueAtTime(160 + intensity * 320, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    saw.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicFilter);

    saw.start(time);
    sub.start(time);
    saw.stop(time + dur + 0.02);
    sub.stop(time + dur + 0.02);
  }

  private triggerArpNote(freq: number, time: number, dur: number, volume: number, bright: boolean) {
    if (!this.ctx || !this.musicFilter) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = bright ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    osc.detune.setValueAtTime(bright ? 7 : -4, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    osc.connect(gain);
    gain.connect(this.musicFilter);

    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private triggerPowerLead(freq: number, time: number, dur: number, volume: number, crystalline: boolean) {
    if (!this.ctx || !this.musicFilter) return;

    // Detuned dual-oscillator supersaw / crystalline lead
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = crystalline ? 'sine' : 'sawtooth';
    osc2.type = crystalline ? 'triangle' : 'sawtooth';

    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(crystalline ? freq * 1.5 : freq, time); // Fifth shimmer for invincibility
    osc1.detune.setValueAtTime(-9, time);
    osc2.detune.setValueAtTime(9, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.musicFilter);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.02);
    osc2.stop(time + dur + 0.02);
  }

  private triggerKick(time: number, volume: number) {
    if (!this.ctx || !this.musicGain) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(148 * Math.min(this.currentPitchFactor, 1.15), time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);

    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

    osc.connect(gain);
    // Route kick directly into musicGain so it stays tight and punchy below the filter
    gain.connect(this.musicGain);

    osc.start(time);
    osc.stop(time + 0.17);
  }

  private triggerSnare(time: number, volume: number) {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;

    // Noise burst through bandpass for gated 80s snare crack
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1850, time);
    filter.Q.setValueAtTime(0.9, time);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(volume, time);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.musicGain);

    // Tonal punch body
    const body = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(210, time);
    body.frequency.exponentialRampToValueAtTime(110, time + 0.08);
    bodyGain.gain.setValueAtTime(volume * 0.55, time);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.09);

    body.connect(bodyGain);
    bodyGain.connect(this.musicGain);

    noise.start(time);
    noise.stop(time + 0.16);
    body.start(time);
    body.stop(time + 0.1);
  }

  private triggerHiHat(time: number, volume: number, dur: number) {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7200, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    noise.connect(hp);
    hp.connect(gain);
    gain.connect(this.musicGain);

    noise.start(time);
    noise.stop(time + dur + 0.01);
  }

  // --- Gameplay Sound Effects ---

  playGemCollect() {
    if (!this.ctx || !this.sfxGain) this.init();
    if (!this.ctx || !this.sfxGain) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(1200, t);
    osc.frequency.exponentialRampToValueAtTime(2000, t + 0.1);

    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.15);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(t);
    osc.stop(t + 0.15);
  }

  playLetterCollect() {
    if (!this.ctx || !this.sfxGain) this.init();
    if (!this.ctx || !this.sfxGain) return;

    const t = this.ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99];

    freqs.forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = 'triangle';
      osc.frequency.value = f;

      const start = t + i * 0.04;
      const dur = 0.3;

      gain.gain.setValueAtTime(0.3, start);
      gain.gain.exponentialRampToValueAtTime(0.01, start + dur);

      osc.connect(gain);
      gain.connect(this.sfxGain!);

      osc.start(start);
      osc.stop(start + dur);
    });
  }

  playJump(isDouble = false) {
    if (!this.ctx || !this.sfxGain) this.init();
    if (!this.ctx || !this.sfxGain) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    const startFreq = isDouble ? 400 : 200;
    const endFreq = isDouble ? 800 : 450;

    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + 0.15);

    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.15);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(t);
    osc.stop(t + 0.15);
  }

  playDamage() {
    if (!this.ctx || !this.sfxGain) this.init();
    if (!this.ctx || !this.sfxGain) return;

    const t = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    if (this.noiseBuffer) {
      noise.buffer = this.noiseBuffer;
    }

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(100, t);
    osc.frequency.exponentialRampToValueAtTime(20, t + 0.3);

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.6, t);
    oscGain.gain.exponentialRampToValueAtTime(0.01, t + 0.3);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.48, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, t + 0.2);

    osc.connect(oscGain);
    oscGain.connect(this.sfxGain);

    noise.connect(noiseGain);
    noiseGain.connect(this.sfxGain);

    osc.start(t);
    osc.stop(t + 0.3);
    noise.start(t);
    noise.stop(t + 0.22);
  }

  playSpeedBoost() {
    if (!this.ctx || !this.sfxGain) this.init();
    if (!this.ctx || !this.sfxGain) return;

    const t = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const gain1 = this.ctx.createGain();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(220, t);
    osc1.frequency.exponentialRampToValueAtTime(1180, t + 0.32);

    gain1.gain.setValueAtTime(0.28, t);
    gain1.gain.exponentialRampToValueAtTime(0.01, t + 0.36);

    const osc2 = this.ctx.createOscillator();
    const gain2 = this.ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(330, t + 0.04);
    osc2.frequency.exponentialRampToValueAtTime(1760, t + 0.36);

    gain2.gain.setValueAtTime(0.24, t + 0.04);
    gain2.gain.exponentialRampToValueAtTime(0.01, t + 0.4);

    osc1.connect(gain1);
    gain1.connect(this.sfxGain);
    osc2.connect(gain2);
    gain2.connect(this.sfxGain);

    osc1.start(t);
    osc1.stop(t + 0.38);
    osc2.start(t + 0.04);
    osc2.stop(t + 0.42);
  }

  playInvincibility() {
    if (!this.ctx || !this.sfxGain) this.init();
    if (!this.ctx || !this.sfxGain) return;

    const t = this.ctx.currentTime;
    const notes = [587.33, 739.99, 880.0, 1174.66];

    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = 'sine';
      const start = t + i * 0.05;
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.04, start + 0.28);

      gain.gain.setValueAtTime(0.28, start);
      gain.gain.exponentialRampToValueAtTime(0.01, start + 0.32);

      osc.connect(gain);
      gain.connect(this.sfxGain!);

      osc.start(start);
      osc.stop(start + 0.34);
    });
  }

  playShieldDeflect() {
    if (!this.ctx || !this.sfxGain) this.init();
    if (!this.ctx || !this.sfxGain) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, t);
    osc.frequency.exponentialRampToValueAtTime(1480, t + 0.12);

    gain.gain.setValueAtTime(0.32, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.15);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(t);
    osc.stop(t + 0.16);
  }
}

export const audio = new AudioController();
