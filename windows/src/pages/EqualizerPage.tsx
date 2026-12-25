import { ArrowCounterClockwise } from "@phosphor-icons/react";
import { motion } from "framer-motion";
import { useRef } from "react";
import { EQ_LABELS, EQ_LIMIT_DB, type Settings, type Snapshot } from "../api";
import { EASE, PageHeader, signed } from "../components/ui";

const PRESETS: { name: string; bands: number[] }[] = [
  { name: "Flat", bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { name: "Bass head", bands: [8, 7, 5, 2, 0, -1, 0, 1, 2, 3] },
  { name: "Club", bands: [6, 5, 3, 0, -2, 0, 1, 3, 4, 5] },
  { name: "Vocal", bands: [-3, -2, 0, 2, 4, 5, 4, 2, 1, 0] },
  { name: "Warm", bands: [5, 4, 3, 2, 1, 0, -1, 0, 1, 1] },
];

const W = 1000;
const H = 240;
const RANGE = 30;
const yFor = (db: number) => H / 2 - (Math.max(-RANGE, Math.min(RANGE, db)) / RANGE) * (H / 2 - 10);
const xForHz = (hz: number) => (Math.log(hz / 20) / Math.log(1000)) * W;

interface Props {
  snapshot: Snapshot;
  update: (change: Partial<Settings>) => void;
}

export default function EqualizerPage({ snapshot, update }: Props) {
  const { settings, curve } = snapshot;
  const { bands, enabled } = settings;
  const active = PRESETS.find((p) => p.bands.every((v, i) => v === bands[i]));
  const setBand = (i: number, db: number) =>
    update({ bands: bands.map((v, j) => (j === i ? db : v)) });

  const line = curve
    .map((db, i) => `${i ? "L" : "M"}${((i / (curve.length - 1)) * W).toFixed(1)} ${yFor(db).toFixed(1)}`)
    .join(" ");
  const tone = !enabled ? "var(--ed-faint)" : settings.earbreak ? "var(--ed-danger)" : "var(--ed-accent)";

  return (
    <div className="space-y-8">
      <PageHeader
        title="equalizer"
        action={
          <button
            type="button"
            onClick={() => update({ bands: PRESETS[0].bands })}
            disabled={active?.name === "Flat"}
            className="ed-btn-secondary"
          >
            <ArrowCounterClockwise size={14} />
            Reset
          </button>
        }
      >
        The curve shows your bass boost and equalizer together
        {enabled ? "." : ". Switch the boost on to hear it."}
      </PageHeader>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Presets">
        {PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            aria-pressed={p === active}
            onClick={() => update({ bands: p.bands })}
            className="relative cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold"
            style={{ color: p === active ? "var(--ed-bg)" : "var(--ed-sub)" }}
          >
            {p === active && (
              <motion.span
                layoutId="preset-pill"
                transition={{ duration: 0.28, ease: EASE }}
                className="absolute inset-0 rounded-full"
                style={{ backgroundColor: "var(--ed-text)" }}
              />
            )}
            <span className="relative">{p.name}</span>
          </button>
        ))}
      </div>

      <svg viewBox={`0 0 ${W + 48} ${H}`} className="w-full" role="img" aria-label="Frequency response">
        {[-24, -12, 0, 12, 24].map((db) => (
          <g key={db}>
            <line x1={0} x2={W} y1={yFor(db)} y2={yFor(db)} stroke="var(--ed-grid)" strokeWidth={db ? 1 : 2} />
          </g>
        ))}
        {([[50, "50 Hz"], [200, "200 Hz"], [1000, "1 kHz"], [5000, "5 kHz"]] as const).map(([hz, label]) => (
          <text key={hz} x={xForHz(hz)} y={H - 2} textAnchor="middle" className="font-mono-data" fontSize={11} fill="var(--ed-faint)">
            {label}
          </text>
        ))}
        <motion.path
          initial={false}
          animate={{ d: `${line} L${W} ${H / 2} L0 ${H / 2} Z` }}
          transition={{ duration: 0.28, ease: EASE }}
          style={{ fill: tone }}
          fillOpacity={0.12}
        />
        <motion.path
          initial={false}
          animate={{ d: line }}
          transition={{ duration: 0.28, ease: EASE }}
          fill="none"
          style={{ stroke: tone }}
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
        {[-24, -12, 0, 12, 24].map((db) => (
          <text
            key={db}
            x={W + 12}
            y={yFor(db) + 4}
            className="font-mono-data"
            fontSize={11}
            fill="var(--ed-faint)"
          >
            {db === 0 ? "0 dB" : signed(db, 0)}
          </text>
        ))}
      </svg>

      <div className="grid grid-cols-10 gap-2 border-t pt-7" style={{ borderColor: "var(--ed-grid)" }}>
        {bands.map((db, i) => (
          <Fader key={EQ_LABELS[i]} label={EQ_LABELS[i]} db={db} tone={tone} onChange={(v) => setBand(i, v)} />
        ))}
      </div>
    </div>
  );
}

