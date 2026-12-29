// Persists chat settings (sampling inputs, probability panel visibility,
// active chat view, token delay) in localStorage so they survive page loads,
// the same way the color theme is persisted in src/ui/theme.js.

import { logger } from "./logger.js";

const STORAGE_KEY = "chat-settings";

const DEFAULTS = {
  temperature: 1,
  topP: 1,
  showProbabilities: true,
  chatView: "chat",
  tokenDelay: 0,
};

export function readChatSettings() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return { ...DEFAULTS };
    }
    return {
      temperature:
        typeof parsed.temperature === "number" &&
        Number.isFinite(parsed.temperature)
          ? parsed.temperature
          : DEFAULTS.temperature,
      topP:
        typeof parsed.topP === "number" && Number.isFinite(parsed.topP)
          ? parsed.topP
          : DEFAULTS.topP,
      showProbabilities:
        typeof parsed.showProbabilities === "boolean"
          ? parsed.showProbabilities
          : DEFAULTS.showProbabilities,
      chatView: ["chat", "text", "token"].includes(parsed.chatView)
        ? parsed.chatView
        : DEFAULTS.chatView,
      tokenDelay:
        typeof parsed.tokenDelay === "number" &&
        Number.isFinite(parsed.tokenDelay)
          ? parsed.tokenDelay
          : DEFAULTS.tokenDelay,
    };
  } catch (error) {
    logger.warn("Could not read stored chat settings:", error);
    return { ...DEFAULTS };
  }
}

export function writeChatSettings(settings) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (error) {
    logger.warn("Could not store chat settings:", error);
  }
}

// Reads the stored settings, updates a single key, and writes back. Used by
// individual UI modules so each only persists the setting it owns.
export function updateChatSetting(key, value) {
  const settings = readChatSettings();
  settings[key] = value;
  writeChatSettings(settings);
}
