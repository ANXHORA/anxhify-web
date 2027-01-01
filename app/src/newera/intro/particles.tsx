import { useEffect, useRef } from 'react';

// Atmospheric dust over the welcome: a few dozen slow, glowing motes on a
// 2D canvas. It is the only animated canvas in the New Era work, it is lazy
// (the intro imports this module behind Suspense, after the type has painted),
// it stops entirely while the tab is hidden, and it is never mounted at all
// when the system asks for reduced motion.

interface Mote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  hue: number;
}

const MAX_MOTES = 80;
const TAU = Math.PI * 2;

function reseed(width: number, height: number): Mote[] {
  const count = Math.max(18, Math.min(MAX_MOTES, Math.round((width * height) / 26_000)));
  return Array.from({ length: count }, () => {
    const violet = Math.random() > 0.45;
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.6 + Math.random() * 2.2,
      vx: (Math.random() - 0.5) * 0.16,
      vy: -(0.05 + Math.random() * 0.22),
      phase: Math.random() * TAU,
      hue: violet ? 265 : 190,
    };
  });
}

export default function NewEraParticles() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let context: CanvasRenderingContext2D | null = null;
    try {
      context = canvas.getContext('2d');
    } catch {
      context = null;
    }
    if (!context) return;
    const ctx = context;

    let width = 0;
    let height = 0;
    let motes: Mote[] = [];
    let frame = 0;
    let running = true;

    const measure = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!motes.length) motes = reseed(width, height);
    };

    const draw = (time: number) => {
      ctx.clearRect(0, 0, width, height);
      for (const mote of motes) {
        const twinkle = 0.35 + 0.35 * Math.sin(time / 1400 + mote.phase);
        const glow = ctx.createRadialGradient(mote.x, mote.y, 0, mote.x, mote.y, mote.r * 6);
        glow.addColorStop(0, `hsl(${mote.hue} 92% 82% / ${twinkle})`);
        glow.addColorStop(1, `hsl(${mote.hue} 92% 70% / 0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(mote.x, mote.y, mote.r * 6, 0, TAU);
        ctx.fill();
      }
    };

    const step = (time: number) => {
      if (!running) return;
      for (const mote of motes) {
        mote.x += mote.vx;
        mote.y += mote.vy;
        if (mote.y < -20) {
          mote.y = height + 12;
          mote.x = Math.random() * width;
        }
        if (mote.x < -20) mote.x = width + 12;
        else if (mote.x > width + 20) mote.x = -12;
      }
      draw(time);
      frame = requestAnimationFrame(step);
    };

    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(frame);
      } else if (!running) {
        running = true;
        frame = requestAnimationFrame(step);
      }
    };

    measure();
    frame = requestAnimationFrame(step);
    window.addEventListener('resize', measure);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      running = false;
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', measure);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return <canvas ref={ref} className="ne-particles" aria-hidden="true" />;
}
