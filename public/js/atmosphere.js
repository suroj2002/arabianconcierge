// Living Atmosphere Canvas Engine
// Renders gentle glowing ocean wave ribbons + bioluminescent bubbles for Yacht mode,
// and floating liquid-gold stardust + silk light ribbons for Auto/Chauffeur/Hotel modes.

export class AtmosphereEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.mode = 'gold';
    this.particles = [];
    this.raf = null;
    this.t = 0;
    this.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (this.canvas && this.ctx && !this.reducedMotion) {
      this.resize();
      window.addEventListener('resize', () => this.resize());
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.stop();
        else this.start();
      });
    }
  }

  setMode(mode) {
    this.mode = mode;
    this.initParticles();
    if (!this.reducedMotion && !this.raf) {
      this.start();
    }
  }

  resize() {
    if (!this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.floor(this.w * dpr);
    this.canvas.height = Math.floor(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.initParticles();
  }

  initParticles() {
    const count = Math.min(46, Math.max(22, Math.floor((this.w || 1200) / 30)));
    this.particles = Array.from({ length: count }, () => ({
      x: Math.random() * (this.w || 1200),
      y: Math.random() * (this.h || 800),
      r: this.mode === 'ocean' ? (1.2 + Math.random() * 2.8) : (0.8 + Math.random() * 2.0),
      vx: (Math.random() - 0.5) * 0.28,
      vy: this.mode === 'ocean' ? -(0.18 + Math.random() * 0.42) : -(0.08 + Math.random() * 0.24),
      alpha: 0.15 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2
    }));
  }

  getPalette() {
    if (this.mode === 'ocean') return { p: '56, 226, 232', w1: '14, 165, 233', w2: '56, 226, 232' };
    if (this.mode === 'carbon') return { p: '244, 185, 66', w1: '244, 185, 66', w2: '225, 29, 72' };
    if (this.mode === 'bronze') return { p: '230, 180, 130', w1: '230, 180, 130', w2: '166, 105, 56' };
    return { p: '229, 195, 122', w1: '229, 195, 122', w2: '181, 136, 54' };
  }

  drawWaves(ctx, pal) {
    const layers = this.mode === 'ocean' ? 3 : 2;
    for (let l = 0; l < layers; l++) {
      ctx.beginPath();
      const baseY = this.h * (this.mode === 'ocean' ? (0.76 + l * 0.08) : (0.84 + l * 0.07));
      const amp = this.mode === 'ocean' ? (18 + l * 9) : (12 + l * 6);
      const freq = 0.0022 + l * 0.0009;
      const speed = this.t * (0.012 + l * 0.005) * (l % 2 === 0 ? 1 : -1);

      ctx.moveTo(0, this.h);
      for (let x = 0; x <= this.w + 40; x += 40) {
        const y = baseY + Math.sin(x * freq + speed) * amp + Math.cos(x * freq * 0.6 - speed * 0.7) * (amp * 0.45);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(this.w, this.h);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, baseY - amp, 0, this.h);
      const color = l % 2 === 0 ? pal.w1 : pal.w2;
      const opacity = this.mode === 'ocean' ? (0.09 - l * 0.018) : (0.045 - l * 0.01);
      grad.addColorStop(0, `rgba(${color}, ${opacity})`);
      grad.addColorStop(1, `rgba(${color}, 0)`);
      ctx.fillStyle = grad;
      ctx.fill();

      if (this.mode === 'ocean') {
        ctx.strokeStyle = `rgba(${pal.w2}, ${0.14 - l * 0.03})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
  }

  frame() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    this.t += 1;

    const pal = this.getPalette();
    this.drawWaves(ctx, pal);

    for (const p of this.particles) {
      p.x += p.vx + Math.sin(this.t * 0.015 + p.phase) * 0.18;
      p.y += p.vy;
      if (p.y < -10) {
        p.y = this.h + 10;
        p.x = Math.random() * this.w;
      }
      if (p.x < -10) p.x = this.w + 10;
      if (p.x > this.w + 10) p.x = -10;

      const glow = p.alpha * (0.65 + 0.35 * Math.sin(this.t * 0.03 + p.phase));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${pal.p}, ${glow})`;
      ctx.fill();
    }

    this.raf = requestAnimationFrame(() => this.frame());
  }

  start() {
    if (this.reducedMotion || this.raf || !this.ctx) return;
    this.raf = requestAnimationFrame(() => this.frame());
  }

  stop() {
    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = null;
    }
  }
}
