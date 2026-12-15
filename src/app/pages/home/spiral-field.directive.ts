import {
  afterNextRender,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
  Input,
  NgZone,
} from '@angular/core';

type Cell = { x: number; y: number; dx: number; dy: number; vx: number; vy: number; seed: number };

/** Decorative canvas; pointer listeners belong to the hero so links remain interactive. */
@Directive({ selector: 'canvas[appSpiralField]', standalone: true })
export class SpiralFieldDirective {
  private readonly canvas = inject<ElementRef<HTMLCanvasElement>>(ElementRef).nativeElement;
  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private context: CanvasRenderingContext2D | null = null;
  private cells: Cell[] = [];
  private width = 0;
  private height = 0;
  private frame = 0;
  private previousTime = 0;
  private phase = 0;
  private stopped = false;
  private reducedMotion = false;
  private visible = true;
  private pointer: { x: number; y: number } | null = null;

  @Input() set paused(value: boolean) {
    this.stopped = value;
    this.zone.runOutsideAngular(() => this.schedule());
  }

  constructor() {
    afterNextRender(() => this.zone.runOutsideAngular(() => this.initialize()));
  }

  private initialize() {
    this.context = this.canvas.getContext('2d');
    const hero = this.canvas.closest<HTMLElement>('.lab-hero');
    if (!this.context || !hero) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = motion.matches;
    const onMotion = () => {
      this.reducedMotion = motion.matches;
      this.pointer = null;
      this.cells.forEach((cell) => {
        cell.dx = cell.dy = cell.vx = cell.vy = 0;
      });
      this.draw(0);
      this.schedule();
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || this.stopped || this.reducedMotion) return;
      const bounds = this.canvas.getBoundingClientRect();
      this.pointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    };
    const onLeave = () => {
      this.pointer = null;
    };
    const onVisibility = () => this.schedule();
    const resize = new ResizeObserver(() => {
      const bounds = this.canvas.getBoundingClientRect();
      this.width = bounds.width;
      this.height = bounds.height;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(this.width * ratio);
      this.canvas.height = Math.round(this.height * ratio);
      this.context!.setTransform(ratio, 0, 0, ratio, 0, 0);
      const spacing = Math.max(9, this.width / 145);
      this.cells = [];
      for (let y = 0; y < this.height; y += spacing) {
        for (let x = 0; x < this.width; x += spacing) {
          this.cells.push({ x, y, dx: 0, dy: 0, vx: 0, vy: 0, seed: Math.random() });
        }
      }
      this.draw(0);
      this.schedule();
    });
    const intersection = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.schedule();
    });
    resize.observe(this.canvas);
    intersection.observe(hero);
    hero.addEventListener('pointermove', onMove, { passive: true });
    hero.addEventListener('pointerleave', onLeave);
    motion.addEventListener('change', onMotion);
    document.addEventListener('visibilitychange', onVisibility);
    this.destroyRef.onDestroy(() => {
      cancelAnimationFrame(this.frame);
      resize.disconnect();
      intersection.disconnect();
      hero.removeEventListener('pointermove', onMove);
      hero.removeEventListener('pointerleave', onLeave);
      motion.removeEventListener('change', onMotion);
      document.removeEventListener('visibilitychange', onVisibility);
    });
  }

  private schedule() {
    // Inputs are also set during SSR, before the browser-only canvas initializes.
    if (!this.context) return;
    cancelAnimationFrame(this.frame);
    this.previousTime = 0;
    if (!this.context || this.stopped || this.reducedMotion || !this.visible || document.hidden)
      return;
    this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = (time: number) => {
    if (!this.previousTime || time - this.previousTime >= 1000 / 30) {
      const step = this.previousTime ? Math.min((time - this.previousTime) / 33.333, 2) : 1;
      this.previousTime = time;
      this.phase += step * 0.008;
      this.draw(step);
    }
    this.frame = requestAnimationFrame(this.tick);
  };

  private draw(step: number) {
    const ctx = this.context;
    if (!ctx || !this.width || !this.height) return;
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    const centerX = this.width * (this.width < 600 ? 0.66 : 0.69);
    const centerY = this.height * 0.49;
    const scale = Math.max(260, Math.min(this.width * 0.5, this.height * 0.7));
    const radius = 120;
    for (const cell of this.cells) {
      const x = (cell.x - centerX) / scale;
      const y = (cell.y - centerY) / scale;
      const distance = Math.hypot(x, y);
      const wave = Math.sin(distance * 24 - Math.atan2(y, x) * 3 - this.phase);
      const envelope = Math.max(0, 1 - Math.abs(distance - 0.68) * 1.65);
      const intensity = envelope * (0.22 + (wave + 1) * 0.34);
      let force = 0;
      if (this.pointer) {
        const px = cell.x + cell.dx - this.pointer.x;
        const py = cell.y + cell.dy - this.pointer.y;
        const pointerDistance = Math.hypot(px, py);
        force = Math.max(0, 1 - pointerDistance / radius);
        if (force > 0) {
          const angle = Math.atan2(py, px) + (cell.seed - 0.5) * 1.8;
          cell.vx += Math.cos(angle) * force * 12 * step;
          cell.vy += Math.sin(angle) * force * 12 * step;
        }
      }
      cell.vx = (cell.vx - cell.dx * 0.035 * step) * Math.pow(0.84, step);
      cell.vy = (cell.vy - cell.dy * 0.035 * step) * Math.pow(0.84, step);
      cell.dx += cell.vx * step;
      cell.dy += cell.vy * step;
      if (intensity < 0.055) continue;
      const scatter = Math.min(1, Math.hypot(cell.dx, cell.dy) / 55);
      ctx.globalAlpha = Math.min(0.9, intensity * 0.68 + scatter * 0.45);
      ctx.fillStyle = scatter > 0.35 ? '#d9ff9f' : '#90f910';
      const character = ' .:;+*xX#@'[Math.min(9, Math.floor(intensity * 10))];
      ctx.fillText(
        scatter > 0.4 ? (cell.seed > 0.5 ? '+' : '·') : character,
        cell.x + cell.dx,
        cell.y + cell.dy,
      );
      if (scatter > 0.3 && cell.seed > 0.72) {
        ctx.globalAlpha *= 0.45;
        ctx.fillRect(cell.x + cell.dx - cell.vx * 2, cell.y + cell.dy - cell.vy * 2, 2, 2);
      }
    }
    ctx.globalAlpha = 1;
  }
}
