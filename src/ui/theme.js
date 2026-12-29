// Light/dark mode toggle for the Carbon theme.
//
// The active theme lives on <html data-carbon-theme>: "g100" (dark) or "g10"
// (light). Carbon web components consume the emitted --cds-* custom
// properties through their shadow DOM, and the app's own design tokens in
// src/style.css map onto the same variables, so switching this one attribute
// re-themes the entire app. The choice is persisted in localStorage; on the
// very first visit (no stored preference) the system theme is used.

import { logger } from "../utils/logger.js";
import { assetUrl } from "../utils/assetUrl.js";

const STORAGE_KEY = "carbon-theme";
const DARK_THEME = "g100";
const LIGHT_THEME = "g10";

function getSystemTheme() {
  try {
    return window.matchMedia("(prefers-color-scheme: light)").matches
      ? LIGHT_THEME
      : DARK_THEME;
  } catch (error) {
    logger.warn("Could not read the system color theme:", error);
    return DARK_THEME;
  }
}

function readStoredTheme() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === LIGHT_THEME || stored === DARK_THEME) return stored;
  } catch (error) {
    logger.warn("Could not read the stored color theme:", error);
  }
  // First visit (or unreadable storage): follow the system theme.
  return getSystemTheme();
}

function storeTheme(theme) {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch (error) {
    logger.warn("Could not store the color theme:", error);
  }
}

export function getActiveTheme() {
  return document.documentElement.dataset.carbonTheme === LIGHT_THEME
    ? LIGHT_THEME
    : DARK_THEME;
}

function reflectTheme(toggle, theme) {
  const light = theme === LIGHT_THEME;
  document.documentElement.dataset.carbonTheme = theme;

  // The button offers the mode that is NOT active: a sun while dark mode is
  // on (click for light), a moon while light mode is on (click for dark).
  const action = light ? "Switch to dark mode" : "Switch to light mode";
  toggle.setAttribute("aria-label", action);
  const label = toggle.querySelector(".theme-toggle-label");
  if (label) label.textContent = light ? "Dark mode" : "Light mode";
  const icon = toggle.querySelector(".theme-toggle-icon");
  if (icon)
    icon.src = light ? assetUrl("/icons/moon.svg") : assetUrl("/icons/sun.svg");

  // navigation.js owns the collapsed-sidebar tooltips of .nav-btn elements;
  // only patch the tooltip here when the theme changes while collapsed.
  const sidebar = document.querySelector(".sidebar");
  if (sidebar?.classList.contains("is-collapsed")) {
    toggle.setAttribute("data-tooltip", action);
  } else {
    toggle.removeAttribute("data-tooltip");
  }
}

export function initThemeToggle() {
  const toggle = document.getElementById("theme-toggle");
  if (!toggle) return;

  reflectTheme(toggle, readStoredTheme());

  toggle.addEventListener("click", () => {
    const next = getActiveTheme() === DARK_THEME ? LIGHT_THEME : DARK_THEME;
    logger.debug("Color theme toggled:", next);
    storeTheme(next);
    reflectTheme(toggle, next);
  });
}
