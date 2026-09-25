// Sound effects generator using Web Audio API
// Synthesizes an authentic, joyful double duck quack ("QUACK! ... quack!")
// using acoustic formant filtering, pitch gliding, and syrinx nasal vibration.

class SoundEffectManager {
  private audioCtx: AudioContext | null = null;
  private lastPlayedTime = 0;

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
   * Synthesizes a duck quack sound.
   * Debounced by 300ms to avoid overlapping duplicate calls.
   */
  public playDuckSound(): void {
    const now = Date.now();
    if (now - this.lastPlayedTime < 300) {
      return;
    }
    this.lastPlayedTime = now;

    try {
      this.synthesizeDuckQuack();
    } catch (err) {
      console.warn('Audio playback deferred/unavailable:', err);
    }
  }

  /**
   * Alias for backwards compatibility with previous callers
   */
  public playHurrahSound(): void {
    this.playDuckSound();
  }

  public playDuckQuack(): void {
    this.playDuckSound();
  }

  /**
   * Synthesizes an acoustic double duck quack:
   * First quack: Bold, nasal "QUAAK!"
   * Second quack: Softer, charming echo "quak!"
   */
  private synthesizeDuckQuack(): void {
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const startTime = ctx.currentTime + 0.01;

    // Master volume gain node
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.85, startTime);
    masterGain.connect(ctx.destination);

    // 1st Quack (Primary "QUAAK!")
    this.createSingleQuack(ctx, masterGain, {
      startTime,
      duration: 0.22,
      startPitch: 340,
      peakPitch: 430,
      endPitch: 240,
      volume: 0.45,
      raspFrequency: 38,
      raspDepth: 0.25,
    });

    // 2nd Quack (Charming shorter echo "quak!")
    this.createSingleQuack(ctx, masterGain, {
      startTime: startTime + 0.27,
      duration: 0.16,
      startPitch: 300,
      peakPitch: 375,
      endPitch: 215,
      volume: 0.32,
      raspFrequency: 35,
      raspDepth: 0.20,
    });
  }

  /**
   * Creates an individual duck quack using:
   * 1. Rich sawtooth wave (duck syrinx)
   * 2. Rapid LFO amplitude modulation (throaty duck rasp)
   * 3. 3-stage formant bandpass filters (duck beak & nasal resonant cavity)
   * 4. Pitch envelope (upward bill open flick -> downward glide as bill closes)
   */
  private createSingleQuack(
    ctx: AudioContext,
    destination: AudioNode,
    params: {
      startTime: number;
      duration: number;
      startPitch: number;
      peakPitch: number;
      endPitch: number;
      volume: number;
      raspFrequency: number;
      raspDepth: number;
    }
  ): void {
    const { startTime, duration, startPitch, peakPitch, endPitch, volume, raspFrequency, raspDepth } = params;

    // Primary syrinx oscillator (Sawtooth for rich nasal harmonics)
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';

    // Pitch envelope: quick upward attack flick (25ms), then nasal downward glide
    const attackTime = 0.025;
    osc.frequency.setValueAtTime(startPitch, startTime);
    osc.frequency.linearRampToValueAtTime(peakPitch, startTime + attackTime);
    osc.frequency.exponentialRampToValueAtTime(endPitch, startTime + duration);

    // Secondary slightly detuned oscillator for acoustic body fullness
    const subOsc = ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(startPitch * 0.99, startTime);
    subOsc.frequency.linearRampToValueAtTime(peakPitch * 0.99, startTime + attackTime);
    subOsc.frequency.exponentialRampToValueAtTime(endPitch * 0.99, startTime + duration);

    // LFO for reedy vocal throat rasp (35-40 Hz tremolo)
    const raspLfo = ctx.createOscillator();
    raspLfo.type = 'sawtooth';
    raspLfo.frequency.setValueAtTime(raspFrequency, startTime);

    const raspGain = ctx.createGain();
    raspGain.gain.setValueAtTime(raspDepth, startTime);

    // Formant filter 1: Nasal throat body (~720 Hz)
    const formant1 = ctx.createBiquadFilter();
    formant1.type = 'bandpass';
    formant1.frequency.setValueAtTime(720, startTime);
    formant1.Q.setValueAtTime(4.0, startTime);

    // Formant filter 2: Distinctive "WAAK" nasal cavity (~1550 Hz)
    const formant2 = ctx.createBiquadFilter();
    formant2.type = 'bandpass';
    formant2.frequency.setValueAtTime(1550, startTime);
    formant2.Q.setValueAtTime(4.5, startTime);

    // Formant filter 3: Beak snap / brightness (~2800 Hz)
    const formant3 = ctx.createBiquadFilter();
    formant3.type = 'bandpass';
    formant3.frequency.setValueAtTime(2800, startTime);
    formant3.Q.setValueAtTime(3.0, startTime);

    // Volume envelope gain
    const quackGain = ctx.createGain();
    quackGain.gain.setValueAtTime(0.001, startTime);
    quackGain.gain.linearRampToValueAtTime(volume, startTime + attackTime);
    quackGain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    // Tremolo modulation: LFO -> raspGain -> quackGain.gain
    raspLfo.connect(raspGain);
    raspGain.connect(quackGain.gain);

    // Beak click transient (tiny high-freq pop at onset)
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'sine';
    clickOsc.frequency.setValueAtTime(2200, startTime);
    clickGain.gain.setValueAtTime(volume * 0.4, startTime);
    clickGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.018);
    clickOsc.connect(clickGain);
    clickGain.connect(destination);

    // Wire up sound synthesis graph
    osc.connect(formant1);
    osc.connect(formant2);
    osc.connect(formant3);

    subOsc.connect(formant1);
    subOsc.connect(formant2);

    formant1.connect(quackGain);
    formant2.connect(quackGain);
    formant3.connect(quackGain);

    quackGain.connect(destination);

    // Start & stop nodes
    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);

    subOsc.start(startTime);
    subOsc.stop(startTime + duration + 0.05);

    raspLfo.start(startTime);
    raspLfo.stop(startTime + duration + 0.05);

    clickOsc.start(startTime);
    clickOsc.stop(startTime + 0.025);
  }
}

export const soundEffects = new SoundEffectManager();
