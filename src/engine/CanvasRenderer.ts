import { formatCompactNumber } from './formatters';
import type { EngineVisualEvent, GameSnapshot, PassiveId } from './types';
import { getWeaponById } from './weapons';

interface FloatingText {
  x: number;
  y: number;
  vx: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  radius: number;
  life: number;
  maxLife: number;
  shape?: 'circle' | 'shard' | 'spark';
  rotation?: number;
}

export type FxFlashType =
  | 'meteor'
  | 'lightning'
  | 'seismic'
  | 'singularity'
  | 'laser'
  | 'geode_shatter'
  | 'nanobots'
  | 'echo'
  | 'prestige';

interface FxFlash {
  type: FxFlashType;
  life: number;
  maxLife: number;
  seed: number;
}

export interface VisualDebugState {
  activeFlashTypes: FxFlashType[];
  particleCount: number;
  floatingTextCount: number;
  cubeShake: number;
  cubePulse: number;
}

export class CanvasRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly resizeObserver: ResizeObserver;
  private width = 320;
  private height = 240;

  private floatingTexts: FloatingText[] = [];
  private particles: Particle[] = [];
  private flashes: FxFlash[] = [];
  private cubeShake = 0;
  private cubePulse = 0;
  private angle = 0;
  private flashCounter = 0;
  private reducedMotion = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas 2D context unavailable');
    }
    this.ctx = context;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotion = mql.matches;
      mql.addEventListener?.('change', (ev) => {
        this.setReducedMotion(ev.matches);
      });
    }
    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    if (canvas.parentElement) {
      this.resizeObserver.observe(canvas.parentElement);
    }
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced) {
      this.cubeShake = 0;
      this.cubePulse = 0;
      this.flashes = [];
      this.particles = [];
    }
  }

  public getVisualDebugState(): VisualDebugState {
    return {
      activeFlashTypes: this.flashes.map((f) => f.type),
      particleCount: this.particles.length,
      floatingTextCount: this.floatingTexts.length,
      cubeShake: this.cubeShake,
      cubePulse: this.cubePulse,
    };
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : this.canvas.getBoundingClientRect();
    const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const dpr = Math.min(rawDpr, 2);
    this.width = Math.max(200, Math.floor(rect.width));
    this.height = Math.max(140, Math.floor(rect.height));
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public destroy(): void {
    this.resizeObserver.disconnect();
  }

  private pushFlash(type: FxFlashType, duration: number): void {
    if (this.reducedMotion) return;
    this.flashCounter = (this.flashCounter + 1) % 10000;
    this.flashes.push({
      type,
      life: duration,
      maxLife: duration,
      seed: this.flashCounter,
    });
  }

  private spawnBurstParticles(
    cx: number,
    cy: number,
    count: number,
    color: string,
    speedMin: number,
    speedMax: number,
    radius: number,
    life: number,
    shape: 'circle' | 'shard' | 'spark' = 'circle'
  ): void {
    if (this.reducedMotion) return;
    for (let i = 0; i < count && this.particles.length < 130; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 18,
        y: cy + (Math.random() - 0.5) * 18,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color,
        radius,
        life,
        maxLife: life,
        shape,
        rotation: Math.random() * Math.PI * 2,
      });
    }
  }

  public ingestEvents(events: EngineVisualEvent[]): void {
    const cx = this.width / 2;
    const cy = this.height / 2;

    for (const ev of events) {
      if (ev.type === 'hit') {
        if (!this.reducedMotion) {
          this.cubeShake = Math.min(11, this.cubeShake + (ev.critTier >= 2 ? 4.5 : 1.8));
          this.cubePulse = Math.min(1.3, Math.max(this.cubePulse, ev.critTier >= 2 ? 1.25 : 0.9));

          if (ev.passiveId === 'nanobots') {
            this.pushFlash('nanobots', 0.28);
            this.spawnBurstParticles(cx, cy, 4, '#34d399', 45, 95, 2.4, 0.38, 'spark');
          }
          if (ev.source === 'echo') {
            this.pushFlash('echo', 0.32);
            this.spawnBurstParticles(cx, cy, 5, '#22d3ee', 60, 115, 2.5, 0.35, 'spark');
          }
        }

        if (this.floatingTexts.length < (this.reducedMotion ? 16 : 45)) {
          const prefix = ev.critTier >= 2 ? '!' : ev.source === 'echo' ? '≈' : '';
          const textColor =
            ev.source === 'echo' && ev.critTier === 0
              ? '#22d3ee'
              : ev.passiveId === 'nanobots' && ev.critTier === 0
                ? '#34d399'
                : ev.color;
          this.floatingTexts.push({
            x: cx + (this.reducedMotion ? 0 : ev.xOffset),
            y: cy - 20 + (this.reducedMotion ? 0 : ev.yOffset),
            vx: this.reducedMotion ? 0 : (Math.random() - 0.5) * 32,
            vy: this.reducedMotion ? -24 : -52 - ev.critTier * 14,
            text: `${prefix}${formatCompactNumber(ev.damage)}`,
            color: textColor,
            size: Math.min(22, 12 + ev.critTier * 2.5),
            life: 0.65,
            maxLife: 0.65,
          });
        }

        if (!this.reducedMotion) {
          const particleCount = ev.coinsDropped > 0 ? 3 : 1;
          for (let i = 0; i < particleCount && this.particles.length < 120; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 55 + Math.random() * 110;
            this.particles.push({
              x: cx + (Math.random() - 0.5) * 28,
              y: cy + (Math.random() - 0.5) * 28,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              color: i === 0 && ev.coinsDropped > 0 ? '#ffd700' : ev.color,
              radius: i === 0 && ev.coinsDropped > 0 ? 3.2 : 2,
              life: 0.45,
              maxLife: 0.45,
              shape: i === 0 && ev.coinsDropped > 0 ? 'shard' : 'circle',
              rotation: angle,
            });
          }
        }
      } else if (ev.type === 'level_up') {
        this.spawnBurstParticles(cx, cy, 14, '#00f0ff', 95, 165, 3.4, 0.55, 'shard');
      } else if (ev.type === 'geode_shatter') {
        this.pushFlash('geode_shatter', 0.48);
        this.spawnBurstParticles(cx + 26, cy - 26, 12, '#a3e635', 75, 160, 3.8, 0.58, 'shard');
        this.spawnBurstParticles(cx + 26, cy - 26, 6, '#facc15', 60, 130, 3.0, 0.52, 'spark');
      } else if (ev.type === 'meteor') {
        this.pushFlash('meteor', 0.52);
        this.spawnBurstParticles(cx, cy, 12, '#f97316', 80, 175, 3.6, 0.55, 'shard');
      } else if (ev.type === 'lightning') {
        this.pushFlash('lightning', 0.36);
        this.spawnBurstParticles(cx, cy, 8, '#38bdf8', 90, 170, 2.6, 0.38, 'spark');
      } else if (ev.type === 'seismic') {
        this.pushFlash('seismic', 0.42);
        this.spawnBurstParticles(cx, cy, 8, '#eab308', 65, 125, 2.8, 0.42, 'shard');
      } else if (ev.type === 'singularity') {
        this.pushFlash('singularity', 0.58);
        this.spawnBurstParticles(cx, cy, 16, '#c084fc', 85, 190, 3.4, 0.6, 'spark');
      } else if (ev.type === 'laser') {
        this.pushFlash('laser', 0.22);
      } else if (ev.type === 'prestige') {
        this.pushFlash('prestige', 0.5);
        this.spawnBurstParticles(cx, cy, 18, '#e879f9', 100, 200, 3.6, 0.65, 'shard');
      }
    }
  }

  public render(snapshot: GameSnapshot, dtSeconds: number): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const cx = w / 2;
    const cy = h / 2;

    if (!this.reducedMotion) {
      this.angle += dtSeconds * (snapshot.isFinalBoss ? 1.35 : 0.65);
      this.cubeShake = Math.max(0, this.cubeShake - dtSeconds * 28);
      this.cubePulse = Math.max(0, this.cubePulse - dtSeconds * 4.5);
    } else {
      this.angle = 0;
      this.cubeShake = 0;
      this.cubePulse = 0;
    }

    ctx.clearRect(0, 0, w, h);

    // 1. Cybernetic Arena Background & Perspective Grid
    const bgGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, Math.max(w, h) * 0.68);
    bgGrad.addColorStop(
      0,
      snapshot.isFinalBoss ? 'rgba(225, 29, 72, 0.26)' : 'rgba(6, 182, 212, 0.16)'
    );
    bgGrad.addColorStop(0.55, 'rgba(15, 23, 42, 0.45)');
    bgGrad.addColorStop(1, '#07090e');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
    ctx.lineWidth = 1;
    const grid = 32;
    for (let x = cx % grid; x < w; x += grid) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = cy % grid; y < h; y += grid) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Subtle target reticle around arena center
    const baseSize = Math.min(w, h) * (snapshot.isFinalBoss ? 0.36 : 0.3);
    ctx.save();
    ctx.strokeStyle = snapshot.isFinalBoss ? 'rgba(244, 63, 94, 0.16)' : 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, baseSize * 1.12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 2. Active FX flashes behind / around the cube
    this.renderFlashes(dtSeconds, cx, cy, baseSize, snapshot.laserStacks);

    // 3. Cube & Ambient Passive Orbits
    const weapon = getWeaponById(snapshot.equippedWeapon);
    const shakeX = (Math.random() - 0.5) * this.cubeShake;
    const shakeY = (Math.random() - 0.5) * this.cubeShake;
    const size = baseSize * (1 + this.cubePulse * 0.065);
    const ownedPassiveSet = new Set<PassiveId>(snapshot.ownedPassives.map((p) => p.id));

    ctx.save();
    ctx.translate(cx + shakeX, cy + shakeY);

    // Ambient Passive Layer: Seismic Fracture Hex Ring
    if (snapshot.fracturedRemaining > 0 || ownedPassiveSet.has('seismic')) {
      this.renderSeismicField(size, snapshot.fracturedRemaining);
    }

    // Ambient Passive Layer: Echo Temporal Phase Ring
    if (ownedPassiveSet.has('echo')) {
      this.renderEchoAmbientGhost(size);
    }

    // Ambient Passive Layer: Singularity Gravitational Well & Accretion Disk
    if (snapshot.singularityStoredDamage > 0 || ownedPassiveSet.has('singularity')) {
      this.renderSingularityOrb(size, snapshot.singularityStoredDamage, snapshot.cubeMaxHp);
    }

    // Ambient Passive Layer: Laser Thermal Heat Lock
    if (snapshot.laserStacks > 0 || ownedPassiveSet.has('laser')) {
      this.renderLaserLockReticle(size, snapshot.laserStacks);
    }

    // Ambient Passive Layer: Nanobots Swarm Drones
    if (ownedPassiveSet.has('nanobots')) {
      const nanoPassive = snapshot.ownedPassives.find((p) => p.id === 'nanobots');
      this.renderNanobotSwarm(size, nanoPassive?.level ?? 1);
    }

    // Cube Chassis Rotation
    ctx.rotate(Math.sin(this.angle) * 0.085);

    const cubeColor = snapshot.isFinalBoss ? '#f43f5e' : weapon.accentColor;
    const hpRatio =
      snapshot.cubeMaxHp > 0 ? Math.max(0, Math.min(1, snapshot.cubeHp / snapshot.cubeMaxHp)) : 0;

    this.renderCyberCube(size, cubeColor, hpRatio, snapshot.isFinalBoss, snapshot.level);

    // Ambient Passive Layer: Geode Cryptomatter Crystal on Top-Right Vertex
    if (snapshot.geodeReady || ownedPassiveSet.has('geode')) {
      this.renderGeodeCrystal(size / 2, snapshot.geodeReady);
    }

    ctx.restore();

    // 4. Particles (circles, crystal shards, electric sparks)
    this.renderParticles(dtSeconds);

    // 5. Floating Damage Numbers
    this.renderFloatingTexts(dtSeconds);
  }

  private renderCyberCube(
    size: number,
    cubeColor: string,
    hpRatio: number,
    isFinalBoss: boolean,
    level: number
  ): void {
    const ctx = this.ctx;
    const half = size / 2;

    // Outer energy glow + main armor plate
    ctx.save();
    ctx.shadowColor = cubeColor;
    ctx.shadowBlur = isFinalBoss ? 28 : 18 + this.cubePulse * 8;

    const plateGrad = ctx.createLinearGradient(-half, -half, half, half);
    if (isFinalBoss) {
      plateGrad.addColorStop(0, '#2a0818');
      plateGrad.addColorStop(0.5, '#190711');
      plateGrad.addColorStop(1, '#3b0a20');
    } else {
      plateGrad.addColorStop(0, '#162238');
      plateGrad.addColorStop(0.5, '#0b1324');
      plateGrad.addColorStop(1, '#1e293b');
    }

    ctx.fillStyle = plateGrad;
    ctx.strokeStyle = cubeColor;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(-half, -half, size, size, 12);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Inner Recessed Bevel Frame
    const bevelInset = Math.max(6, size * 0.11);
    const bevelSize = size - bevelInset * 2;
    ctx.save();
    ctx.strokeStyle = isFinalBoss ? 'rgba(244, 63, 94, 0.35)' : 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-bevelSize / 2, -bevelSize / 2, bevelSize, bevelSize, 8);
    ctx.stroke();
    ctx.restore();

    // Reactive Energy Core (scales with HP ratio + pulse)
    const coreMaxSpan = size - bevelInset * 2.4;
    const coreSize = Math.max(size * 0.2, coreMaxSpan * Math.max(0.14, hpRatio));
    ctx.save();
    const coreGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, coreSize * 0.75);
    if (isFinalBoss) {
      coreGrad.addColorStop(0, 'rgba(251, 113, 133, 0.52)');
      coreGrad.addColorStop(1, 'rgba(244, 63, 94, 0.16)');
    } else {
      coreGrad.addColorStop(0, 'rgba(56, 189, 248, 0.38)');
      coreGrad.addColorStop(1, 'rgba(0, 240, 255, 0.10)');
    }
    ctx.fillStyle = coreGrad;
    ctx.strokeStyle = cubeColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-coreSize / 2, -coreSize / 2, coreSize, coreSize, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Cybernetic Circuit Traces & Damage Cracks as HP drops
    const damageRatio = 1 - hpRatio;
    if (damageRatio > 0.12) {
      ctx.save();
      ctx.strokeStyle = isFinalBoss ? '#fb7185' : '#38bdf8';
      ctx.globalAlpha = Math.min(0.85, 0.25 + damageRatio * 0.65);
      ctx.lineWidth = 1.5;

      // Top-left fracture line
      ctx.beginPath();
      ctx.moveTo(-half + 6, -half * 0.35);
      ctx.lineTo(-half * 0.45, -half * 0.2);
      ctx.lineTo(-half * 0.22, -half * 0.48);
      ctx.stroke();

      if (damageRatio > 0.4) {
        // Bottom-right fracture line
        ctx.beginPath();
        ctx.moveTo(half - 6, half * 0.3);
        ctx.lineTo(half * 0.4, half * 0.12);
        ctx.lineTo(half * 0.18, half * 0.45);
        ctx.stroke();
      }
      if (damageRatio > 0.7) {
        // Critical core fissure
        ctx.strokeStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(-half * 0.3, half - 6);
        ctx.lineTo(-half * 0.1, half * 0.32);
        ctx.lineTo(half * 0.28, -half + 8);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Tech Corner Brackets (4 armored corners)
    const bracketLen = Math.max(8, size * 0.16);
    const cornerOffset = half - 3;
    ctx.save();
    ctx.strokeStyle = '#f8fafc';
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 2;
    const corners: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    for (const [sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(sx * cornerOffset, sy * (cornerOffset - bracketLen));
      ctx.lineTo(sx * cornerOffset, sy * cornerOffset);
      ctx.lineTo(sx * (cornerOffset - bracketLen), sy * cornerOffset);
      ctx.stroke();
    }
    ctx.restore();

    // Center Level Readout
    ctx.save();
    ctx.fillStyle = '#f8fafc';
    ctx.shadowColor = 'rgba(7, 9, 14, 0.9)';
    ctx.shadowBlur = 6;
    ctx.font = `800 ${Math.max(12, Math.floor(size * 0.2))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`NV ${level}`, 0, 0);
    ctx.restore();
  }

  private renderSeismicField(size: number, fracturedRemaining: number): void {
    const ctx = this.ctx;
    const active = fracturedRemaining > 0;
    const radius = size * (active ? 0.84 : 0.76);
    ctx.save();
    ctx.rotate(-this.angle * 0.45);
    ctx.strokeStyle = active ? '#eab308' : 'rgba(234, 179, 8, 0.35)';
    ctx.lineWidth = active ? 2.4 : 1.3;
    ctx.setLineDash(active ? [8, 5] : [4, 7]);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      const px = Math.cos(a) * radius;
      const py = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private renderEchoAmbientGhost(size: number): void {
    const ctx = this.ctx;
    const ghostSize = size * (1.06 + Math.sin(this.angle * 3.2) * 0.03);
    const half = ghostSize / 2;
    ctx.save();
    ctx.rotate(-Math.sin(this.angle) * 0.06);
    ctx.strokeStyle = '#22d3ee';
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.roundRect(-half, -half, ghostSize, ghostSize, 13);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private renderSingularityOrb(size: number, storedDamage: number, cubeMaxHp: number): void {
    const ctx = this.ctx;
    const orbitR = size * 0.96;
    const orbAngle = this.angle * 2.2;
    const orbX = Math.cos(orbAngle) * orbitR;
    const orbY = Math.sin(orbAngle) * orbitR;
    const chargeRatio = cubeMaxHp > 0 ? Math.min(1, storedDamage / (cubeMaxHp * 0.5)) : 0.25;
    const coreRadius = 5.5 + chargeRatio * 5.5;

    ctx.save();
    // Accretion disk ring
    ctx.strokeStyle = '#c084fc';
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(orbX, orbY, coreRadius + 4.5, orbAngle, orbAngle + Math.PI * 1.45);
    ctx.stroke();

    // Event horizon dark core with violet rim
    ctx.fillStyle = '#1e1b4b';
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(orbX, orbY, coreRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private renderLaserLockReticle(size: number, laserStacks: number): void {
    const ctx = this.ctx;
    const intensity = Math.min(1, 0.25 + laserStacks * 0.03);
    const lockRadius = size * 0.62;
    ctx.save();
    ctx.rotate(this.angle * 1.5);
    ctx.strokeStyle = '#fb7185';
    ctx.globalAlpha = intensity;
    ctx.lineWidth = 1.6 + Math.min(2, laserStacks * 0.05);
    for (let i = 0; i < 4; i++) {
      const start = (Math.PI / 2) * i + 0.22;
      ctx.beginPath();
      ctx.arc(0, 0, lockRadius, start, start + 0.42);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderNanobotSwarm(size: number, level: number): void {
    const ctx = this.ctx;
    const droneCount = Math.min(6, 3 + Math.floor(level / 10));
    const orbitRadius = size * 0.78;

    ctx.save();
    for (let i = 0; i < droneCount; i++) {
      const phase = this.angle * 3.1 + (Math.PI * 2 * i) / droneCount;
      const wobble = Math.sin(this.angle * 5 + i * 1.7) * 5;
      const dx = Math.cos(phase) * (orbitRadius + wobble);
      const dy = Math.sin(phase) * (orbitRadius - wobble);

      // Micro-trail
      const tailAngle = phase - 0.24;
      const tx = Math.cos(tailAngle) * (orbitRadius + wobble);
      const ty = Math.sin(tailAngle) * (orbitRadius - wobble);
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(dx, dy);
      ctx.stroke();

      // Drone diamond body
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(dx, dy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderGeodeCrystal(half: number, ready: boolean): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(half - 2, -half + 2);
    if (ready) {
      ctx.shadowColor = '#a3e635';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#a3e635';
      ctx.strokeStyle = '#ecfccb';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(12, -10);
      ctx.lineTo(14, 2);
      ctx.lineTo(2, 6);
      ctx.lineTo(-6, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner crystal facet line
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(4, -2);
      ctx.lineTo(14, 2);
      ctx.stroke();
    } else {
      // Dormant regenerating crystal bud
      ctx.fillStyle = 'rgba(163, 230, 53, 0.25)';
      ctx.strokeStyle = 'rgba(163, 230, 53, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(7, -5);
      ctx.lineTo(6, 2);
      ctx.lineTo(-2, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderFlashes(
    dtSeconds: number,
    cx: number,
    cy: number,
    baseSize: number,
    laserStacks: number
  ): void {
    const ctx = this.ctx;
    const kept: FxFlash[] = [];

    for (const fl of this.flashes) {
      fl.life -= dtSeconds;
      if (fl.life <= 0) continue;
      const alpha = Math.max(0, fl.life / fl.maxLife);
      const progress = 1 - alpha;
      ctx.save();
      ctx.globalAlpha = alpha;

      if (fl.type === 'lightning') {
        // 3 procedural jagged lightning bolts from top sky to cube
        const offsets = [-38, 0, 38];
        for (let b = 0; b < offsets.length; b++) {
          const startX = cx + offsets[b]! + Math.sin(fl.seed + b) * 14;
          const mid1X = cx + offsets[b]! * 0.6 + ((fl.seed * (b + 1)) % 17) - 8;
          const mid2X = cx + offsets[b]! * 0.25 - ((fl.seed * (b + 2)) % 15) + 7;

          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(startX, 0);
          ctx.lineTo(mid1X, cy * 0.36);
          ctx.lineTo(mid2X, cy * 0.7);
          ctx.lineTo(cx + (b - 1) * 10, cy);
          ctx.stroke();

          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }
      } else if (fl.type === 'laser') {
        // Orbital vertical fusion beam scaling with laserStacks
        const beamWidth = Math.min(20, 4 + laserStacks * 0.25);
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.45)';
        ctx.lineWidth = beamWidth * 2.1;
        ctx.beginPath();
        ctx.moveTo(cx, 0);
        ctx.lineTo(cx, cy);
        ctx.stroke();

        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = beamWidth;
        ctx.beginPath();
        ctx.moveTo(cx, 0);
        ctx.lineTo(cx, cy);
        ctx.stroke();

        ctx.strokeStyle = '#fff1f2';
        ctx.lineWidth = Math.max(1.5, beamWidth * 0.35);
        ctx.beginPath();
        ctx.moveTo(cx, 0);
        ctx.lineTo(cx, cy);
        ctx.stroke();
      } else if (fl.type === 'meteor') {
        // Diagonal orbital entry streak + dual shockwave crater
        const meteorX = cx - 90 * (1 - progress);
        const meteorY = cy - 90 * (1 - progress);
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(meteorX - 45, meteorY - 45);
        ctx.lineTo(cx, cy);
        ctx.stroke();

        ctx.fillStyle = 'rgba(249, 115, 22, 0.32)';
        ctx.beginPath();
        ctx.arc(cx, cy, baseSize * (0.55 + progress * 0.65), 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#fdba74';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(cx, cy, baseSize * (0.4 + progress * 0.85), 0, Math.PI * 2);
        ctx.stroke();
      } else if (fl.type === 'seismic') {
        // Twin concentric tectonic rings
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(cx, cy, baseSize * 0.55 + progress * 75, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, baseSize * 0.4 + progress * 50, 0, Math.PI * 2);
        ctx.stroke();
      } else if (fl.type === 'singularity') {
        // Gravitational collapse implosion + event horizon flash
        const outerR = baseSize * (1.25 - progress * 0.65);
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(12, outerR), 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(192, 132, 252, 0.34)';
        ctx.beginPath();
        ctx.arc(cx, cy, baseSize * (0.35 + progress * 0.65), 0, Math.PI * 2);
        ctx.fill();
      } else if (fl.type === 'geode_shatter') {
        // Crystalline burst at top-right vertex
        const gx = cx + baseSize * 0.45;
        const gy = cy - baseSize * 0.45;
        ctx.strokeStyle = '#a3e635';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(gx, gy, 12 + progress * 44, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(163, 230, 53, 0.35)';
        ctx.beginPath();
        ctx.arc(gx, gy, 24 * alpha, 0, Math.PI * 2);
        ctx.fill();
      } else if (fl.type === 'nanobots') {
        // Emerald nanobot bite lasers converging onto cube core
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.8;
        for (let i = 0; i < 3; i++) {
          const a = fl.seed * 1.3 + (Math.PI * 2 * i) / 3;
          const sx = cx + Math.cos(a) * baseSize * 0.78;
          const sy = cy + Math.sin(a) * baseSize * 0.78;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10);
          ctx.stroke();
        }
      } else if (fl.type === 'echo') {
        // Temporal cyan phase double-square expanding from cube
        const echoSpan = baseSize * (1.02 + progress * 0.36);
        const halfSpan = echoSpan / 2;
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(cx - halfSpan, cy - halfSpan, echoSpan, echoSpan, 14);
        ctx.stroke();
      } else if (fl.type === 'prestige') {
        ctx.fillStyle = 'rgba(0, 240, 255, 0.25)';
        ctx.fillRect(0, 0, this.width, this.height);
      }

      ctx.restore();
      kept.push(fl);
    }
    this.flashes = kept;
  }

  private renderParticles(dtSeconds: number): void {
    const ctx = this.ctx;
    const aliveParticles: Particle[] = [];
    for (const p of this.particles) {
      p.life -= dtSeconds;
      if (p.life <= 0) continue;
      p.x += p.vx * dtSeconds;
      p.y += p.vy * dtSeconds;
      p.vy += 110 * dtSeconds;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.color;

      if (p.shape === 'shard') {
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation ?? 0) + p.life * 6);
        ctx.beginPath();
        ctx.moveTo(0, -p.radius * 1.4);
        ctx.lineTo(p.radius, 0);
        ctx.lineTo(0, p.radius * 1.4);
        ctx.lineTo(-p.radius, 0);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'spark') {
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      aliveParticles.push(p);
    }
    this.particles = aliveParticles;
  }

  private renderFloatingTexts(dtSeconds: number): void {
    const ctx = this.ctx;
    const aliveTexts: FloatingText[] = [];
    for (const ft of this.floatingTexts) {
      ft.life -= dtSeconds;
      if (ft.life <= 0) continue;
      ft.x += ft.vx * dtSeconds;
      ft.y += ft.vy * dtSeconds;
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = ft.color;
      ctx.font = `800 ${ft.size}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
      aliveTexts.push(ft);
    }
    this.floatingTexts = aliveTexts;
    ctx.globalAlpha = 1;
  }
}
