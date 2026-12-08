import { loadSettings } from "./settings";

export function applyTheme(themeOverride?: "dark" | "light" | "system") {
  if (typeof window === "undefined") return;

  const theme = themeOverride || loadSettings().theme || "dark";
  const root = document.documentElement;

  root.classList.remove("dark", "light");

  if (theme === "system") {
    const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    root.classList.add(systemPrefersDark ? "dark" : "light");
  } else {
    root.classList.add(theme);
  }
}

// Hook into system color scheme changes if theme is set to 'system'
if (typeof window !== "undefined") {
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    const current = loadSettings().theme;
    if (current === "system") {
      applyTheme("system");
    }
  });
}
