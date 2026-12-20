import { useCallback, useEffect, useState } from "react";

export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

const STORAGE_KEY = "navia.theme.v1";

function isThemePreference(value: unknown): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

export function readStoredThemePreference(): ThemePreference {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return isThemePreference(raw) ? raw : "light";
  } catch {
    return "light";
  }
}

export function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference === "dark") return "dark";
  if (preference === "light") return "light";
  try {
    return typeof window !== "undefined"
      && typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  } catch {
    return "light";
  }
}

export function applyThemeToDocument(preference: ThemePreference): ResolvedTheme {
  const resolved = resolveTheme(preference);
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-theme", resolved);
    document.documentElement.setAttribute("data-theme-pref", preference);
  }
  return resolved;
}

export function persistThemePreference(preference: ThemePreference): void {
  try {
    localStorage.setItem(STORAGE_KEY, preference);
  } catch { /* ignore storage errors */ }
  try {
    if (typeof chrome !== "undefined" && chrome.storage?.local?.set) {
      void chrome.storage.local.set({ [STORAGE_KEY]: preference });
    }
  } catch { /* ignore in non-extension tests */ }
}

export function useThemePreference(): {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  setPreference: (next: ThemePreference) => void;
  cyclePreference: () => void;
} {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => {
    const initial = readStoredThemePreference();
    applyThemeToDocument(initial);
    return initial;
  });
  const [resolved, setResolved] = useState<ResolvedTheme>(() => resolveTheme(preference));

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    setResolved(applyThemeToDocument(next));
    persistThemePreference(next);
  }, []);

  const cyclePreference = useCallback(() => {
    const order: ThemePreference[] = ["light", "dark", "system"];
    const next = order[(order.indexOf(preference) + 1) % order.length];
    setPreference(next);
  }, [preference, setPreference]);

  useEffect(() => {
    setResolved(applyThemeToDocument(preference));
  }, [preference]);

  useEffect(() => {
    // Sync from chrome.storage.local when available (e.g. changed in another extension page)
    let cancelled = false;
    try {
      if (typeof chrome !== "undefined" && chrome.storage?.local?.get) {
        chrome.storage.local.get([STORAGE_KEY], (result) => {
          if (cancelled) return;
          const stored = result?.[STORAGE_KEY];
          if (isThemePreference(stored)) {
            setPreferenceState(stored);
            setResolved(applyThemeToDocument(stored));
          }
        });
      }
    } catch { /* ignore in jsdom */ }

    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      const next = isThemePreference(event.newValue) ? event.newValue : "light";
      setPreferenceState(next);
      setResolved(applyThemeToDocument(next));
    };
    window.addEventListener("storage", onStorage);

    let mediaQuery: MediaQueryList | null = null;
    const onSystemChange = () => {
      if (readStoredThemePreference() === "system") {
        setResolved(applyThemeToDocument("system"));
      }
    };
    try {
      if (typeof window.matchMedia === "function") {
        mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
        mediaQuery.addEventListener?.("change", onSystemChange);
      }
    } catch { /* ignore */ }

    const onChromeStorageChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== "local" || !changes[STORAGE_KEY]) return;
      const next = changes[STORAGE_KEY].newValue;
      if (isThemePreference(next)) {
        setPreferenceState(next);
        setResolved(applyThemeToDocument(next));
      }
    };
    try {
      chrome?.storage?.onChanged?.addListener?.(onChromeStorageChange);
    } catch { /* ignore */ }

    return () => {
      cancelled = true;
      window.removeEventListener("storage", onStorage);
      mediaQuery?.removeEventListener?.("change", onSystemChange);
      try {
        chrome?.storage?.onChanged?.removeListener?.(onChromeStorageChange);
      } catch { /* ignore */ }
    };
  }, []);

  return { preference, resolved, setPreference, cyclePreference };
}

const LABELS: Record<ThemePreference, string> = {
  light: "浅色",
  dark: "深色",
  system: "系统",
};

const ICONS: Record<ThemePreference, string> = {
  light: "☀",
  dark: "☾",
  system: "◐",
};

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { preference, setPreference, cyclePreference } = useThemePreference();
  if (compact) {
    return (
      <button
        type="button"
        className="nv-theme-toggle-compact"
        data-testid="navia-theme-toggle"
        data-theme-pref={preference}
        onClick={cyclePreference}
        title={`当前主题：${LABELS[preference]}（点击切换浅色 / 深色 / 跟随系统）`}
        aria-label={`切换主题，当前为${LABELS[preference]}`}
      >
        <span aria-hidden="true">{ICONS[preference]}</span>
      </button>
    );
  }
  return (
    <div className="nv-theme-toggle" role="radiogroup" aria-label="界面主题切换" data-testid="navia-theme-toggle" data-theme-pref={preference}>
      {(["light", "dark", "system"] as const).map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={preference === option}
          className={preference === option ? "active" : ""}
          onClick={() => setPreference(option)}
        >
          {LABELS[option]}
        </button>
      ))}
    </div>
  );
}
