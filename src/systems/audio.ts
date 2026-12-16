/**
 * Stage 4 Sub-Phase B: Procedural Web Audio Engine.
 *
 * 100% synthesized via the Web Audio API (zero external audio files):
 * - Surface-aware footsteps (grass, stone, wood, mounted)
 * - "Press E" bubble blip, interaction chime, door/iris whoosh, panel open/close
 * - Creature SFX (chicken cluck, slime boing), coin pickup, shop purchase, mount toggle
 * - Distinct calm pentatonic ambient music loop per scene (`village`, `about`, `work`, `ai`)
 *   with smooth crossfades between scenes and gentle ducking while any panel is open
 * - MUTED by default, persisted in localStorage, with Master Volume control in the Help panel
 */

import { SceneId } from '../constants';

const MUTE_STORAGE_KEY = 'skandha_portfolio_muted';
const VOLUME_STORAGE_KEY = 'skandha_portfolio_volume';

export type FootstepSurface = 'grass' | 'stone' | 'wood' | 'mounted';

interface SceneTrack {
  readonly stepMs: number;
  readonly melodyWave: OscillatorType;
  readonly bassWave: OscillatorType;
  readonly melody: readonly number[];
  readonly bass: readonly number[];
}

const SCENE_TRACKS: Record<'village' | 'about' | 'work' | 'ai', SceneTrack> = {
  // Bright C-major pentatonic village stroll
  village: {
    stepMs: 310,
    melodyWave: 'sine',
    bassWave: 'triangle',
    melody: [
      523.25, 0, 659.25, 783.99, 659.25, 0, 587.33, 523.25,
      440.0, 0, 523.25, 659.25, 587.33, 0, 0, 0,
      523.25, 0, 659.25, 880.0, 783.99, 0, 659.25, 587.33,
      523.25, 440.0, 523.25, 0, 0, 0, 0, 0,
    ],
    bass: [
      130.81, 0, 0, 0, 196.0, 0, 0, 0,
      174.61, 0, 0, 0, 196.0, 0, 0, 0,
      130.81, 0, 0, 0, 164.81, 0, 0, 0,
      174.61, 0, 196.0, 0, 130.81, 0, 0, 0,
    ],
  },
  // Warm F-major pentatonic hearthside theme for About Me
  about: {
    stepMs: 360,
    melodyWave: 'triangle',
    bassWave: 'sine',
    melody: [
      349.23, 0, 440.0, 523.25, 0, 587.33, 523.25, 0,
      440.0, 392.0, 349.23, 0, 440.0, 0, 0, 0,
      523.25, 0, 587.33, 698.46, 0, 587.33, 523.25, 440.0,
      392.0, 0, 349.23, 0, 0, 0, 0, 0,
    ],
    bass: [
      174.61, 0, 0, 0, 130.81, 0, 0, 0,
      146.83, 0, 0, 0, 130.81, 0, 0, 0,
      174.61, 0, 0, 0, 146.83, 0, 0, 0,
      130.81, 0, 174.61, 0, 0, 0, 0, 0,
    ],
  },
  // Serene D-minor / A-pentatonic gallery chimes for My Work
  work: {
    stepMs: 410,
    melodyWave: 'sine',
    bassWave: 'sine',
    melody: [
      440.0, 0, 523.25, 0, 659.25, 0, 587.33, 0,
      523.25, 0, 440.0, 392.0, 440.0, 0, 0, 0,
      587.33, 0, 659.25, 0, 783.99, 0, 659.25, 523.25,
      440.0, 0, 392.0, 0, 440.0, 0, 0, 0,
    ],
    bass: [
      146.83, 0, 0, 0, 0, 0, 196.0, 0,
      174.61, 0, 0, 0, 146.83, 0, 0, 0,
      196.0, 0, 0, 0, 164.81, 0, 0, 0,
      146.83, 0, 0, 0, 0, 0, 0, 0,
    ],
  },
  // Crisp G-major pentatonic workshop pulse for How I Use AI
  ai: {
    stepMs: 280,
    melodyWave: 'triangle',
    bassWave: 'triangle',
    melody: [
      392.0, 493.88, 587.33, 0, 659.25, 587.33, 493.88, 0,
      440.0, 523.25, 587.33, 0, 493.88, 0, 0, 0,
      587.33, 659.25, 783.99, 0, 659.25, 587.33, 493.88, 440.0,
      392.0, 0, 493.88, 0, 392.0, 0, 0, 0,
    ],
    bass: [
      196.0, 0, 0, 0, 146.83, 0, 0, 0,
      164.81, 0, 0, 0, 196.0, 0, 0, 0,
      196.0, 0, 0, 0, 164.81, 0, 0, 0,
      146.83, 0, 196.0, 0, 0, 0, 0, 0,
    ],
  },
};

