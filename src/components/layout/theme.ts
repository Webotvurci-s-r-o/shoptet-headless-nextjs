/** Current theme: the class on <html> (set before paint by ThemeScript), else the system preference. */
export function isDark(): boolean {
  const c = document.documentElement.classList;
  return c.contains("dark") || (!c.contains("light") && matchMedia("(prefers-color-scheme: dark)").matches);
}

/** Switches the theme at once and remembers the choice. */
export function toggleTheme(onChange?: (dark: boolean) => void): void {
  const root = document.documentElement;
  const next = !isDark();
  root.classList.toggle("dark", next);
  root.classList.toggle("light", !next);
  try {
    localStorage.setItem("vt-theme", next ? "dark" : "light");
  } catch {
    /* private mode */
  }
  onChange?.(next);
}
