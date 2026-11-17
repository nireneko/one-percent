import { formatCompactNumber } from './formatters';
import type { EngineVisualEvent, GameSnapshot } from './types';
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
}

interface FxFlash {
  type: 'meteor' | 'lightning' | 'seismic' | 'singularity' | 'laser' | 'prestige';
  life: number;
  maxLife: number;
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

  public resize(): void {
    const parent = this.canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(200, Math.floor(rect.width));
    this.height = Math.max(140, Math.floor(rect.height));
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public destroy(): void {
    this.resizeObserver.disconnect();
  }

  public ingestEvents(events: EngineVisualEvent[]): void {
    const cx = this.width / 2;
    const cy = this.height / 2;

    for (const ev of events) {
      if (ev.type === 'hit') {
        if (!this.reducedMotion) {
          this.cubeShake = Math.min(10, this.cubeShake + (ev.critTier >= 2 ? 4.5 : 2));
          this.cubePulse = 1;
        }

        if (this.floatingTexts.length < (this.reducedMotion ? 16 : 45)) {
          const prefix = ev.critTier >= 2 ? '!' : '';
          this.floatingTexts.push({
            x: cx + (this.reducedMotion ? 0 : ev.xOffset),
            y: cy - 20 + (this.reducedMotion ? 0 : ev.yOffset),
            vx: this.reducedMotion ? 0 : (Math.random() - 0.5) * 32,
            vy: this.reducedMotion ? -24 : -52 - ev.critTier * 14,
            text: `${prefix}${formatCompactNumber(ev.damage)}`,
            color: ev.color,
            size: Math.min(22, 12 + ev.critTier * 2.5),
            life: 0.65,
            maxLife: 0.65,
          });
        }

        if (!this.reducedMotion) {
          const particleCount = ev.coinsDropped > 0 ? 3 : 1;
          for (let i = 0; i < particleCount && this.particles.length < 90; i++) {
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
            });
          }
        }
      } else if (ev.type === 'level_up') {
        if (!this.reducedMotion) {
          for (let i = 0; i < 14 && this.particles.length < 110; i++) {
            const angle = (Math.PI * 2 * i) / 14;
            this.particles.push({
              x: cx,
              y: cy,
              vx: Math.cos(angle) * 140,
              vy: Math.sin(angle) * 140,
              color: '#00f0ff',
              radius: 3.5,
              life: 0.55,
              maxLife: 0.55,
            });
          }
        }
      } else if (ev.type !== 'geode_shatter' && !this.reducedMotion) {
        this.flashes.push({ type: ev.type, life: 0.35, maxLife: 0.35 });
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
      this.angle += dtSeconds * (snapshot.isFinalBoss ? 1.2 : 0.55);
      this.cubeShake = Math.max(0, this.cubeShake - dtSeconds * 28);
      this.cubePulse = Math.max(0, this.cubePulse - dtSeconds * 4.5);
    } else {
      this.angle = 0;
      this.cubeShake = 0;
      this.cubePulse = 0;
    }

    ctx.clearRect(0, 0, w, h);

    // Background grid
    const bgGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.65);
    bgGrad.addColorStop(0, snapshot.isFinalBoss ? 'rgba(190, 24, 93, 0.22)' : 'rgba(6, 182, 212, 0.14)');
    bgGrad.addColorStop(1, '#07090e');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    const grid = 32;
    for (let x = (cx % grid); x < w; x += grid) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = (cy % grid); y < h; y += grid) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Active FX flashes (lightning, laser, seismic, singularity)
    this.renderFlashes(dtSeconds, cx, cy);

    // Cube geometry
    const weapon = getWeaponById(snapshot.equippedWeapon);
    const shakeX = (Math.random() - 0.5) * this.cubeShake;
    const shakeY = (Math.random() - 0.5) * this.cubeShake;
    const baseSize = Math.min(w, h) * (snapshot.isFinalBoss ? 0.36 : 0.30);
    const size = baseSize * (1 + this.cubePulse * 0.06);

    ctx.save();
    ctx.translate(cx + shakeX, cy + shakeY);

    // Fractura aura
    if (snapshot.fracturedRemaining > 0) {
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.85, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Singularity orbiting orb
    if (snapshot.singularityStoredDamage > 0) {
      const orbX = Math.cos(this.angle * 2.5) * size * 0.92;
      const orbY = Math.sin(this.angle * 2.5) * size * 0.92;
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.arc(orbX, orbY, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.rotate(Math.sin(this.angle) * 0.08);

    const cubeColor = snapshot.isFinalBoss ? '#f43f5e' : weapon.accentColor;
    ctx.shadowColor = cubeColor;
    ctx.shadowBlur = snapshot.isFinalBoss ? 26 : 18;
    ctx.fillStyle = snapshot.isFinalBoss ? '#1f0b18' : '#0f172a';
    ctx.strokeStyle = cubeColor;
    ctx.lineWidth = 3;

    const half = size / 2;
    ctx.beginPath();
    ctx.roundRect(-half, -half, size, size, 12);
    ctx.fill();
    ctx.stroke();

    // Inner core % indicator
    const hpRatio = snapshot.cubeMaxHp > 0 ? Math.max(0, snapshot.cubeHp / snapshot.cubeMaxHp) : 0;
    ctx.shadowBlur = 0;
    ctx.fillStyle = snapshot.isFinalBoss ? 'rgba(244, 63, 94, 0.25)' : 'rgba(0, 240, 255, 0.16)';
    const innerSize = (size - 18) * Math.max(0.12, hpRatio);
    ctx.beginPath();
    ctx.roundRect(-innerSize / 2, -innerSize / 2, innerSize, innerSize, 6);
    ctx.fill();

    // Geode crystal indicator on cube corner
    if (snapshot.geodeReady) {
      ctx.fillStyle = '#a3e635';
      ctx.beginPath();
      ctx.moveTo(half - 4, -half + 4);
      ctx.lineTo(half + 10, -half - 10);
      ctx.lineTo(half + 4, -half + 10);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 ${Math.max(12, Math.floor(size * 0.2))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`NV ${snapshot.level}`, 0, 0);
    ctx.restore();

    // Particles
    const aliveParticles: Particle[] = [];
    for (const p of this.particles) {
      p.life -= dtSeconds;
      if (p.life <= 0) continue;
      p.x += p.vx * dtSeconds;
      p.y += p.vy * dtSeconds;
      p.vy += 120 * dtSeconds;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      aliveParticles.push(p);
    }
    this.particles = aliveParticles;

    // Floating damage numbers
    const aliveTexts: FloatingText[] = [];
    for (const ft of this.floatingTexts) {
      ft.life -= dtSeconds;
      if (ft.life <= 0) continue;
      ft.x += ft.vx * dtSeconds;
      ft.y += ft.vy * dtSeconds;
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = ft.color;
      ctx.font = `800 ${ft.size}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, ft.x, ft.y);
      aliveTexts.push(ft);
    }
    this.floatingTexts = aliveTexts;
    ctx.globalAlpha = 1;
  }

  private renderFlashes(dtSeconds: number, cx: number, cy: number): void {
    const ctx = this.ctx;
    const kept: FxFlash[] = [];
    for (const fl of this.flashes) {
      fl.life -= dtSeconds;
      if (fl.life <= 0) continue;
      const alpha = fl.life / fl.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (fl.type === 'lightning') {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cx - 25, 0);
        ctx.lineTo(cx + 8, cy * 0.45);
        ctx.lineTo(cx - 10, cy * 0.72);
        ctx.lineTo(cx, cy);
        ctx.stroke();
      } else if (fl.type === 'laser') {
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 12);
        ctx.lineTo(cx, cy);
        ctx.stroke();
      } else if (fl.type === 'meteor') {
        ctx.fillStyle = 'rgba(249, 115, 22, 0.35)';
        ctx.beginPath();
        ctx.arc(cx, cy, 74 * (1 - alpha * 0.5), 0, Math.PI * 2);
        ctx.fill();
      } else if (fl.type === 'seismic') {
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 40 + (1 - alpha) * 70, 0, Math.PI * 2);
        ctx.stroke();
      } else if (fl.type === 'singularity') {
        ctx.fillStyle = 'rgba(192, 132, 252, 0.38)';
        ctx.beginPath();
        ctx.arc(cx, cy, 90 * alpha, 0, Math.PI * 2);
        ctx.fill();
      } else if (fl.type === 'prestige') {
        ctx.fillStyle = 'rgba(0, 240, 255, 0.25)';
        ctx.fillRect(0, 0, this.width, this.height);
      }
      ctx.restore();
      kept.push(fl);
    }
    this.flashes = kept;
  }
}
