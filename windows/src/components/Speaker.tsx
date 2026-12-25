import { useRef } from "react";
import { useMeterFrame } from "../meters";

interface Props {
  /** The boost is on. */
  on: boolean;
  earbreak: boolean;
  className?: string;
}

const TICKS = 60;

/** A flat speaker whose cone moves with the bass Windows is really playing. */
export default function Speaker({ on, earbreak, className }: Props) {
  const cone = useRef<SVGGElement>(null);
  const cap = useRef<SVGCircleElement>(null);
  const ticks = useRef<SVGGElement>(null);
  const reduced = useRef(window.matchMedia("(prefers-reduced-motion: reduce)"));

  useMeterFrame((m) => {
    const push = reduced.current.matches ? 0 : Math.min(1, m.bass_level * 1.6);
    cone.current?.setAttribute("transform", `translate(200 200) scale(${1 + push * 0.075})`);
    cap.current?.setAttribute("r", String(38 + push * 7));
    const lit = Math.min(1, m.bass_level * 1.6) * TICKS;
    ticks.current?.childNodes.forEach((node, i) => {
      (node as SVGElement).style.opacity = i < lit ? "1" : "0.16";
    });
  });

  const accent = earbreak && on ? "var(--ed-danger)" : on ? "var(--ed-accent)" : "var(--ed-faint)";

  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden="true">
      <g ref={ticks} style={{ stroke: accent, transition: "stroke 260ms" }} strokeWidth={2.5}>
        {Array.from({ length: TICKS }, (_, i) => (
          <line
            key={i}
            x1={200}
            y1={14}
            x2={200}
            y2={26}
            strokeLinecap="round"
            transform={`rotate(${(i / TICKS) * 360} 200 200)`}
          />
        ))}
      </g>
      <circle cx={200} cy={200} r={164} fill="var(--ed-surface)" stroke="var(--ed-surface-border)" />
      <g ref={cone} transform="translate(200 200)">
        <circle r={138} fill="none" stroke="var(--ed-surface-border)" strokeWidth={12} />
        <circle r={122} fill="var(--ed-bg)" stroke="var(--ed-surface-border)" />
        {[104, 86, 68].map((r) => (
          <circle key={r} r={r} fill="none" stroke="var(--ed-grid)" />
        ))}
        <circle ref={cap} r={38} style={{ fill: accent, transition: "fill 260ms" }} />
      </g>
    </svg>
  );
}
