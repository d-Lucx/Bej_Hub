import { RoomId } from './scene-types.ts';

// Zero-404 procedural Web Audio API sound effects & room-aware ambient soundscape manager

export type AmbientProfileId =
  | 'overview'
  | 'hearth'
  | 'library'
  | 'headmaster'
  | 'dungeon'
  | 'ward';

export function getAmbientProfileForRoom(room: RoomId | 'overview'): AmbientProfileId {
  switch (room) {
    case 'great_hall':
    case 'gryffindor_tower':
    case 'hufflepuff_common':
    case 'charms':
      return 'hearth';
    case 'library':
    case 'restricted_section':
    case 'ravenclaw_tower':
    case 'transfiguration':
      return 'library';
    case 'headmaster_office':
    case 'room_of_requirement':
    case 'trophy_room':
      return 'headmaster';
    case 'potions_dungeon':
    case 'slytherin_dungeon':
    case 'chamber_of_secrets':
      return 'dungeon';
    case 'dada':
    case 'hospital_wing':
      return 'ward';
    default:
      return 'overview';
  }
}

interface ActiveAmbientRig {
  profile: AmbientProfileId;
  masterGain: GainNode;
  stopNodes: Array<{ stop: () => void }>;
  allNodes: AudioNode[];
  schedulerTimer: number | null;
}

class OfficeAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private _enabled = false;
  private currentRoom: RoomId | 'overview' = 'great_hall';
  private activeAmbient: ActiveAmbientRig | null = null;

  public get enabled(): boolean {
    return this._enabled;
  }

  public set enabled(val: boolean) {
    if (this._enabled === val) return;
    this._enabled = val;
    if (val) {
      this.startOrUpdateAmbient(this.currentRoom);
    } else {
      this.stopAmbient(0.22);
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this._enabled) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const durationSec = 3;
    const length = ctx.sampleRate * durationSec;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Pink-ish smoothed noise for warm natural wind/fire/parchment textures
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  public setRoomAmbient(room: RoomId | 'overview') {
    this.currentRoom = room;
    if (!this._enabled) return;
    this.startOrUpdateAmbient(room);
  }

  private startOrUpdateAmbient(room: RoomId | 'overview') {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const targetProfile = getAmbientProfileForRoom(room);
    if (this.activeAmbient && this.activeAmbient.profile === targetProfile) {
      return;
    }

    this.stopAmbient(0.35);

    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(0.24, now + 0.55);
    masterGain.connect(ctx.destination);

    const stopNodes: Array<{ stop: () => void }> = [];
    const allNodes: AudioNode[] = [masterGain];
    const noiseBuf = this.getNoiseBuffer(ctx);

    const createLoopingNoise = (
      filterType: BiquadFilterType,
      freq: number,
      q: number,
      gainVal: number,
    ) => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      src.loopStart = Math.random() * 1.2;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freq, now);
      filter.Q.setValueAtTime(q, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainVal, now);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);
      src.start(now);

      stopNodes.push(src);
      allNodes.push(src, filter, gain);
      return { src, filter, gain };
    };

    let schedulerTimer: number | null = null;
    const scheduleRecurring = (minMs: number, maxMs: number, fn: () => void) => {
      const loop = () => {
        if (!this._enabled || this.activeAmbient?.masterGain !== masterGain) return;
        fn();
        const delay = minMs + Math.random() * (maxMs - minMs);
        schedulerTimer = window.setTimeout(loop, delay);
        if (this.activeAmbient) {
          this.activeAmbient.schedulerTimer = schedulerTimer;
        }
      };
      schedulerTimer = window.setTimeout(loop, 350 + Math.random() * 600);
    };

    if (targetProfile === 'hearth') {
      // Warm fireplace rumble + subtle wood crackle sparks
      createLoopingNoise('lowpass', 240, 0.7, 0.12);
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(0.32, now);
      lfoGain.gain.setValueAtTime(0.025, now);
      const emberLayer = createLoopingNoise('bandpass', 580, 1.4, 0.038);
      lfo.connect(lfoGain);
      lfoGain.connect(emberLayer.gain.gain);
      lfo.start(now);
      stopNodes.push(lfo);
      allNodes.push(lfo, lfoGain);

      scheduleRecurring(260, 1150, () => {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const crackle = this.ctx.createBufferSource();
        crackle.buffer = noiseBuf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.setValueAtTime(1900 + Math.random() * 2400, t);
        hp.Q.setValueAtTime(3.2, t);
        const cg = this.ctx.createGain();
        cg.gain.setValueAtTime(0.0001, t);
        cg.gain.linearRampToValueAtTime(0.055 + Math.random() * 0.04, t + 0.008);
        cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.055 + Math.random() * 0.04);
        crackle.connect(hp);
        hp.connect(cg);
        cg.connect(masterGain);
        crackle.start(t, Math.random() * 1.8, 0.11);
      });
    } else if (targetProfile === 'library') {
      // Quiet stone chamber air + crisp rustling parchment & turning pages
      createLoopingNoise('bandpass', 420, 0.8, 0.032);
      scheduleRecurring(1200, 3200, () => {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const page = this.ctx.createBufferSource();
        page.buffer = noiseBuf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1550 + Math.random() * 950, t);
        bp.frequency.exponentialRampToValueAtTime(2700, t + 0.14);
        bp.Q.setValueAtTime(1.6, t);
        const pg = this.ctx.createGain();
        pg.gain.setValueAtTime(0.0001, t);
        pg.gain.linearRampToValueAtTime(0.042, t + 0.04);
        pg.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
        page.connect(bp);
        bp.connect(pg);
        pg.connect(masterGain);
        page.start(t, Math.random() * 1.5, 0.26);
      });
    } else if (targetProfile === 'headmaster') {
      // Soft arcane harmonic pad + delicate brass orrery ticks
      const freqs = [196, 293.66];
      freqs.forEach((f) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        const og = ctx.createGain();
        og.gain.setValueAtTime(0.018, now);
        osc.connect(og);
        og.connect(masterGain);
        osc.start(now);
        stopNodes.push(osc);
        allNodes.push(osc, og);
      });
      createLoopingNoise('lowpass', 320, 0.9, 0.025);
      scheduleRecurring(1400, 2600, () => {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const tick = this.ctx.createOscillator();
        tick.type = 'triangle';
        tick.frequency.setValueAtTime(1180 + Math.random() * 340, t);
        const tg = this.ctx.createGain();
        tg.gain.setValueAtTime(0.0001, t);
        tg.gain.linearRampToValueAtTime(0.022, t + 0.01);
        tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        tick.connect(tg);
        tg.connect(masterGain);
        tick.start(t);
        tick.stop(t + 0.16);
      });
    } else if (targetProfile === 'dungeon') {
      // Deep Black Lake cavern undertone + slow bubbling cauldron pops
      createLoopingNoise('lowpass', 190, 1.3, 0.095);
      scheduleRecurring(750, 2100, () => {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const bub = this.ctx.createOscillator();
        bub.type = 'sine';
        const startF = 180 + Math.random() * 90;
        bub.frequency.setValueAtTime(startF, t);
        bub.frequency.exponentialRampToValueAtTime(startF * 2.1, t + 0.12);
        const bg = this.ctx.createGain();
        bg.gain.setValueAtTime(0.0001, t);
        bg.gain.linearRampToValueAtTime(0.028, t + 0.02);
        bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        bub.connect(bg);
        bg.connect(masterGain);
        bub.start(t);
        bub.stop(t + 0.16);
      });
    } else if (targetProfile === 'ward') {
      // Calm protective hum & gentle nocturnal breeze
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(146.83, now);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.022, now);
      osc.connect(og);
      og.connect(masterGain);
      osc.start(now);
      stopNodes.push(osc);
      allNodes.push(osc, og);
      createLoopingNoise('bandpass', 520, 1.1, 0.028);
    } else {
      // Highland castle overview wind with gentle frequency modulation
      const wind = createLoopingNoise('bandpass', 360, 0.9, 0.055);
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(0.14, now);
      lfoGain.gain.setValueAtTime(140, now);
      lfo.connect(lfoGain);
      lfoGain.connect(wind.filter.frequency);
      lfo.start(now);
      stopNodes.push(lfo);
      allNodes.push(lfo, lfoGain);
    }

    this.activeAmbient = {
      profile: targetProfile,
      masterGain,
      stopNodes,
      allNodes,
      schedulerTimer,
    };
  }

  public stopAmbient(fadeSeconds = 0.25) {
    const rig = this.activeAmbient;
    if (!rig) return;
    this.activeAmbient = null;
    if (rig.schedulerTimer !== null) {
      window.clearTimeout(rig.schedulerTimer);
    }
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    try {
      rig.masterGain.gain.cancelScheduledValues(now);
      rig.masterGain.gain.setValueAtTime(Math.max(0.0001, rig.masterGain.gain.value), now);
      rig.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSeconds);
    } catch {
      // Ignore if AudioContext is already closing
    }

    window.setTimeout(() => {
      rig.stopNodes.forEach((n) => {
        try {
          n.stop();
        } catch {
          // Node already stopped
        }
      });
      rig.allNodes.forEach((n) => {
        try {
          n.disconnect();
        } catch {
          // Node already disconnected
        }
      });
    }, Math.ceil(fadeSeconds * 1000) + 60);
  }

  public playChime(pitchMultiplier = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [523.25 * pitchMultiplier, 659.25 * pitchMultiplier, 783.99 * pitchMultiplier];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.055);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.045, now + idx * 0.055 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.48);
    });
  }

  public playOwlHoot() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.16);
    osc.frequency.setValueAtTime(390, now + 0.22);
    osc.frequency.exponentialRampToValueAtTime(300, now + 0.45);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.24);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  public playBubble() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.14);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.04, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public dispose() {
    this.stopAmbient(0.05);
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.noiseBuffer = null;
  }
}

export const officeAudio = new OfficeAudioEngine();
