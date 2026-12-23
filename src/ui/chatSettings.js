import { messages, state } from "../state/appState.js";
import { DEFAULT_SYSTEM_PROMPT } from "../config/constants.js";
import { logger } from "../utils/logger.js";

const LOCK_NOTICE_INTERVAL_MS = 1200;

let settingsDialog = null;
let settingsToggle = null;
let systemPromptInput = null;
let systemPromptLock = null;
let probabilityCheckbox = null;
let probabilitiesPanel = null;
let chatMainLayout = null;
let lastLockNoticeAt = 0;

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

function notifySystemPromptLocked() {
  const now = Date.now();
  if (now - lastLockNoticeAt < LOCK_NOTICE_INTERVAL_MS) return;
  lastLockNoticeAt = now;
}

export function setSystemPromptLocked(locked, { notify = false } = {}) {
  if (!systemPromptInput) return;
  systemPromptInput.readOnly = locked;
  systemPromptInput.setAttribute("aria-disabled", String(locked));
  systemPromptInput.classList.toggle("is-locked", locked);
  if (systemPromptLock) systemPromptLock.hidden = !locked;
  if (locked && notify) notifySystemPromptLocked();
}

export function syncSystemPromptLock() {
  setSystemPromptLocked(hasUserPrompt());
}

export function syncSystemPromptFromMessages() {
  const systemMessage = ensureSystemMessage();
  if (systemPromptInput) systemPromptInput.value = systemMessage.content;
  syncSystemPromptLock();
}

export function setProbabilityVisibility(visible) {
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
}

function openSettings() {
  if (!settingsDialog?.open) settingsDialog?.showModal();
  settingsToggle?.setAttribute("aria-expanded", "true");
  document.getElementById("settings-close")?.focus();
}

function closeSettings() {
  if (settingsDialog?.open) settingsDialog.close();
}

function handleSystemPromptInput() {
  if (hasUserPrompt()) {
    systemPromptInput.value = getCurrentSystemPrompt();
    setSystemPromptLocked(true, { notify: true });
    return;
  }
  ensureSystemMessage().content = systemPromptInput.value;
}

function handleLockedPromptKeydown(event) {
  if (!hasUserPrompt()) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const isEditingKey =
    event.key.length === 1 ||
    ["Enter", "Backspace", "Delete"].includes(event.key);
  if (!isEditingKey) return;
  event.preventDefault();
  setSystemPromptLocked(true, { notify: true });
}

function handleLockedPromptBeforeInput(event) {
  if (!hasUserPrompt()) return;
  event.preventDefault();
  setSystemPromptLocked(true, { notify: true });
}

function handleDialogClick(event) {
  if (event.target !== settingsDialog) return;
  const rect = settingsDialog.getBoundingClientRect();
  const isOutside =
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom;
  if (isOutside) closeSettings();
}

export function initChatSettings() {
  settingsDialog = document.getElementById("generation-settings");
  settingsToggle = document.getElementById("settings-toggle");
  systemPromptInput = document.getElementById("system-prompt-input");
  systemPromptLock = document.getElementById("system-prompt-lock");
  probabilityCheckbox = document.getElementById("show-probabilities");
  probabilitiesPanel = document.getElementById("probabilities-panel");
  chatMainLayout = document.getElementById("chat-main-layout");

  syncSystemPromptFromMessages();
  setProbabilityVisibility(state.showProbabilities);

  settingsToggle?.addEventListener("click", openSettings);
  document
    .getElementById("settings-close")
    ?.addEventListener("click", closeSettings);
  settingsDialog?.addEventListener("click", handleDialogClick);
  settingsDialog?.addEventListener("close", () => {
    settingsToggle?.setAttribute("aria-expanded", "false");
    settingsToggle?.focus();
  });

  systemPromptInput?.addEventListener("input", handleSystemPromptInput);
  systemPromptInput?.addEventListener("keydown", handleLockedPromptKeydown);
  systemPromptInput?.addEventListener(
    "beforeinput",
    handleLockedPromptBeforeInput,
  );
  systemPromptInput?.addEventListener("paste", (event) => {
    if (!hasUserPrompt()) return;
    event.preventDefault();
    setSystemPromptLocked(true, { notify: true });
  });
  systemPromptInput?.addEventListener("click", () => {
    if (hasUserPrompt()) setSystemPromptLocked(true, { notify: true });
  });

  probabilityCheckbox?.addEventListener("change", (event) => {
    setProbabilityVisibility(event.target.checked);
    logger.debug("Live probability panel visibility:", event.target.checked);
  });

  document.querySelectorAll('input[name="chat-view"]').forEach((radio) => {
    radio.addEventListener("change", (event) => {
      if (!event.target.checked) return;
      state.chatView = event.target.value;
      document.getElementById("chat-view").dataset.selectedView =
        state.chatView;
      logger.debug("Chat view placeholder selected:", state.chatView);
    });
  });
}
