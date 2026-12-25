import { useCallback, useEffect, useRef, useState } from "react";
import { applySettings, disconnectEngine, getSnapshot, type Settings, type Snapshot } from "./api";

/**
 * Holds the current settings and sends changes to the audio engine.
 *
 * The UI updates at once. While a slider is moving only the newest value is
 * sent, one request at a time, so the engine always ends on the final value.
 */
export function useBass() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const wanted = useRef<Settings | null>(null);
  const sending = useRef(false);

  const refresh = useCallback(async () => {
    if (sending.current) return;
    try {
      const next = await getSnapshot();
      if (sending.current) return;
      wanted.current = next.settings;
      setSnapshot(next);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  const send = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      let sent: Settings | null = null;
      while (wanted.current && wanted.current !== sent) {
        sent = wanted.current;
        const next = await applySettings(sent);
        if (wanted.current === sent) {
          sent = wanted.current = next.settings;
          setSnapshot(next);
        } else {
          setSnapshot({ ...next, settings: wanted.current });
        }
      }
      setError(null);
    } catch (e) {
      setError(String(e));
      // Go back to what the engine is really doing.
      const actual = await getSnapshot().catch(() => null);
      if (actual) {
        wanted.current = actual.settings;
        setSnapshot(actual);
      }
    } finally {
      sending.current = false;
    }
  }, []);

  const update = useCallback(
    (change: Partial<Settings>) => {
      if (!wanted.current) return;
      const settings = { ...wanted.current, ...change };
      wanted.current = settings;
      setSnapshot((s) => s && { ...s, settings });
      void send();
    },
    [send]
  );

  const disconnect = useCallback(async () => {
    try {
      const next = await disconnectEngine();
      wanted.current = next.settings;
      setSnapshot(next);
      setError(null);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    void refresh();
    // Notice when Equalizer APO gets installed or removed in the meantime.
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  return { snapshot, error, update, refresh, disconnect, clearError: () => setError(null) };
}
