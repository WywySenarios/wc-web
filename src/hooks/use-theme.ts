import * as React from "react";

import {
  parseTheme,
  resolveTheme,
  THEME_STORAGE_KEY,
  type ResolvedTheme,
  type Theme,
} from "@/lib/theme";

interface ThemeState {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
}

const SERVER_STATE: ThemeState = { theme: "system", resolvedTheme: "light" };

const listeners = new Set<() => void>();

let state: ThemeState = SERVER_STATE;
let theme: Theme = "system";
let systemPrefersDark = false;
let initialized = false;

function readStoredTheme(): Theme {
  try {
    return parseTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "system";
  }
}

function currentSystemPrefersDark(): boolean {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

function applyTheme(): void {
  const resolved = resolveTheme(theme, systemPrefersDark);
  document.documentElement.classList.toggle("dark", resolved === "dark");
}

function refresh(): void {
  state = { theme, resolvedTheme: resolveTheme(theme, systemPrefersDark) };
  for (const listener of listeners) listener();
}

function ensureInitialized(): void {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  theme = readStoredTheme();
  systemPrefersDark = currentSystemPrefersDark();

  try {
    window
      .matchMedia("(prefers-color-scheme: dark)")
      .addEventListener("change", (event) => {
        systemPrefersDark = event.matches;
        if (theme !== "system") return;
        applyTheme();
        refresh();
      });
  } catch {
    // matchMedia unavailable: stay on light when in system mode.
  }

  window.addEventListener("storage", (event) => {
    if (event.key !== THEME_STORAGE_KEY) return;
    theme = parseTheme(event.newValue);
    applyTheme();
    refresh();
  });

  applyTheme();
  state = { theme, resolvedTheme: resolveTheme(theme, systemPrefersDark) };
}

if (typeof window !== "undefined") {
  ensureInitialized();
}

function subscribe(listener: () => void): () => void {
  ensureInitialized();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ThemeState {
  return state;
}

function getServerSnapshot(): ThemeState {
  return SERVER_STATE;
}

export function setTheme(next: Theme): void {
  ensureInitialized();
  theme = next;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Storage unavailable: keep the choice for this page load only.
  }
  applyTheme();
  refresh();
}

export function useTheme(): ThemeState & { setTheme: typeof setTheme } {
  const snapshot = React.useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  return { ...snapshot, setTheme };
}
