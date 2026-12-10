import { useEffect, useRef } from 'react';

const DARK_PALETTE = [
  '237, 242, 247', // crisp starlight white
  '147, 197, 253', // cool blue
  '196, 181, 253', // soft nebula violet
  '253, 224, 130', // warm star gold
];

const LIGHT_PALETTE = [
  '9, 105, 218', // deep github blue
  '130, 80, 223', // indigo violet
  '71, 85, 105', // slate
  '191, 135, 0', // amber accent
];

function createStars(width, height) {
  const area = width * height;
  const count = Math.min(150, Math.max(55, Math.floor(area / 12000)));
  return Array.from({ length: count }, (_, idx) => {
    const baseVx = (Math.random() - 0.5) * 0.28;
    const baseVy = (Math.random() - 0.5) * 0.28;
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      vx: baseVx,
      vy: baseVy,
      baseVx,
      baseVy,
      radius: 0.9 + Math.random() * 1.7,
      alpha: 0.35 + Math.random() * 0.55,
      twinkleSpeed: 0.012 + Math.random() * 0.02,
      twinklePhase: Math.random() * Math.PI * 2,
      paletteIndex: idx % DARK_PALETTE.length,
    };
  });
}

export function StarfieldBackground({ theme = 'dark' }) {
  const canvasRef = useRef(null);
  const themeRef = useRef(theme);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let stars = createStars(width, height);
    let rafId = 0;

    const pointer = {
      x: width / 2,
      y: height / 2,
      active: false,
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = createStars(width, height);
    };

    const handlePointerMove = (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const handlePointerLeave = () => {
      pointer.active = false;
    };

    resize();

    const attractRadius = 230;

    const drawFrame = () => {
      const currentTheme = themeRef.current;
      const palette = currentTheme === 'light' ? LIGHT_PALETTE : DARK_PALETTE;
      const lineColor = currentTheme === 'light' ? '9, 105, 218' : '88, 166, 255';

      ctx.clearRect(0, 0, width, height);

      // Subtle soft cursor glow in space
      if (pointer.active) {
        const glow = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          attractRadius * 0.9,
        );
        const glowAlpha = currentTheme === 'light' ? 0.08 : 0.12;
        glow.addColorStop(0, `rgba(${lineColor}, ${glowAlpha})`);
        glow.addColorStop(1, `rgba(${lineColor}, 0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, attractRadius * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const star of stars) {
        if (!reducedMotion) {
          star.twinklePhase += star.twinkleSpeed;

          if (pointer.active) {
            const dx = pointer.x - star.x;
            const dy = pointer.y - star.y;
            const distSq = dx * dx + dy * dy;

            if (distSq > 25 && distSq < attractRadius * attractRadius) {
              const dist = Math.sqrt(distSq);
              const pull = (1 - dist / attractRadius) * 0.14;
              star.vx += (dx / dist) * pull;
              star.vy += (dy / dist) * pull;
            }
          }

          // Relax back toward natural ambient drift so stars keep flowing smoothly
          star.vx = star.vx * 0.96 + star.baseVx * 0.04;
          star.vy = star.vy * 0.96 + star.baseVy * 0.04;

          const speed = Math.hypot(star.vx, star.vy);
          if (speed > 2.4) {
            star.vx = (star.vx / speed) * 2.4;
            star.vy = (star.vy / speed) * 2.4;
          }

          star.x += star.vx;
          star.y += star.vy;

          if (star.x < -10) star.x = width + 10;
          if (star.x > width + 10) star.x = -10;
          if (star.y < -10) star.y = height + 10;
          if (star.y > height + 10) star.y = -10;
        }

        const twinkle = 0.72 + 0.28 * Math.sin(star.twinklePhase);
        const finalAlpha = Math.min(1, star.alpha * twinkle);

        // Draw faint constellation tether to cursor when nearby
        if (pointer.active) {
          const dx = pointer.x - star.x;
          const dy = pointer.y - star.y;
          const dist = Math.hypot(dx, dy);
          if (dist < attractRadius * 0.72) {
            const linkOpacity =
              (1 - dist / (attractRadius * 0.72)) *
              (currentTheme === 'light' ? 0.22 : 0.28);
            ctx.strokeStyle = `rgba(${lineColor}, ${linkOpacity.toFixed(3)})`;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(star.x, star.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }

        // Star core
        const starColor = palette[star.paletteIndex];
        ctx.fillStyle = `rgba(${starColor}, ${finalAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
    };
  }, []);

  return <canvas ref={canvasRef} className="starfield-canvas" aria-hidden="true" />;
}
