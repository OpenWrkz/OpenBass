import React, { useEffect, useRef } from 'react';

interface Props {
  isEnabled: boolean;
  level: number;       // 0–10 or 15 (Earbreak)
  isEarbreak: boolean;
  bassEnergy: number;  // 0–1
  size?: number;
  onClick?: () => void;
  interactive?: boolean;
}

export const SubwooferVisualizer: React.FC<Props> = ({
  isEnabled,
  level,
  isEarbreak,
  bassEnergy,
  size = 300,
  onClick,
  interactive = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef    = useRef<number>(0);
  const phaseRef  = useRef(0);
  const wavesRef  = useRef<Array<{ r: number; a: number }>>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let last = performance.now();

    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      const dpr = window.devicePixelRatio || 1;
      const w = size * dpr;
      const h = size * dpr;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.resetTransform();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const R  = size * 0.43;

      // Normalized level factor (0.0 to 1.0)
      const normalizedLevel = level > 10 ? 1.0 : level / 10;
      const drive = isEnabled
        ? (isEarbreak ? 0.95 : Math.max(0.08, bassEnergy * 0.7 + normalizedLevel * 0.3))
        : 0.04;

      const speed = isEarbreak ? 22 : 6 + normalizedLevel * 8;
      phaseRef.current += speed * dt;
      const exc = drive * (0.4 + 0.6 * Math.sin(phaseRef.current));

      // Spawn wave rings
      if (isEnabled && drive > 0.25 && Math.random() < (isEarbreak ? 0.35 : 0.14)) {
        wavesRef.current.push({ r: R * 0.65, a: isEarbreak ? 0.8 : 0.5 });
      }
      wavesRef.current = wavesRef.current.filter(w => w.a > 0);

      // Draw ambient glow
      const grd = ctx.createRadialGradient(cx, cy, R * 0.3, cx, cy, R * 1.3);
      if (isEarbreak && isEnabled) {
        grd.addColorStop(0, `rgba(255,59,48,${0.25 * drive})`);
        grd.addColorStop(1, 'transparent');
      } else if (isEnabled) {
        grd.addColorStop(0, `rgba(0,207,255,${0.2 * drive})`);
        grd.addColorStop(1, 'transparent');
      }
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(cx, cy, R * 1.3, 0, Math.PI * 2); ctx.fill();

      ctx.save();

      // Shockwave rings
      for (let i = wavesRef.current.length - 1; i >= 0; i--) {
        const wv = wavesRef.current[i];
        wv.r += R * 1.2 * dt;
        wv.a -= 1.6 * dt;
        if (wv.r > R * 1.35 || wv.a <= 0) { wavesRef.current.splice(i, 1); continue; }
        ctx.beginPath();
        ctx.arc(cx, cy, wv.r, 0, Math.PI * 2);
        ctx.strokeStyle = isEarbreak ? `rgba(255,59,48,${wv.a})` : `rgba(0,207,255,${wv.a * 0.6})`;
        ctx.lineWidth = isEarbreak ? 2.5 : 1.5;
        ctx.shadowColor = isEarbreak ? '#FF3B30' : '#00CFFF';
        ctx.shadowBlur = 12;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      // Outer bezel
      const bezelGrd = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      bezelGrd.addColorStop(0, '#1E2030');
      bezelGrd.addColorStop(1, '#0A0C12');
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fillStyle = bezelGrd;
      ctx.fill();
      ctx.strokeStyle = isEarbreak && isEnabled ? 'rgba(255,59,48,0.5)' : isEnabled ? 'rgba(0,207,255,0.3)' : 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Mounting bolts
      for (let b = 0; b < 6; b++) {
        const a = (b / 6) * Math.PI * 2;
        const bx = cx + Math.cos(a) * (R - 9);
        const by = cy + Math.sin(a) * (R - 9);
        ctx.beginPath(); ctx.arc(bx, by, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = '#2A2D3E'; ctx.fill();
      }

      // Rubber surround
      const sR = R * 0.875;
      const sW = 13 + exc * 5;
      const surGrd = ctx.createRadialGradient(cx, cy, sR - sW, cx, cy, sR);
      surGrd.addColorStop(0, '#0D0F18');
      surGrd.addColorStop(0.5, '#1A1D28');
      surGrd.addColorStop(1, '#0A0C12');
      ctx.beginPath(); ctx.arc(cx, cy, sR, 0, Math.PI * 2);
      ctx.fillStyle = surGrd; ctx.fill();

      // Cone
      const cR = sR - sW + exc * 9;
      const coneGrd = ctx.createRadialGradient(cx, cy - cR * 0.18, cR * 0.08, cx, cy, cR);
      if (isEarbreak && isEnabled) {
        coneGrd.addColorStop(0, '#3D0A0C');
        coneGrd.addColorStop(0.65, '#1A0506');
        coneGrd.addColorStop(1, '#0C0203');
      } else {
        coneGrd.addColorStop(0, '#22253A');
        coneGrd.addColorStop(0.55, '#13151E');
        coneGrd.addColorStop(1, '#09090F');
      }
      ctx.beginPath(); ctx.arc(cx, cy, cR, 0, Math.PI * 2);
      ctx.fillStyle = coneGrd; ctx.fill();

      // Cone ribs
      ctx.shadowBlur = 0;
      ctx.strokeStyle = isEarbreak && isEnabled
        ? `rgba(255,59,48,${0.12 + exc * 0.18})`
        : `rgba(0,207,255,${0.08 + exc * 0.12})`;
      ctx.lineWidth = 0.8;
      for (let r = 1; r <= 4; r++) {
        ctx.beginPath();
        ctx.arc(cx, cy, cR * (0.27 + r * 0.16), 0, Math.PI * 2);
        ctx.stroke();
      }

      // Dust cap
      const capR = cR * 0.36 + exc * 3.5;
      const capGrd = ctx.createRadialGradient(cx - capR * 0.3, cy - capR * 0.3, 0, cx, cy, capR);
      if (isEarbreak && isEnabled) {
        capGrd.addColorStop(0, '#FF453A');
        capGrd.addColorStop(0.4, '#7A0D0D');
        capGrd.addColorStop(1, '#220304');
      } else {
        capGrd.addColorStop(0, '#363A56');
        capGrd.addColorStop(0.5, '#1C1E2C');
        capGrd.addColorStop(1, '#0C0D14');
      }
      ctx.beginPath(); ctx.arc(cx, cy, capR, 0, Math.PI * 2);
      ctx.fillStyle = capGrd; ctx.fill();
      ctx.strokeStyle = isEarbreak && isEnabled ? 'rgba(255,59,48,0.5)' : isEnabled ? 'rgba(0,207,255,0.25)' : 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Specular glint on cap
      ctx.beginPath();
      ctx.ellipse(cx - capR * 0.22, cy - capR * 0.28, capR * 0.4, capR * 0.18, -Math.PI / 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fill();

      ctx.restore();

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isEnabled, level, isEarbreak, bassEnergy, size]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: size,
        height: size,
        cursor: interactive ? 'pointer' : 'default',
      }}
      onClick={interactive ? onClick : undefined}
      title={interactive ? (isEnabled ? 'Click to bypass DSP' : 'Click to enable DSP') : undefined}
    />
  );
};
