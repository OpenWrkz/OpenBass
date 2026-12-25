import { ArrowSquareOut, ArrowsClockwise, CheckCircle } from "@phosphor-icons/react";
import { motion } from "framer-motion";
import { openEnginePage, type Snapshot } from "../api";
import { EASE, PageHeader } from "../components/ui";

interface Props {
  snapshot: Snapshot;
  onCheck: () => void;
  onDisconnect: () => void;
}

const STEPS = [
  {
    title: "Install Equalizer APO",
    text: "A free, open-source audio engine for Windows. OpenBass controls it; it does the actual sound processing.",
  },
  {
    title: "Tick your speakers and headphones",
    text: "The installer opens a list of playback devices. Bass only changes on the ones you tick.",
  },
  {
    title: "Restart your PC",
    text: "Windows loads the engine when it starts. Then open OpenBass and switch the boost on.",
  },
];

export default function SetupPage({ snapshot, onCheck, onDisconnect }: Props) {
  const { engine_installed: installed, engine_connected: connected } = snapshot;

  return (
    <div className="space-y-8">
      <PageHeader
        title="setup"
        action={
          <div className="flex gap-2">
            <button type="button" onClick={onCheck} className="ed-btn-secondary">
              <ArrowsClockwise size={14} />
              Check again
            </button>
            {!installed && (
              <motion.button whileTap={{ scale: 0.96 }} onClick={openEnginePage} className="ed-btn-primary">
                Get Equalizer APO
                <ArrowSquareOut size={14} />
              </motion.button>
            )}
          </div>
        }
      >
        {installed ? "Equalizer APO is installed." : "Three steps, once per PC."}
      </PageHeader>

      {installed ? (
        <div className="divide-y border-b" style={{ borderColor: "var(--ed-grid)" }}>
          <Row title="Engine" text="Equalizer APO is installed on this PC.">
            <Status good>Installed</Status>
          </Row>
          <Row
            title="Connection"
            text={
              connected
                ? "OpenBass is included in your Equalizer APO setup. Your own settings there are kept."
                : "OpenBass connects by itself when you switch the boost on."
            }
          >
            <Status good={connected}>{connected ? "Connected" : "Not connected"}</Status>
          </Row>
          <Row
            title="No difference in sound?"
            text="Open Equalizer APO's Device Selector, tick the speakers or headphones you use, and restart your PC."
          />
          <Row
            title="Remove OpenBass from Equalizer APO"
            text="Your sound goes back to how it was. Do this before uninstalling OpenBass, because the boost stays on after the app closes."
          >
            <button type="button" onClick={onDisconnect} disabled={!connected} className="ed-btn-secondary">
              Disconnect
            </button>
          </Row>
        </div>
      ) : (
        <ol className="divide-y border-b" style={{ borderColor: "var(--ed-grid)" }}>
          {STEPS.map((step, i) => (
            <motion.li
              key={step.title}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05, duration: 0.3, ease: EASE }}
              className="grid grid-cols-[56px_1fr] items-baseline py-6"
              style={{ borderColor: "var(--ed-grid)" }}
            >
              <span className="font-display text-3xl font-bold" style={{ color: "var(--ed-accent)" }}>
                {i + 1}
              </span>
              <span>
                <span className="block text-base font-semibold">{step.title}</span>
                <span className="mt-1 block max-w-[60ch] text-sm leading-relaxed" style={{ color: "var(--ed-sub)" }}>
                  {step.text}
                </span>
              </span>
            </motion.li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Row({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-8 py-5" style={{ borderColor: "var(--ed-grid)" }}>
      <div>
        <div className="text-sm font-semibold">{title}</div>
        <div className="mt-1 max-w-[62ch] text-xs leading-relaxed" style={{ color: "var(--ed-sub)" }}>
          {text}
        </div>
      </div>
      {children}
    </div>
  );
}

function Status({ good, children }: { good: boolean; children: React.ReactNode }) {
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium"
      style={{
        backgroundColor: good ? "var(--ed-ok-soft)" : "var(--ed-chip)",
        color: good ? "var(--ed-ok)" : "var(--ed-sub)",
      }}
    >
      {good && <CheckCircle size={14} weight="fill" />}
      {children}
    </span>
  );
}