/** Drag anywhere on the track, use the arrow keys, or double-click for zero. */
function Fader({
  label,
  db,
  tone,
  onChange,
}: {
  label: string;
  db: number;
  tone: string;
  onChange: (db: number) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const clamp = (v: number) => Math.max(-EQ_LIMIT_DB, Math.min(EQ_LIMIT_DB, v));

  const fromPointer = (e: React.PointerEvent) => {
    const box = track.current!.getBoundingClientRect();
    const ratio = 1 - (e.clientY - box.top) / box.height;
    const next = clamp(Math.round((ratio * 2 - 1) * EQ_LIMIT_DB * 2) / 2);
    if (next !== db) onChange(next);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = { ArrowUp: 0.5, ArrowRight: 0.5, ArrowDown: -0.5, ArrowLeft: -0.5, PageUp: 3, PageDown: -3 }[e.key];
    const next = e.key === "Home" ? -EQ_LIMIT_DB : e.key === "End" ? EQ_LIMIT_DB : step && clamp(db + step);
    if (next === undefined) return;
    e.preventDefault();
    onChange(next);
  };

  const top = 50 - (db / EQ_LIMIT_DB) * 50;
  return (
    <div className="flex flex-col items-center gap-3">
      <span className="font-mono-data text-xs" style={{ color: db ? "var(--ed-text)" : "var(--ed-faint)" }}>
        {signed(db)}
      </span>
      <div
        role="slider"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label={`${label} hertz`}
        aria-valuemin={-EQ_LIMIT_DB}
        aria-valuemax={EQ_LIMIT_DB}
        aria-valuenow={db}
        aria-valuetext={`${signed(db)} decibels`}
        onKeyDown={onKeyDown}
        onDoubleClick={() => onChange(0)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = true;
          fromPointer(e);
        }}
        onPointerMove={(e) => dragging.current && fromPointer(e)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
        className="flex w-full max-w-12 cursor-ns-resize touch-none justify-center rounded-lg py-2.5"
      >
        <div ref={track} className="relative h-36 w-1 rounded-full" style={{ backgroundColor: "var(--ed-surface-border)" }}>
          <motion.span
            className="absolute inset-x-0 rounded-full"
            initial={false}
            animate={{ top: `${Math.min(top, 50)}%`, height: `${Math.abs(top - 50)}%` }}
            transition={{ duration: 0.18, ease: EASE }}
            style={{ backgroundColor: tone }}
          />
          <motion.span
            className="absolute left-1/2 h-5 w-5 rounded-full"
            initial={false}
            animate={{ top: `${top}%` }}
            transition={{ duration: 0.18, ease: EASE }}
            style={{
              x: "-50%",
              y: "-50%",
              backgroundColor: "var(--ed-text)",
              border: "3px solid var(--ed-bg)",
              boxShadow: "0 0 0 1px var(--ed-surface-border)",
            }}
          />
        </div>
      </div>
      <span className="text-[11px] font-medium" style={{ color: "var(--ed-sub)" }}>
        {label}
      </span>
    </div>
  );
}
