// Sound effects generator using Web Audio API & Audio Sample
// Synthesizes an authentic, realistic Mallard duck quack ("QUACK! ... quak!")
// using real acoustic formants, bill air resonance, and guttural syrinx flutter.

class SoundEffectManager {
  private audioCtx: AudioContext | null = null;
  private lastPlayedTime = 0;
  private sampleAudio: HTMLAudioElement | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        // High quality authentic duck quack audio sample
        this.sampleAudio = new Audio('https://actions.google.com/sounds/v1/animals/duck_quack.ogg');
        this.sampleAudio.volume = 0.85;
      } catch {
        // fallback to synthesized Web Audio
      }
    }
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;

    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      this.audioCtx = new AudioContextClass();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  /**
   * Plays an authentic duck quack sound.
   * Debounced by 200ms to avoid overlapping duplicate calls.
   */
  public playDuckSound(): void {
    const now = Date.now();
    if (now - this.lastPlayedTime < 200) {
      return;
    }
    this.lastPlayedTime = now;

    // First attempt: Play high fidelity authentic duck audio sample
    if (this.sampleAudio) {
      this.sampleAudio.currentTime = 0;
      const playPromise = this.sampleAudio.play();
      if (playPromise !== undefined) {
        playPromise
          .catch(() => {
            // If sample is blocked or network restricted, seamlessly synthesize via Web Audio
            this.synthesizeAuthenticQuack();
          });
        return;
      }
    }

    // Direct synthesis fallback
    this.synthesizeAuthenticQuack();
  }

  public playHurrahSound(): void {
    this.playDuckSound();
  }

  public playDuckQuack(): void {
    this.playDuckSound();
  }

  /**
   * Synthesizes an unmistakably realistic acoustic double duck quack:
   * 1. Bold Mallard "QUAAAK!"
   * 2. Gentle echo "quak!"
   */
  private synthesizeAuthenticQuack(): void {
    const ctx = this.getAudioContext();
    if (!ctx) return;

    try {
      const startTime = ctx.currentTime + 0.01;

      // Master gain
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.9, startTime);
      masterGain.connect(ctx.destination);

      // Primary loud "QUAAK!"
      this.renderQuackBurst(ctx, masterGain, {
        startTime,
        duration: 0.28,
        attackTime: 0.022,
        startPitch: 360,
        peakPitch: 460,
        endPitch: 210,
        volume: 0.65,
        raspFreq: 34,
        f1: 740,
        f2: 1580,
        f3: 2600,
        noiseMix: 0.22,
      });

      // Secondary echo "quak!" ~220ms after first
      this.renderQuackBurst(ctx, masterGain, {
        startTime: startTime + 0.25,
        duration: 0.18,
        attackTime: 0.018,
        startPitch: 310,
        peakPitch: 390,
        endPitch: 195,
        volume: 0.45,
        raspFreq: 32,
        f1: 680,
        f2: 1480,
        f3: 2450,
        noiseMix: 0.18,
      });
    } catch (e) {
      console.warn('Duck quack synthesis error:', e);
    }
  }

  /**
   * Renders an individual duck quack burst with:
   * - Dual detuned sawtooth syrinx generators
   * - 34 Hz guttural throat flutter modulation
   * - 3-stage Mallard vocal tract formant filter bank
   * - Bill air hiss turbulence (bandpassed pink/white noise)
   */
  private renderQuackBurst(
    ctx: AudioContext,
    destination: AudioNode,
    params: {
      startTime: number;
      duration: number;
      attackTime: number;
      startPitch: number;
      peakPitch: number;
      endPitch: number;
      volume: number;
      raspFreq: number;
      f1: number;
      f2: number;
      f3: number;
      noiseMix: number;
    }
  ): void {
    const {
      startTime,
      duration,
      attackTime,
      startPitch,
      peakPitch,
      endPitch,
      volume,
      raspFreq,
      f1,
      f2,
      f3,
      noiseMix,
    } = params;

    // 1. Syrinx vocal cords (Dual detuned sawtooths for rich nasal harmonics)
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(startPitch, startTime);
    osc1.frequency.linearRampToValueAtTime(peakPitch, startTime + attackTime);
    osc1.frequency.exponentialRampToValueAtTime(endPitch, startTime + duration);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(startPitch * 1.02, startTime);
    osc2.frequency.linearRampToValueAtTime(peakPitch * 1.02, startTime + attackTime);
    osc2.frequency.exponentialRampToValueAtTime(endPitch * 0.98, startTime + duration);

    // 2. Guttural Syrinx Flutter (Tremolo LFO at 30-36 Hz)
    const raspLfo = ctx.createOscillator();
    raspLfo.type = 'sawtooth';
    raspLfo.frequency.setValueAtTime(raspFreq, startTime);

    const raspGain = ctx.createGain();
    raspGain.gain.setValueAtTime(0.38, startTime);

    // 3. Bill Air Turbulence (Noise generator)
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.5));
    }
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(1200, startTime);
    noiseFilter.Q.setValueAtTime(2.5, startTime);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, startTime);
    noiseGain.gain.linearRampToValueAtTime(volume * noiseMix, startTime + attackTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(destination);

    // 4. Formant Filter Bank (Simulates duck throat, nasal cavity, and beak aperture)
    const formantFilter1 = ctx.createBiquadFilter();
    formantFilter1.type = 'bandpass';
    formantFilter1.frequency.setValueAtTime(f1, startTime);
    formantFilter1.Q.setValueAtTime(5.5, startTime);

    const formantFilter2 = ctx.createBiquadFilter();
    formantFilter2.type = 'bandpass';
    formantFilter2.frequency.setValueAtTime(f2, startTime);
    formantFilter2.Q.setValueAtTime(6.0, startTime);

    const formantFilter3 = ctx.createBiquadFilter();
    formantFilter3.type = 'bandpass';
    formantFilter3.frequency.setValueAtTime(f3, startTime);
    formantFilter3.Q.setValueAtTime(4.0, startTime);

    // 5. Volume envelope with natural acoustic decay
    const burstGain = ctx.createGain();
    burstGain.gain.setValueAtTime(0.001, startTime);
    burstGain.gain.linearRampToValueAtTime(volume, startTime + attackTime);
    burstGain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    raspLfo.connect(raspGain);
    raspGain.connect(burstGain.gain);

    // Wire up oscillators to formants
    osc1.connect(formantFilter1);
    osc1.connect(formantFilter2);
    osc1.connect(formantFilter3);

    osc2.connect(formantFilter1);
    osc2.connect(formantFilter2);

    formantFilter1.connect(burstGain);
    formantFilter2.connect(burstGain);
    formantFilter3.connect(burstGain);

    burstGain.connect(destination);

    // Playback scheduling
    osc1.start(startTime);
    osc1.stop(startTime + duration + 0.05);

    osc2.start(startTime);
    osc2.stop(startTime + duration + 0.05);

    raspLfo.start(startTime);
    raspLfo.stop(startTime + duration + 0.05);

    noiseSource.start(startTime);
    noiseSource.stop(startTime + duration);
  }
}

export const soundEffects = new SoundEffectManager();