function trackForScene(sceneId: SceneId): 'village' | 'about' | 'work' | 'ai' {
  if (sceneId === 'about' || sceneId === 'petshop') return 'about';
  if (sceneId === 'work') return 'work';
  if (sceneId === 'ai') return 'ai';
  return 'village';
}

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;

  private muted: boolean;
  private volume: number;
  private panelDucked = false;
  private currentTrackKey: 'village' | 'about' | 'work' | 'ai' = 'village';
  private musicTimer: number | null = null;
  private crossfadeTimer: number | null = null;
  private musicStep = 0;
  private stepCooldown = 0;
  private creatureSfxCooldown = 0;
  private unlocked = false;
  private readonly listeners = new Set<() => void>();

  private readonly handleUnlock = (): void => {
    this.unlock();
  };

  private readonly handleVisibility = (): void => {
    this.applyMasterGain();
  };

  constructor() {
    // MUTED by default on first visit; remembers user choice in localStorage
    let savedMuted = true;
    let savedVolume = 0.7;
    try {
      const rawMute = window.localStorage.getItem(MUTE_STORAGE_KEY);
      if (rawMute === '0') savedMuted = false;
      else if (rawMute === '1') savedMuted = true;

      const rawVol = window.localStorage.getItem(VOLUME_STORAGE_KEY);
      if (rawVol !== null) {
        const parsed = Number(rawVol);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
          savedVolume = parsed;
        }
      }
    } catch {
      savedMuted = true;
    }
    this.muted = savedMuted;
    this.volume = savedVolume;
  }

  public attach(): void {
    window.addEventListener('pointerdown', this.handleUnlock, { passive: true });
    window.addEventListener('keydown', this.handleUnlock, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibility);
  }

  public detach(): void {
    window.removeEventListener('pointerdown', this.handleUnlock);
    window.removeEventListener('keydown', this.handleUnlock);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.stopMusic();
  }

  public onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, this.volume.toFixed(2));
    } catch {
      // Ignore storage errors
    }
    this.applyMasterGain();
    this.notify();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
    } catch {
      // Ignore storage errors
    }

    if (!muted && this.unlocked) {
      this.ensureContext();
      this.startMusicLoop();
    }
    this.applyMasterGain();
    this.notify();
  }

  /** Smoothly duck ambient music slightly while an HTML panel is open. */
  public setPanelDuck(ducked: boolean): void {
    this.panelDucked = ducked;
    if (!this.musicBus || !this.ctx) return;
    const target = ducked ? 0.32 : 1.0;
    this.musicBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  /** Crossfade smoothly to the ambient pentatonic track for `sceneId`. */
  public setScene(sceneId: SceneId): void {
    const nextKey = trackForScene(sceneId);
    if (nextKey === this.currentTrackKey) return;

    if (this.crossfadeTimer !== null) {
      window.clearTimeout(this.crossfadeTimer);
      this.crossfadeTimer = null;
    }

    if (!this.ctx || !this.musicBus || this.muted) {
      this.currentTrackKey = nextKey;
      this.musicStep = 0;
      if (this.musicTimer !== null) {
        this.restartMusicLoop();
      }
      return;
    }

    const now = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(0.001, now, 0.08);
    this.crossfadeTimer = window.setTimeout(() => {
      this.currentTrackKey = nextKey;
      this.musicStep = 0;
      this.restartMusicLoop();
      if (this.ctx && this.musicBus) {
        const target = this.panelDucked ? 0.32 : 1.0;
        this.musicBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.14);
      }
      this.crossfadeTimer = null;
    }, 220);
  }

  public unlock(): void {
    this.unlocked = true;
    if (this.muted) return;
    this.ensureContext();
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.musicTimer === null) {
      this.startMusicLoop();
    }
  }

  /** Surface-aware soft footsteps with built-in rhythmic cooldown. */
  public tickFootstep(
    dt: number,
    isMoving: boolean,
    surface: FootstepSurface,
  ): void {
    this.stepCooldown = Math.max(0, this.stepCooldown - dt);
    this.creatureSfxCooldown = Math.max(0, this.creatureSfxCooldown - dt);
    if (!isMoving || this.stepCooldown > 0) return;

    if (surface === 'mounted') {
      this.stepCooldown = 0.22;
      this.playTone(124, 82, 0.045, 'triangle', 0.075, 0, 'sfx');
    } else if (surface === 'stone') {
      this.stepCooldown = 0.28;
      this.playTone(300, 210, 0.032, 'triangle', 0.055, 0, 'sfx');
    } else if (surface === 'wood') {
      this.stepCooldown = 0.28;
      this.playTone(195, 128, 0.045, 'triangle', 0.065, 0, 'sfx');
    } else {
      // Grass / sand soft brush
      this.stepCooldown = 0.29;
      this.playTone(150, 112, 0.04, 'sine', 0.055, 0, 'sfx');
    }
  }

  public playPromptBlip(): void {
    this.playTone(660, 880, 0.04, 'sine', 0.06, 0, 'sfx');
  }

  public playSelect(): void {
    this.playTone(440, 520, 0.045, 'triangle', 0.08, 0, 'sfx');
  }

  public playInteract(): void {
    this.playTone(523.25, 523.25, 0.055, 'triangle', 0.1, 0, 'sfx');
    this.playTone(659.25, 783.99, 0.09, 'triangle', 0.1, 0.045, 'sfx');
  }

  public playCoin(): void {
    this.playTone(987.77, 987.77, 0.06, 'square', 0.065, 0, 'sfx');
    this.playTone(1318.51, 1318.51, 0.14, 'square', 0.065, 0.055, 'sfx');
  }

  public playDoor(): void {
    this.playTone(300, 175, 0.1, 'triangle', 0.09, 0, 'sfx');
    this.playTone(215, 370, 0.12, 'triangle', 0.08, 0.085, 'sfx');
  }

  public playPanelOpen(): void {
    this.playTone(392, 523.25, 0.07, 'triangle', 0.08, 0, 'sfx');
  }

  public playPanelClose(): void {
    this.playTone(440, 311.13, 0.07, 'triangle', 0.07, 0, 'sfx');
  }

  public playPurchase(): void {
    this.playTone(523.25, 523.25, 0.07, 'triangle', 0.11, 0, 'sfx');
    this.playTone(659.25, 659.25, 0.07, 'triangle', 0.11, 0.07, 'sfx');
    this.playTone(783.99, 1046.5, 0.16, 'triangle', 0.12, 0.14, 'sfx');
  }

  public playMount(): void {
    this.playTone(261.63, 392.0, 0.1, 'triangle', 0.1, 0, 'sfx');
  }

  public playChickenCluck(): void {
    if (this.creatureSfxCooldown > 0) return;
    this.creatureSfxCooldown = 0.65;
    this.playTone(540, 760, 0.045, 'triangle', 0.07, 0, 'sfx');
    this.playTone(620, 440, 0.055, 'triangle', 0.065, 0.055, 'sfx');
  }

  public playSlimeBoing(): void {
    if (this.creatureSfxCooldown > 0) return;
    this.creatureSfxCooldown = 0.7;
    this.playTone(190, 420, 0.11, 'sine', 0.085, 0, 'sfx');
  }

  public playPetHappy(): void {
    this.playTone(523.25, 523.25, 0.06, 'sine', 0.1, 0, 'sfx');
    this.playTone(659.25, 659.25, 0.06, 'sine', 0.1, 0.055, 'sfx');
    this.playTone(783.99, 1046.5, 0.14, 'sine', 0.11, 0.11, 'sfx');
  }

  private ensureContext(): void {
    if (this.ctx) return;
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return;

    this.ctx = new AudioCtor();
    this.masterGain = this.ctx.createGain();
    this.musicBus = this.ctx.createGain();
    this.sfxBus = this.ctx.createGain();

    this.musicBus.gain.value = this.panelDucked ? 0.32 : 1.0;
    this.sfxBus.gain.value = 1.0;
    this.masterGain.gain.value = this.computeMasterGain();

    this.musicBus.connect(this.masterGain);
    this.sfxBus.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
  }

  private computeMasterGain(): number {
    if (this.muted || document.visibilityState !== 'visible') return 0;
    return this.volume * 0.65;
  }

  private applyMasterGain(): void {
    if (!this.masterGain || !this.ctx) return;
    this.masterGain.gain.setTargetAtTime(
      this.computeMasterGain(),
      this.ctx.currentTime,
      0.03,
    );
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    const track = SCENE_TRACKS[this.currentTrackKey];
    this.musicTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || document.visibilityState !== 'visible') {
        return;
      }
      const activeTrack = SCENE_TRACKS[this.currentTrackKey];
      const idx = this.musicStep % activeTrack.melody.length;
      const mel = activeTrack.melody[idx];
      const bass = activeTrack.bass[idx];
      if (mel > 0) {
        this.playTone(mel, mel, 0.25, activeTrack.melodyWave, 0.045, 0, 'music');
      }
      if (bass > 0) {
        this.playTone(bass, bass, 0.36, activeTrack.bassWave, 0.034, 0, 'music');
      }
      this.musicStep = (this.musicStep + 1) % activeTrack.melody.length;
    }, track.stepMs);
  }

  /** Soft JRPG typewriter voice blip (only fires when audio is unmuted). */
  public playDialogueBlip(): void {
    if (this.muted || !this.unlocked) return;
    const pitch = 560 + Math.random() * 90;
    this.playTone(pitch, pitch + 25, 0.032, 'sine', 0.045, 0, 'sfx');
  }

  private restartMusicLoop(): void {
    this.stopMusic();
    if (!this.muted && this.unlocked) {
      this.startMusicLoop();
    }
  }

  private stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private playTone(
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay: number,
    bus: 'music' | 'sfx',
  ): void {
    if (this.muted || !this.ctx || !this.musicBus || !this.sfxBus) return;
    if (this.ctx.state === 'suspended') return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq),
        now + duration,
      );
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(bus === 'music' ? this.musicBus : this.sfxBus);

    osc.start(now);
    osc.stop(now + duration + 0.015);
  }
}
