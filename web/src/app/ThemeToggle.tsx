"use client";

import { useSyncExternalStore } from "react";

import { THEME_KEY, THEME_LABEL, nextTheme, parseTheme, type Theme } from "@/lib/theme";

const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

function read(): Theme {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return "system";
  }
}

function apply(t: Theme) {
  try {
    if (t === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, t);
  } catch {
    // 저장이 막힌 브라우저에서도 이번 화면에는 적용해요.
  }
  if (t === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  listeners.forEach((l) => l());
}

/** 글꼴에 따라 기호가 빠지지 않게 작은 SVG 로 그려요. */
function Icon({ theme }: { theme: Theme }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5">
      {theme === "system" && (
        <>
          <circle cx="8" cy="8" r="6" />
          <path d="M8 2a6 6 0 0 1 0 12z" fill="currentColor" />
        </>
      )}
      {theme === "light" && (
        <>
          <circle cx="8" cy="8" r="3" />
          <path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6 13 13M3 13l1.4-1.4M11.6 4.4 13 3" />
        </>
      )}
      {theme === "dark" && <path d="M13 9.5A5.5 5.5 0 1 1 6.5 3a4.5 4.5 0 0 0 6.5 6.5z" fill="currentColor" />}
    </svg>
  );
}

/** 메뉴 오른쪽 테마 버튼. 누를 때마다 시스템 → 밝게 → 어둡게. */
export default function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, read, () => "system" as Theme);
  const next = nextTheme(theme);
  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={() => apply(next)}
      aria-label={`테마: ${THEME_LABEL[theme]}. 누르면 ${THEME_LABEL[next]}`}
      title={`테마: ${THEME_LABEL[theme]}`}
    >
      <Icon theme={theme} />
      <span className="theme-label">{THEME_LABEL[theme]}</span>
    </button>
  );
}
