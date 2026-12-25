import { useRef } from "react";
import { SPECTRUM_BANDS } from "../api";
import { PageHeader, Readings } from "../components/ui";
import { useMeterFrame, useMeterText } from "../meters";

const LABELS: [number, string][] = [
  [20, "20 Hz"],
  [100, "100 Hz"],
  [1000, "1 kHz"],
  [10000, "10 kHz"],
];
const position = (hz: number) => (Math.log(hz / 20) / Math.log(1000)) * 100;
/** Bands that sit below about 120 Hz. */
const BASS_BANDS = 6;

export default function MetersPage() {
  const bars = useRef<HTMLDivElement>(null);
  const now = useMeterText();

  useMeterFrame((m) => {
    bars.current?.childNodes.forEach((node, i) => {
      (node as HTMLElement).style.transform = `scaleY(${Math.max(0.008, m.spectrum[i])})`;
    });
  });

  const db = (v: number) => (now.signal ? `${v.toFixed(1).replace("-", "−")} dB` : "—");
  const stereo = now.correlation;

  return (
    <div className="space-y-8">
      <PageHeader title="meters">
        <span className="inline-flex items-center gap-2">
          <span
            className={now.signal ? "ed-live-dot" : "h-1.5 w-1.5 rounded-full"}
            style={now.signal ? undefined : { backgroundColor: "var(--ed-faint)" }}
          />
          {now.signal
            ? "Listening to what Windows is playing. Nothing is recorded."
            : "Nothing is playing. Start some music to see the meters move."}
        </span>
      </PageHeader>

      <div>
        <div
          ref={bars}
          className="grid h-72 items-end gap-1.5 border-b"
          style={{ gridTemplateColumns: `repeat(${SPECTRUM_BANDS}, 1fr)`, borderColor: "var(--ed-grid)" }}
          role="img"
          aria-label="Live spectrum from 20 hertz to 20 kilohertz"
        >
          {Array.from({ length: SPECTRUM_BANDS }, (_, i) => (
            <div
              key={i}
              className="h-full origin-bottom rounded-t-[3px]"
              style={{
                transform: "scaleY(0.008)",
                backgroundColor: i < BASS_BANDS ? "var(--ed-accent)" : "var(--ed-sub)",
                opacity: i < BASS_BANDS ? 1 : 0.55,
              }}
            />
          ))}
        </div>
        <div className="font-mono-data relative mt-2 h-4 text-[11px]" style={{ color: "var(--ed-faint)" }}>
          {LABELS.map(([hz, label]) => (
            <span key={hz} className="absolute" style={{ left: `${position(hz)}%` }}>
              {label}
            </span>
          ))}
        </div>
      </div>

      <Readings
        items={[
          { label: "Peak", value: db(now.peak_dbfs), sub: "0 dB is the loudest digital sound can go" },
          {
            label: "Bass share",
            value: now.signal ? `${Math.round(now.bass_share * 100)}%` : "—",
            sub: "Of the sound's power, below 120 Hz",
          },
          {
            label: "Stereo",
            value: stereo === null ? "—" : stereo > 0.9 ? "centred" : stereo < 0 ? "out of phase" : "wide",
            sub:
              stereo === null
                ? "How alike left and right are"
                : `Correlation ${stereo.toFixed(2).replace("-", "−")}`,
          },
        ]}
      />
    </div>
  );
}
