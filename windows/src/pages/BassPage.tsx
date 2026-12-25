import { ArrowsOut, Play, Stop, Warning } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import type { Settings, Snapshot } from "../api";
import Speaker from "../components/Speaker";
import { EASE, Readings, signed, Switch } from "../components/ui";
import { TestBeat } from "../testBeat";

interface Props {
  snapshot: Snapshot;
  update: (change: Partial<Settings>) => void;
  onSetup: () => void;
}

export default function BassPage({ snapshot, update, onSetup }: Props) {
  const { settings, engine_installed } = snapshot;
  const { enabled, level, earbreak } = settings;
  const [playing, setPlaying] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const beat = useRef<TestBeat | null>(null);

  useEffect(() => () => beat.current?.stop(), []);

  const toggleBeat = () => {
    beat.current ??= new TestBeat();
    if (playing) beat.current.stop();
    else beat.current.start();
    setPlaying(!playing);
  };

  const tone = earbreak ? "var(--ed-danger)" : "var(--ed-accent)";
  const deepest = snapshot.curve[0] ?? 0;
  const status = !engine_installed
    ? "Needs Equalizer APO"
    : enabled
      ? earbreak
        ? "Earbreak is on"
        : "Boost is on"
      : "Boost is off";

  return (
    <div className="space-y-10">
      <div className="grid items-center gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16">
        <div className="relative mx-auto w-full max-w-[400px]">
          <Speaker on={enabled} earbreak={earbreak} className="w-full" />
          <button
            type="button"
            aria-label="Full-screen speaker"
            onClick={() => setFullscreen(true)}
            className="ed-btn-ghost absolute bottom-0 right-0 !p-2"
          >
            <ArrowsOut size={16} />
          </button>
        </div>

        <div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium" style={{ color: enabled ? tone : "var(--ed-sub)" }}>
              {status}
            </span>
            {engine_installed ? (
              <Switch on={enabled} label="Bass boost" tone={tone} onChange={(on) => update({ enabled: on })} />
            ) : (
              <motion.button whileTap={{ scale: 0.96 }} onClick={onSetup} className="ed-btn-primary">
                Set up
              </motion.button>
            )}
          </div>

          <div className="mt-2 flex items-end gap-3" aria-hidden="true">
            <span className="font-display relative inline-flex h-[148px] items-center overflow-hidden text-[148px] font-bold leading-none">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={earbreak ? "max" : level}
                  initial={{ y: 36, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -36, opacity: 0 }}
                  transition={{ duration: 0.24, ease: EASE }}
                  className="inline-block pr-2"
                  style={{ color: enabled ? "var(--ed-text)" : "var(--ed-faint)" }}
                >
                  {earbreak ? "max" : level}
                </motion.span>
              </AnimatePresence>
            </span>
            {!earbreak && (
              <span className="font-mono-data pb-5 text-lg" style={{ color: "var(--ed-faint)" }}>
                / 10
              </span>
            )}
          </div>

          <input
            type="range"
            min={0}
            max={10}
            value={earbreak ? 10 : level}
            aria-label="Boost level"
            aria-valuetext={earbreak ? "Earbreak" : `${level} of 10`}
            onChange={(e) => update({ level: Number(e.target.value), earbreak: false })}
            className="ob-slider mt-3"
            style={
              {
                "--fill": `${(earbreak ? 10 : level) * 10}%`,
                "--fill-color": enabled ? tone : "var(--ed-faint)",
              } as React.CSSProperties
            }
          />

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
            <motion.button whileTap={{ scale: 0.96 }} onClick={toggleBeat} className="ed-btn-secondary">
              {playing ? <Stop size={13} weight="fill" /> : <Play size={13} weight="fill" />}
              {playing ? "Stop test beat" : "Play test beat"}
            </motion.button>
            <label className="flex items-center gap-3 text-xs font-medium" style={{ color: "var(--ed-sub)" }}>
              Earbreak
              <Switch
                on={earbreak}
                label="Earbreak"
                tone="var(--ed-danger)"
                disabled={!engine_installed}
                onChange={(on) => update(on ? { earbreak: true, enabled: true } : { earbreak: false })}
              />
            </label>
          </div>

          <AnimatePresence initial={false}>
            {(earbreak || level >= 8) && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.24, ease: EASE }}
                className="overflow-hidden"
              >
                <p className="flex gap-2 pt-5 text-xs leading-relaxed" style={{ color: "var(--ed-warn)" }}>
                  <Warning size={15} className="mt-0.5 shrink-0" />
                  Raise your volume slowly. Strong bass at high volume can damage your hearing and your
                  speakers.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <Readings
        items={[
          { label: "Deep bass", value: `${signed(deepest)} dB`, sub: "Lift at 20 Hz" },
          {
            label: "Headroom",
            value: `${signed(snapshot.preamp_db)} dB`,
            sub: "Overall volume drop, to prevent clipping",
          },
          {
            label: "Applies to",
            value: engine_installed ? "every app" : "nothing yet",
            sub: engine_installed
              ? "On devices set up in Equalizer APO"
              : "Install Equalizer APO to hear changes",
          },
        ]}
      />

      <AnimatePresence>
        {fullscreen && (
          <Fullscreen onClose={() => setFullscreen(false)}>
            <Speaker on={enabled} earbreak={earbreak} className="h-[min(78vh,78vw)] w-[min(78vh,78vw)]" />
          </Fullscreen>
        )}
      </AnimatePresence>
    </div>
  );
}

function Fullscreen({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <motion.button
      ref={ref}
      type="button"
      aria-label="Close full-screen speaker"
      onClick={onClose}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[60] flex cursor-pointer flex-col items-center justify-center gap-4 !outline-none"
      style={{ backgroundColor: "var(--ed-bg)" }}
    >
      <motion.span
        initial={{ scale: 0.86 }}
        animate={{ scale: 1 }}
        exit={{ scale: 0.92 }}
        transition={{ duration: 0.32, ease: EASE }}
      >
        {children}
      </motion.span>
      <span className="text-xs" style={{ color: "var(--ed-faint)" }}>
        Click or press Esc to close
      </span>
    </motion.button>
  );
}
