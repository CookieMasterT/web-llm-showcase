import { messages, state } from "../state/appState.js";
import { DEFAULT_SYSTEM_PROMPT } from "../config/constants.js";
import { logger } from "../utils/logger.js";
import {
  readChatSettings,
  updateChatSetting,
} from "../utils/settingsStorage.js";

const SYSTEM_PROMPT_LOCKED_TOOLTIP =
  "Locked after the first prompt. Reset the chat to edit it again.";
const TEMP_WARNING_THRESHOLD = 2;

let settingsDialog = null;
let settingsToggle = null;
let systemPromptInput = null;
let tempInput = null;
let tempWarning = null;
let probabilityCheckbox = null;
let probabilitiesPanel = null;
let chatMainLayout = null;

function getSystemMessage() {
  return messages.find((message) => message.role === "system");
}

function ensureSystemMessage() {
  let systemMessage = getSystemMessage();
  if (!systemMessage) {
    systemMessage = { content: DEFAULT_SYSTEM_PROMPT, role: "system" };
    messages.unshift(systemMessage);
  }
  return systemMessage;
}

export function hasUserPrompt() {
  return messages.some((message) => message.role === "user");
}

export function getCurrentSystemPrompt() {
  return (
    getSystemMessage()?.content ??
    systemPromptInput?.value ??
    DEFAULT_SYSTEM_PROMPT
  );
}

export function setSystemPromptLocked(locked) {
  if (!systemPromptInput) return;
  // cds-textarea exposes the property as `readonly` (all lowercase).
  systemPromptInput.readonly = locked;
  systemPromptInput.setAttribute("aria-disabled", String(locked));

  // cds-textarea exposes no ::part() for its inner <textarea>, so style it
  // through the shadow root: a readonly field must not show a text cursor or
  // allow text selection — the not-allowed cursor should cover the whole
  // field, not just the host frame.
  const applyInnerStyles = () => {
    const inner = systemPromptInput.shadowRoot?.querySelector("textarea");
    if (!inner) return;
    inner.style.cursor = locked ? "not-allowed" : "";
    inner.style.userSelect = locked ? "none" : "";
  };
  // The shadow root may not have rendered yet on first call; Lit renders
  // asynchronously, so re-apply once the update completes.
  applyInnerStyles();
  systemPromptInput.updateComplete?.then(applyInnerStyles);

  if (locked) {
    systemPromptInput.setAttribute(
      "data-tooltip",
      SYSTEM_PROMPT_LOCKED_TOOLTIP,
    );
  } else {
    systemPromptInput.removeAttribute("data-tooltip");
  }
}

export function syncSystemPromptLock() {
  setSystemPromptLocked(hasUserPrompt());
}

export function syncSystemPromptFromMessages() {
  const systemMessage = ensureSystemMessage();
  if (systemPromptInput) systemPromptInput.value = systemMessage.content;
  syncSystemPromptLock();
}

export function setProbabilityVisibility(visible, { persist = true } = {}) {
  const show = Boolean(visible);
  state.showProbabilities = show;
  if (probabilityCheckbox) probabilityCheckbox.checked = show;
  if (probabilitiesPanel) probabilitiesPanel.hidden = !show;
  if (chatMainLayout) {
    chatMainLayout.classList.toggle("has-probabilities", show);
  }

  const chart = document.getElementById("probabilities-chart");
  const empty = document.getElementById("probabilities-empty");
  const status = document.getElementById("probabilities-status");
  if (!show && chart) chart.replaceChildren();
  if (empty) empty.hidden = show && Boolean(chart?.hasChildNodes());
  if (status) status.textContent = "Waiting";

  if (persist) updateChatSetting("showProbabilities", show);
}

function openSettings() {
  if (!settingsDialog?.open) settingsDialog?.showModal();
  settingsToggle?.setAttribute("aria-expanded", "true");
}

function closeSettings() {
  if (settingsDialog?.open) settingsDialog.close();
}

function handleSystemPromptInput() {
  if (hasUserPrompt()) {
    systemPromptInput.value = getCurrentSystemPrompt();
    return;
  }
  const systemMessage = ensureSystemMessage();
  systemMessage.content = systemPromptInput.value;
  // The token view splits the system prompt with the loaded model's
  // tokenizer, so edited text must be tokenized again.
  delete systemMessage.tokens;
  delete systemMessage.tokensModelId;
}

function updateTempWarning() {
  if (!tempInput || !tempWarning) return;
  const value = parseFloat(tempInput.value);
  tempWarning.hidden = !(
    Number.isFinite(value) && value >= TEMP_WARNING_THRESHOLD
  );
}

export function initChatSettings() {
  settingsDialog = document.getElementById("generation-settings");
  settingsToggle = document.getElementById("settings-toggle");
  systemPromptInput = document.getElementById("system-prompt-input");
  tempInput = document.getElementById("temp-input");
  tempWarning = document.getElementById("temp-warning");
  probabilityCheckbox = document.getElementById("show-probabilities");
  probabilitiesPanel = document.getElementById("probabilities-panel");
  chatMainLayout = document.getElementById("chat-main-layout");

  // Restore persisted sampling and panel-visibility settings.
  const stored = readChatSettings();
  if (tempInput) tempInput.value = String(stored.temperature);
  const toppInput = document.getElementById("topp-input");
  if (toppInput) toppInput.value = String(stored.topP);
  state.showProbabilities = stored.showProbabilities;

  syncSystemPromptFromMessages();
  setProbabilityVisibility(state.showProbabilities, { persist: false });
  updateTempWarning();

  settingsToggle?.addEventListener("click", openSettings);
  document
    .getElementById("settings-close")
    ?.addEventListener("click", closeSettings);

  // Fallback light-dismiss for browsers without native closedby support.
  // The dialog has closedby="any" in HTML; this only runs where unsupported.
  if (settingsDialog && !("closedBy" in HTMLDialogElement.prototype)) {
    const isOutside = (event) => {
      const rect = settingsDialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };
    let pressedOutside = false;
    settingsDialog.addEventListener("pointerdown", (event) => {
      pressedOutside = isOutside(event);
    });
    settingsDialog.addEventListener("pointerup", (event) => {
      if (pressedOutside && isOutside(event)) closeSettings();
    });
  }

  settingsDialog?.addEventListener("close", () => {
    settingsToggle?.setAttribute("aria-expanded", "false");
  });

  systemPromptInput?.addEventListener("input", handleSystemPromptInput);

  // Carbon number inputs emit cds-number-input on every user edit.
  tempInput?.addEventListener("cds-number-input", (event) => {
    updateTempWarning();
    const value = parseFloat(event.target.value);
    if (Number.isFinite(value)) updateChatSetting("temperature", value);
  });

  toppInput?.addEventListener("cds-number-input", (event) => {
    const value = parseFloat(event.target.value);
    if (Number.isFinite(value)) updateChatSetting("topP", value);
  });

  probabilityCheckbox?.addEventListener("cds-checkbox-changed", (event) => {
    setProbabilityVisibility(event.target.checked);
    logger.debug("Live probability panel visibility:", event.target.checked);
  });
}
