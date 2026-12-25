import { Moon, Sun, Warning, X } from "@phosphor-icons/react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { useState } from "react";
import { EASE } from "./components/ui";
import BassPage from "./pages/BassPage";
import EqualizerPage from "./pages/EqualizerPage";
import MetersPage from "./pages/MetersPage";
import SetupPage from "./pages/SetupPage";
import { useBass } from "./useBass";

const TABS = ["bass", "equalizer", "meters", "setup"] as const;
type Tab = (typeof TABS)[number];
type Theme = "dark" | "light";

export default function App() {
  const { snapshot, error, update, refresh, disconnect, clearError } = useBass();
  const [tab, setTab] = useState<Tab>("bass");
  const [theme, setTheme] = useState<Theme>(
    document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark"
  );

  const toggleTheme = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("openbass-theme", next);
    } catch {
      // The theme just won't be remembered.
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <header className="fixed inset-x-0 top-5 z-50 flex justify-center px-4">
        <div className="ed-header-pill flex items-center gap-5 rounded-full py-1.5 pl-5 pr-2">
          <span className="font-display text-sm font-bold">openbass</span>
          <nav aria-label="Main" className="flex gap-0.5">
            {TABS.map((id) => (
              <button
                key={id}
                type="button"
                aria-current={tab === id ? "page" : undefined}
                onClick={() => setTab(id)}
                className={`relative cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold ${
                  tab === id ? "ed-nav-active" : ""
                }`}
                style={{ color: tab === id ? "var(--ed-text)" : "var(--ed-sub)" }}
              >
                {tab === id && (
                  <motion.span
                    layoutId="nav-pill"
                    transition={{ duration: 0.28, ease: EASE }}
                    className="absolute inset-0 rounded-full border"
                    style={{ backgroundColor: "var(--ed-chip)", borderColor: "var(--ed-surface-border)" }}
                  />
                )}
                <span className="relative">{id}</span>
              </button>
            ))}
          </nav>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            className="ed-btn-ghost !p-2"
          >
            {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1080px] px-8 pb-12 pt-28">
        <AnimatePresence initial={false}>
          {error && (
            <motion.div
              role="alert"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div
                className="mb-6 flex items-start gap-2.5 rounded-lg px-4 py-3 text-xs"
                style={{ backgroundColor: "var(--ed-danger-soft)", color: "var(--ed-danger)" }}
              >
                <Warning size={15} className="mt-0.5 shrink-0" />
                <span className="flex-1 leading-relaxed">{error}</span>
                <button type="button" aria-label="Dismiss" onClick={clearError} className="cursor-pointer p-0.5">
                  <X size={14} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {snapshot && (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE }}
            >
              {tab === "bass" && (
                <BassPage snapshot={snapshot} update={update} onSetup={() => setTab("setup")} />
              )}
              {tab === "equalizer" && <EqualizerPage snapshot={snapshot} update={update} />}
              {tab === "meters" && <MetersPage />}
              {tab === "setup" && (
                <SetupPage snapshot={snapshot} onCheck={refresh} onDisconnect={disconnect} />
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>
    </MotionConfig>
  );
}
