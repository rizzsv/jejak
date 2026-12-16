// Runs before first paint (see index.html). Keep in sync with THEME_STORAGE_KEY in src/theme.tsx.
(function () {
  var stored = null;
  try {
    stored = window.localStorage.getItem("jejak-theme");
  } catch {
    // Storage can be blocked (privacy mode); fall back to the system preference.
  }
  var theme = stored === "light" || stored === "dark" ? stored : "system";
  var dark =
    theme === "dark" ||
    (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
})();
