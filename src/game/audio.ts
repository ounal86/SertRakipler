import { WeaponId } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private distCurve: Float32Array<ArrayBuffer> | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.015);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.setupMasterBus();
      this.createNoiseBuffers();
      this.createDistortionCurve();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private setupMasterBus(): void {
    if (!this.ctx) return;
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
    this.compressor.knee.setValueAtTime(16, this.ctx.currentTime);
    this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
    this.compressor.attack.setValueAtTime(0.002, this.ctx.currentTime);
    this.compressor.release.setValueAtTime(0.14, this.ctx.currentTime);

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime);

    // Procedural outdoor arena slapback & tail reverb impulse
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 0.75);
    const impulse = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const earlyReflection = i === Math.floor(sr * 0.045) || i === Math.floor(sr * 0.095) ? 0.55 : 0;
        const decay = Math.pow(1 - t, 3.2);
        data[i] = ((Math.random() * 2 - 1) * decay * 0.42 + earlyReflection) * (ch === 0 ? 1 : 0.94);
      }
    }

    this.reverbNode = this.ctx.createConvolver();
    this.reverbNode.buffer = impulse;

    this.reverbSend = this.ctx.createGain();
    this.reverbSend.gain.setValueAtTime(0.28, this.ctx.currentTime);

    this.compressor.connect(this.masterGain);
    this.reverbSend.connect(this.reverbNode);
    this.reverbNode.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
  }

  private createNoiseBuffers(): void {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 1.4);

    // White noise for crisp supersonic muzzle crack
    const white = this.ctx.createBuffer(1, len, sr);
    const wData = white.getChannelData(0);
    for (let i = 0; i < len; i++) {
      wData[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuffer = white;

    // Pink-weighted noise for thick explosive body & low-mid punch
    const pink = this.ctx.createBuffer(1, len, sr);
    const pData = pink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const r = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + r * 0.0555179;
      b1 = 0.99332 * b1 + r * 0.0750759;
      b2 = 0.96900 * b2 + r * 0.1538520;
      b3 = 0.86650 * b3 + r * 0.3104856;
      b4 = 0.55000 * b4 + r * 0.5329522;
      b5 = -0.7616 * b5 - r * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + r * 0.5362) * 0.14;
      b6 = r * 0.115926;
    }
    this.pinkNoiseBuffer = pink;
  }

  private createDistortionCurve(): void {
    const samples = 512;
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    const drive = 18;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * drive);
    }
    this.distCurve = curve;
  }

  private ensureReady(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || !this.compressor || this.ctx.state === 'suspended') return null;
    return this.ctx;
  }

  private route(node: AudioNode, reverbAmt = 0): void {
    if (!this.compressor) return;
    node.connect(this.compressor);
    if (reverbAmt > 0 && this.reverbSend && this.ctx) {
      const send = this.ctx.createGain();
      send.gain.setValueAtTime(reverbAmt, this.ctx.currentTime);
      node.connect(send);
      send.connect(this.reverbSend);
    }
  }

  public playShoot(weaponId: WeaponId, volumeScale = 1): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.whiteNoiseBuffer || !this.pinkNoiseBuffer) return;
    const now = ctx.currentTime;
    const v = Math.max(0.15, Math.min(1.25, volumeScale));

    if (weaponId === 'ar') {
      // Tactical Assault Rifle: crisp supersonic crack + metallic bolt snap + tight low-end punch + brass shell clink
      this.layeredBlast(ctx, now, 0.032, 3400, 900, 0.42 * v, true, 0.25);
      this.layeredBlast(ctx, now, 0.115, 1150, 320, 0.36 * v, false, 0.45);
      this.subPunch(ctx, now, 185, 48, 0.085, 0.42 * v);
      this.mechanicalClick(ctx, now, 2800, 0.018, 0.16 * v);
      if (v > 0.7) this.shellCasingPing(ctx, now + 0.23 + Math.random() * 0.08, 0.055 * v);
    } else if (weaponId === 'burst') {
      // Tight crisp bullpup burst shot: snappy high-pressure crack + quick bolt zip
      this.layeredBlast(ctx, now, 0.026, 3900, 1150, 0.4 * v, true, 0.22);
      this.layeredBlast(ctx, now, 0.088, 1380, 380, 0.32 * v, false, 0.36);
      this.subPunch(ctx, now, 210, 56, 0.068, 0.36 * v);
      this.mechanicalClick(ctx, now, 3200, 0.015, 0.16 * v);
    } else if (weaponId === 'minigun') {
      // Heavy rotary Gatling cannon: fierce rapid mechanical thud + metallic whine
      this.layeredBlast(ctx, now, 0.025, 2900, 760, 0.36 * v, true, 0.2);
      this.layeredBlast(ctx, now, 0.072, 920, 260, 0.34 * v, false, 0.32);
      this.subPunch(ctx, now, 165, 48, 0.06, 0.38 * v);
      this.punchTone(ctx, now, 420, 340, 0.045, 'sawtooth', 0.08 * v, 0.1);
    } else if (weaponId === 'railgun') {
      // Electromagnetic Plasma Railgun: high-energy sci-fi laser zap + subsonic discharge crack
      this.punchTone(ctx, now, 2200, 190, 0.24, 'sawtooth', 0.32 * v, 0.55);
      this.punchTone(ctx, now, 3400, 620, 0.18, 'sine', 0.26 * v, 0.65);
      this.layeredBlast(ctx, now, 0.048, 4800, 1200, 0.48 * v, true, 0.45);
      this.subPunch(ctx, now, 180, 34, 0.22, 0.62 * v);
    } else if (weaponId === 'sniper') {
      // Heavy Anti-Materiel Sniper: massive thunderous boom + whip crack + long arena echo + bolt cycle
      this.layeredBlast(ctx, now, 0.055, 4200, 680, 0.65 * v, true, 0.4);
      this.layeredBlast(ctx, now, 0.36, 780, 140, 0.62 * v, false, 0.85);
      this.subPunch(ctx, now, 145, 28, 0.28, 0.72 * v);
      this.punchTone(ctx, now + 0.01, 680, 110, 0.18, 'sawtooth', 0.2 * v, 0.4);
      // Crisp bolt-action rack sound after shot
      if (v > 0.7) {
        this.mechanicalClick(ctx, now + 0.36, 1900, 0.03, 0.14 * v);
        this.mechanicalClick(ctx, now + 0.49, 1350, 0.04, 0.16 * v);
        this.mechanicalClick(ctx, now + 0.63, 2400, 0.03, 0.15 * v);
        this.shellCasingPing(ctx, now + 0.56, 0.09 * v, 2100);
      }
    } else if (weaponId === 'shotgun') {
      // Heavy 12-Gauge Pump Shotgun: wide chest-rattling boom + gritty blast + double pump rack
      this.layeredBlast(ctx, now, 0.07, 2400, 420, 0.62 * v, true, 0.35);
      this.layeredBlast(ctx, now, 0.26, 650, 140, 0.58 * v, false, 0.72);
      this.subPunch(ctx, now, 135, 32, 0.22, 0.68 * v);
      if (v > 0.7) {
        this.noiseSlide(ctx, now + 0.26, 0.06, 1200, 750, 0.14 * v);
        this.mechanicalClick(ctx, now + 0.28, 1650, 0.025, 0.14 * v);
        this.noiseSlide(ctx, now + 0.39, 0.06, 800, 1450, 0.16 * v);
        this.mechanicalClick(ctx, now + 0.41, 2250, 0.025, 0.15 * v);
      }
    } else if (weaponId === 'revolver') {
      // High-Caliber .44 Magnum Revolver: sharp metallic bark + resonant cylinder ring + punchy low crack
      this.layeredBlast(ctx, now, 0.042, 3900, 1050, 0.52 * v, true, 0.35);
      this.layeredBlast(ctx, now, 0.18, 1250, 290, 0.44 * v, false, 0.62);
      this.subPunch(ctx, now, 220, 52, 0.13, 0.52 * v);
      this.punchTone(ctx, now, 1180, 440, 0.09, 'triangle', 0.18 * v, 0.3);
      this.mechanicalClick(ctx, now, 3600, 0.015, 0.18 * v);
    } else if (weaponId === 'deagle') {
      // Heavy .50 AE Desert Eagle: booming cannon pistol crack + sharp metallic slide clack
      this.layeredBlast(ctx, now, 0.048, 3600, 780, 0.58 * v, true, 0.42);
      this.layeredBlast(ctx, now, 0.22, 1050, 220, 0.52 * v, false, 0.7);
      this.subPunch(ctx, now, 175, 42, 0.16, 0.6 * v);
      this.mechanicalClick(ctx, now + 0.045, 3100, 0.02, 0.2 * v);
      if (v > 0.7) this.shellCasingPing(ctx, now + 0.26, 0.07 * v, 2800);
    } else if (weaponId === 'uzi') {
      // Rapid-Fire SMG: tight snappy pop + fast bolt flutter
      this.layeredBlast(ctx, now, 0.024, 3800, 1400, 0.3 * v, true, 0.18);
      this.layeredBlast(ctx, now, 0.065, 1650, 620, 0.24 * v, false, 0.25);
      this.subPunch(ctx, now, 250, 78, 0.055, 0.28 * v);
      this.mechanicalClick(ctx, now, 3200, 0.012, 0.12 * v);
      if (v > 0.7 && Math.random() < 0.45) {
        this.shellCasingPing(ctx, now + 0.19, 0.04 * v, 4200);
      }
    } else if (weaponId === 'dual_pistols') {
      // Akimbo Dual Tactical Pistols: crisp snappy 9mm crack
      this.layeredBlast(ctx, now, 0.028, 3700, 1180, 0.36 * v, true, 0.22);
      this.layeredBlast(ctx, now, 0.09, 1450, 420, 0.28 * v, false, 0.35);
      this.subPunch(ctx, now, 235, 68, 0.07, 0.34 * v);
      this.mechanicalClick(ctx, now, 3400, 0.014, 0.15 * v);
    } else if (weaponId === 'katana' || weaponId === 'scythe' || weaponId === 'axe') {
      const isKatana = weaponId === 'katana';
      const isAxe = weaponId === 'axe';
      this.noiseSlide(ctx, now, isAxe ? 0.22 : 0.16, isKatana ? 3400 : isAxe ? 1300 : 1800, isKatana ? 720 : 260, (isAxe ? 0.36 : 0.28) * v);
      this.punchTone(
        ctx,
        now,
        isKatana ? 1280 : isAxe ? 420 : 620,
        isKatana ? 440 : isAxe ? 110 : 170,
        isAxe ? 0.18 : 0.14,
        isAxe ? 'triangle' : 'sine',
        (isAxe ? 0.24 : 0.16) * v,
        0.35,
      );
      if (isKatana) {
        this.punchTone(ctx, now + 0.02, 2640, 2400, 0.12, 'triangle', 0.08 * v, 0.4);
      }
    }
  }

  public playHitmarker(headshot: boolean, kill = false): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (headshot) {
      // Crisp high-impact helmet dink + bright harmonic chime
      this.punchTone(ctx, now, 1860, 1740, 0.13, 'sine', 0.3, 0.2);
      this.punchTone(ctx, now + 0.012, 2790, 2620, 0.16, 'triangle', 0.24, 0.25);
      this.mechanicalClick(ctx, now, 4200, 0.016, 0.18);
    } else {
      this.punchTone(ctx, now, 1280, 780, 0.048, 'triangle', 0.22);
      this.mechanicalClick(ctx, now, 2800, 0.01, 0.12);
    }

    if (kill) {
      this.punchTone(ctx, now + 0.04, 659.25, 987.77, 0.16, 'triangle', 0.26, 0.35);
      this.punchTone(ctx, now + 0.1, 987.77, 1318.5, 0.24, 'sine', 0.24, 0.4);
    }
  }

  public playCoinEarned(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.punchTone(ctx, now, 1046.5, 1046.5, 0.075, 'sine', 0.18, 0.2);
    this.punchTone(ctx, now + 0.065, 1567.98, 1567.98, 0.14, 'triangle', 0.2, 0.25);
  }

  public playPurchase(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.punchTone(ctx, now, 587.33, 587.33, 0.08, 'triangle', 0.2, 0.2);
    this.punchTone(ctx, now + 0.07, 880, 880, 0.1, 'triangle', 0.22, 0.25);
    this.punchTone(ctx, now + 0.14, 1174.66, 1396.91, 0.22, 'sine', 0.24, 0.3);
  }

  public playParry(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.punchTone(ctx, now, 1680, 940, 0.24, 'triangle', 0.32, 0.45);
    this.punchTone(ctx, now, 2520, 2320, 0.32, 'sine', 0.26, 0.55);
    this.mechanicalClick(ctx, now, 4400, 0.02, 0.24);
  }

  public playDash(): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    this.noiseSlide(ctx, now, 0.2, 1800, 520, 0.26);
    this.punchTone(ctx, now, 240, 680, 0.16, 'sine', 0.18, 0.2);
  }

  public playSlide(): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.pinkNoiseBuffer) return;
    const now = ctx.currentTime;
    this.noiseSlide(ctx, now, 0.28, 920, 380, 0.2);
  }

  public playJump(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.punchTone(ctx, now, 165, 360, 0.09, 'sine', 0.14);
  }

  public playJumpPad(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.punchTone(ctx, now, 240, 920, 0.24, 'triangle', 0.26, 0.35);
    this.punchTone(ctx, now + 0.06, 480, 1240, 0.2, 'sine', 0.18, 0.3);
  }

  public playFootstep(): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.pinkNoiseBuffer) return;
    const now = ctx.currentTime;
    this.noiseSlide(ctx, now, 0.04, 540 + Math.random() * 180, 260, 0.075);
  }

  public playReload(done: boolean): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (done) {
      this.mechanicalClick(ctx, now, 1850, 0.025, 0.18);
      this.punchTone(ctx, now + 0.055, 620, 960, 0.065, 'triangle', 0.18);
      this.mechanicalClick(ctx, now + 0.11, 2900, 0.02, 0.2);
    } else {
      this.mechanicalClick(ctx, now, 1450, 0.024, 0.16);
      this.punchTone(ctx, now + 0.04, 420, 240, 0.06, 'square', 0.12);
    }
  }

  public playGrenadeBounce(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.punchTone(ctx, now, 420, 220, 0.055, 'triangle', 0.15, 0.2);
  }

  public playGrenadeBeep(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.punchTone(ctx, now, 1420, 1420, 0.05, 'sine', 0.15);
  }

  public playExplosion(): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.pinkNoiseBuffer) return;
    const now = ctx.currentTime;
    this.layeredBlast(ctx, now, 0.72, 520, 75, 0.75, false, 0.9);
    this.layeredBlast(ctx, now, 0.18, 2200, 380, 0.55, true, 0.6);
    this.subPunch(ctx, now, 115, 22, 0.58, 0.8);
  }

  public playFlashbang(): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    this.layeredBlast(ctx, now, 0.14, 5200, 1400, 0.65, true, 0.7);
    this.punchTone(ctx, now, 2850, 2600, 0.85, 'sine', 0.16, 0.5);
    this.subPunch(ctx, now, 210, 65, 0.12, 0.35);
  }

  public playVoteClick(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.punchTone(ctx, now, 740, 980, 0.08, 'triangle', 0.18, 0.15);
  }

  public playVoteWin(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.punchTone(ctx, now, 587.33, 587.33, 0.11, 'triangle', 0.22, 0.25);
    this.punchTone(ctx, now + 0.09, 880, 1174.66, 0.26, 'sine', 0.24, 0.35);
  }

  public playHeal(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.punchTone(ctx, now, 440, 554.37, 0.14, 'sine', 0.2, 0.25);
    this.punchTone(ctx, now + 0.1, 554.37, 659.25, 0.16, 'sine', 0.2, 0.25);
    this.punchTone(ctx, now + 0.2, 659.25, 880, 0.24, 'triangle', 0.22, 0.35);
  }

  public playHurt(): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.pinkNoiseBuffer) return;
    const now = ctx.currentTime;
    this.noiseSlide(ctx, now, 0.11, 820, 240, 0.24);
    this.subPunch(ctx, now, 165, 62, 0.12, 0.3);
  }

  public playCountdownTick(go: boolean): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (go) {
      this.punchTone(ctx, now, 880, 1320, 0.22, 'triangle', 0.24, 0.3);
    } else {
      this.punchTone(ctx, now, 520, 520, 0.09, 'sine', 0.18, 0.15);
    }
  }

  public playRoundResult(won: boolean): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (won) {
      this.punchTone(ctx, now, 523.25, 523.25, 0.14, 'triangle', 0.22, 0.35);
      this.punchTone(ctx, now + 0.11, 659.25, 659.25, 0.16, 'triangle', 0.22, 0.35);
      this.punchTone(ctx, now + 0.22, 783.99, 1046.5, 0.36, 'triangle', 0.25, 0.45);
    } else {
      this.punchTone(ctx, now, 392, 349.23, 0.18, 'sawtooth', 0.16, 0.3);
      this.punchTone(ctx, now + 0.16, 311.13, 233.08, 0.34, 'sawtooth', 0.17, 0.35);
    }
  }

  public playWeaponSwitch(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.mechanicalClick(ctx, now, 2200, 0.018, 0.12);
    this.punchTone(ctx, now + 0.015, 520, 760, 0.045, 'sine', 0.1);
  }

  // --- LAYERED ACOUSTIC BUILDING BLOCKS ---

  private layeredBlast(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    freqStart: number,
    freqEnd: number,
    gainPeak: number,
    useWhite: boolean,
    reverbAmt: number,
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = useWhite ? this.whiteNoiseBuffer : this.pinkNoiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = useWhite ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(freqStart, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);
    filter.Q.setValueAtTime(useWhite ? 0.9 : 0.7, startTime);

    const shaper = ctx.createWaveShaper();
    if (this.distCurve) shaper.curve = this.distCurve;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.0025);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(shaper);
    shaper.connect(gain);
    this.route(gain, reverbAmt);

    src.start(startTime, Math.random() * 0.4, duration + 0.04);
  }

  private subPunch(
    ctx: AudioContext,
    startTime: number,
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainPeak: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    this.route(gain, 0.12);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private mechanicalClick(
    ctx: AudioContext,
    startTime: number,
    freq: number,
    duration: number,
    gainPeak: number,
  ): void {
    if (!this.whiteNoiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(freq, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    this.route(gain, 0.08);
    src.start(startTime, Math.random() * 0.5, duration + 0.01);
  }

  private shellCasingPing(
    ctx: AudioContext,
    startTime: number,
    gainPeak: number,
    baseFreq = 3400,
  ): void {
    const f = baseFreq + (Math.random() - 0.5) * 450;
    this.punchTone(ctx, startTime, f, f * 0.96, 0.045, 'sine', gainPeak, 0.15);
    this.punchTone(ctx, startTime + 0.075, f * 1.12, f * 1.08, 0.032, 'sine', gainPeak * 0.55, 0.1);
  }

  private noiseSlide(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    freqStart: number,
    freqEnd: number,
    gainPeak: number,
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freqStart, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), startTime + duration);
    filter.Q.setValueAtTime(1.1, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    this.route(gain, 0.2);
    src.start(startTime, Math.random() * 0.4, duration + 0.02);
  }

  private punchTone(
    ctx: AudioContext,
    startTime: number,
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    reverbAmt = 0,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    this.route(gain, reverbAmt);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}
