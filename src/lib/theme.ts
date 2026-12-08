// Light is the default theme; a saved "dark" choice sets data-theme="dark" on <html>.
export type Theme = "light" | "dark";
export const THEME_STORAGE_KEY = "theme";

/** Runs in <head> before first paint so a saved dark choice never flashes light. */
export const THEME_INIT_SCRIPT = `(function(){try{if(localStorage.getItem("${THEME_STORAGE_KEY}")==="dark")document.documentElement.setAttribute("data-theme","dark")}catch(e){}})()`;

export function currentTheme(): Theme {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

export function setTheme(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
  try { localStorage.setItem(THEME_STORAGE_KEY, theme); } catch {}
}

/** Calls back whenever <html data-theme> changes; returns an unsubscribe function. */
export function subscribeTheme(onChange: () => void): () => void {
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => mo.disconnect();
}
