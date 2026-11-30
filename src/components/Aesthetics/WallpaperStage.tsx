import { useEffect, useRef } from 'react';
import type { AmbientEffectId, WallpaperId } from '../../types/models';
import './WallpaperStage.css';

export const CUSTOM_WALLPAPER_STORAGE_KEY = 'apex_custom_wallpaper_v1';

interface WallpaperStageProps {
  wallpaper: WallpaperId;
  dim: number;
  ambientEffect: AmbientEffectId;
  customWallpaperUrl: string | null;
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  vx: number;
  vy: number;
  alpha: number;
}

export function WallpaperStage({
  wallpaper,
  dim,
  ambientEffect,
  customWallpaperUrl,
}: WallpaperStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const showRain = ambientEffect === 'rain';
  const showCustomPhoto = wallpaper === 'custom' && Boolean(customWallpaperUrl);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !showRain) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const drops: RainDrop[] = Array.from({ length: 80 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      len: Math.random() * 10 + 10,
      vx: -0.75,
      vy: Math.random() * 7 + 9.5,
      alpha: Math.random() * 0.35 + 0.14,
    }));

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      for (const d of drops) {
        d.x += d.vx;
        d.y += d.vy;

        if (d.y > height + 20) {
          d.y = -15;
          d.x = Math.random() * width;
        }
        if (d.x < -15) {
          d.x = width + 10;
        }

        ctx.strokeStyle = `rgba(215, 228, 255, ${d.alpha})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - 1.8, d.y + d.len);
        ctx.stroke();
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, [showRain]);

  return (
    <div className="wallpaper-stage" aria-hidden="true">
      {showCustomPhoto && (
        <>
          <div
            className="wallpaper-custom-img"
            style={{ backgroundImage: `url("${customWallpaperUrl}")` }}
          />
          <div
            className="wallpaper-scrim"
            style={{
              background: `
                radial-gradient(120% 100% at 50% 42%, rgba(4, 4, 10, ${Math.max(0.1, dim - 0.2)}) 15%, rgba(3, 3, 8, ${Math.min(0.92, dim + 0.24)}) 100%),
                linear-gradient(180deg, rgba(5, 5, 12, ${dim}) 0%, rgba(4, 4, 10, ${Math.min(0.92, dim + 0.2)}) 100%)
              `,
            }}
          />
        </>
      )}

      {showRain && <canvas ref={canvasRef} className="wallpaper-canvas" />}
    </div>
  );
}
