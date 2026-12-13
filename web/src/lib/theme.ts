/**
 * 테마 고르기. "system"이면 OS 설정을 따르고, light/dark 는 html[data-theme] 으로 고정해요.
 * 고른 값은 이 브라우저의 localStorage 에만 남아요.
 */
export type Theme = "system" | "light" | "dark";

export const THEME_KEY = "theme";
export const THEMES: Theme[] = ["system", "light", "dark"];
export const THEME_LABEL: Record<Theme, string> = { system: "시스템", light: "밝게", dark: "어둡게" };

export function parseTheme(v: string | null | undefined): Theme {
  return v === "light" || v === "dark" ? v : "system";
}

/** 버튼을 누를 때마다 시스템 → 밝게 → 어둡게 순서로 돌아요. */
export function nextTheme(t: Theme): Theme {
  return THEMES[(THEMES.indexOf(t) + 1) % THEMES.length];
}

/**
 * 첫 그림 전에 <head> 에서 돌리는 스크립트. 저장된 테마를 바로 붙여서 화면이 번쩍이지 않게 해요.
 * 문자열로 넣어야 해서 위 함수를 쓰지 않고 같은 규칙을 짧게 다시 적어요.
 */
export const THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
