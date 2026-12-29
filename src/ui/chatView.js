import { messages, state } from "../state/appState.js";
import { streamingGenerating } from "../services/chatService.js";
import { logger } from "../utils/logger.js";
import { reportError } from "../utils/errorHandler.js";
import { formatAssistantMessage } from "../utils/markdownFormatter.js";
import {
  readChatSettings,
  updateChatSetting,
} from "../utils/settingsStorage.js";
import { resetTokenDiagnostics } from "./tokenDiagnosticsView.js";
import {
  appendTokenChip,
  clearTokenSelection,
  ensureMessageTokens,
  fetchPromptSegments,
  refreshTokenTurn,
  renderTokenTurn,
  restoreLiveProbabilityPanel,
  syncProbabilityPanel,
} from "./tokenView.js";
import {
  getCurrentSystemPrompt,
  setProbabilityVisibility,
  syncSystemPromptFromMessages,
  syncSystemPromptLock,
} from "./chatSettings.js";
import { syncGenerationControls } from "./controls.js";

const GENERATING_TEXT = "Generating…";
const INPUT_PLACEHOLDER = "Write a prompt…";
const MAX_INPUT_HEIGHT = 160;
const SCROLL_THRESHOLD_PX = 120;
const SUPPORTS_FIELD_SIZING = CSS.supports("field-sizing", "content");
const CHAT_VIEWS = ["chat", "text", "token"];

// Status lines (e.g. "stopped early") are DOM-only; keep them so a view
// switch can re-render them alongside the messages.
const statusMessages = [];

// Whether the probabilities panel was force-shown for the token view and
// should be hidden again when leaving it.
let restorePanelVisibilityOnExit = false;

const EMPTY_STATE_DEFAULT = {
  eyebrow: "START AN EXPERIMENT",
  heading: "Ask the model something.",
  description:
    "Send a prompt to see the response stream in. Open generation settings to adjust sampling or system instructions.",
};

const EMPTY_STATE_NO_MODEL = {
  eyebrow: "NO MODEL LOADED",
  heading: "Download a model to get started.",
  description:
    "Head to the Models page to browse and download a model. Once it is loaded, come back here to start chatting.",
};

function getMessagesContainer() {
  return document.getElementById("chat-messages");
}

// Shows or hides the chat input overlay and swaps the empty-state message
// depending on whether a model is loaded. Called on init and whenever the
// loaded model changes.
export function syncChatAvailability() {
  const hasModel = state.loadedModel !== null;
  const overlay = document.getElementById("chat-input-overlay");
  if (overlay) overlay.hidden = hasModel;

  const userInput = document.getElementById("user-input");
  if (userInput) userInput.disabled = !hasModel;

  const copy = hasModel ? EMPTY_STATE_DEFAULT : EMPTY_STATE_NO_MODEL;
  const eyebrow = document.getElementById("chat-empty-eyebrow");
  const heading = document.getElementById("chat-empty-heading");
  const description = document.getElementById("chat-empty-description");
  if (eyebrow) eyebrow.textContent = copy.eyebrow;
  if (heading) heading.textContent = copy.heading;
  if (description) description.textContent = copy.description;

  // Model load/unload changes whether composer actions (retry especially)
  // can run, so re-sync all generation controls.
  syncGenerationControls();
}

function getChatBox() {
  return document.getElementById("chat-box");
}

function setEmptyStateVisible(visible) {
  const emptyState = document.getElementById("chat-empty-state");
  if (emptyState) emptyState.hidden = !visible;
}

function scrollChatToBottom(force = false) {
  const chatBox = getChatBox();
  if (!chatBox) return;
  const distanceFromBottom =
    chatBox.scrollHeight - chatBox.scrollTop - chatBox.clientHeight;
  if (force || distanceFromBottom <= SCROLL_THRESHOLD_PX) {
    chatBox.scrollTop = chatBox.scrollHeight;
  }
}

function renderMessageContent(element, content, role) {
  if (role === "assistant" && state.chatView === "chat") {
    element.innerHTML = formatAssistantMessage(content);
    return;
  }
  element.textContent = content;
  if (state.chatView === "text") {
    element.classList.add("raw-text");
  }
}

// Builds one conversation turn for the chat and text views.
function buildChatTurn(message) {
  const container = document.createElement("article");
  container.classList.add(
    "message-container",
    message.role === "user" ? "user" : "assistant",
  );
  container.dataset.role = message.role;

  const meta = document.createElement("div");
  meta.className = "message-meta";
  meta.textContent = message.role === "user" ? "You" : "Model";

  const newMessage = document.createElement("div");
  newMessage.classList.add("message");
  const displayContent = message.streaming ? GENERATING_TEXT : message.content;
  renderMessageContent(newMessage, displayContent, message.role);
  if (message.streaming) {
    newMessage.classList.add("is-generating");
    container.setAttribute("aria-busy", "true");
  }

  container.append(meta, newMessage);
  return container;
}

function buildStatusMessage(content) {
  const status = document.createElement("div");
  status.classList.add("chat-status-message");
  status.setAttribute("role", "status");
  status.textContent = content;
  return status;
}

// The token view shows the system instructions as a turn, but incremental
// rendering only appends new turns — make sure the system turn exists when
// prompting while already inside the token view.
function ensureSystemTurnRendered() {
  if (state.chatView !== "token") return;
  const messagesContainer = getMessagesContainer();
  if (!messagesContainer) return;
  if (messagesContainer.querySelector(".token-turn.system")) return;
  const systemIndex = messages.findIndex(
    (message) => message.role === "system",
  );
  if (systemIndex === -1) return;
  const turn = renderTokenTurn(messages[systemIndex], systemIndex);
  const emptyState = document.getElementById("chat-empty-state");
  if (emptyState && emptyState.parentElement === messagesContainer) {
    messagesContainer.insertBefore(turn, emptyState.nextSibling);
  } else {
    messagesContainer.insertBefore(turn, messagesContainer.firstChild);
  }
}

export function appendMessage(
  message,
  messageIndex = messages.indexOf(message),
) {
  const messagesContainer = getMessagesContainer();
  if (!messagesContainer) return null;

  setEmptyStateVisible(false);
  if (state.chatView === "token") {
    const turn = renderTokenTurn(message, messageIndex);
    messagesContainer.appendChild(turn);
    scrollChatToBottom(true);
    return turn;
  }
  const turn = buildChatTurn(message);
  messagesContainer.appendChild(turn);
  scrollChatToBottom(true);
  return turn.querySelector(".message");
}

function removeLastMessage() {
  const messagesContainer = getMessagesContainer();
  if (!messagesContainer) return;
  const turns = messagesContainer.querySelectorAll(
    ".message-container, .token-turn",
  );
  if (turns.length > 0) {
    turns[turns.length - 1].remove();
  }
  setEmptyStateVisible(
    !messagesContainer.querySelector(".message-container, .token-turn"),
  );
}

function appendStatusMessage(content) {
  const messagesContainer = getMessagesContainer();
  if (!messagesContainer) return;
  statusMessages.push(content);
  messagesContainer.appendChild(buildStatusMessage(content));
  setEmptyStateVisible(false);
  scrollChatToBottom();
}

export function updateLastMessage(content) {
  // In the token view the per-token callback renders the streamed chips.
  if (state.chatView === "token") return;
  const messageDoms = getMessagesContainer()?.querySelectorAll(".message");
  if (!messageDoms?.length) return;
  const lastMessageDom = messageDoms[messageDoms.length - 1];
  const role = lastMessageDom.parentElement.classList.contains("assistant")
    ? "assistant"
    : "user";
  renderMessageContent(lastMessageDom, content, role);
  const isGenerating = content === GENERATING_TEXT;
  lastMessageDom.classList.toggle("is-generating", isGenerating);
  lastMessageDom.parentElement.setAttribute("aria-busy", String(isGenerating));
  scrollChatToBottom();
}

// Re-renders the whole conversation from state for the active view. Used when
// switching views so every view shows the same underlying messages.
export function renderConversation() {
  const messagesContainer = getMessagesContainer();
  const emptyState = document.getElementById("chat-empty-state");
  if (!messagesContainer || !emptyState) return;

  const hasConversation = messages.some((message) => message.role !== "system");
  messagesContainer.replaceChildren(emptyState);
  messagesContainer.classList.toggle("token-view", state.chatView === "token");
  emptyState.hidden = hasConversation;
  if (!hasConversation) return;

  messages.forEach((message, index) => {
    if (message.role === "system" && state.chatView !== "token") return;
    if (state.chatView === "token") {
      messagesContainer.appendChild(renderTokenTurn(message, index));
    } else {
      messagesContainer.appendChild(buildChatTurn(message));
    }
  });
  for (const content of statusMessages) {
    messagesContainer.appendChild(buildStatusMessage(content));
  }
  scrollChatToBottom(true);
}

// Switches the active conversation view (chat, text, or token) and re-renders.
export function setChatView(view, { persist = true } = {}) {
  if (!CHAT_VIEWS.includes(view) || state.chatView === view) return;
  const wasToken = state.chatView === "token";
  state.chatView = view;
  const chatViewElement = document.getElementById("chat-view");
  if (chatViewElement) chatViewElement.dataset.selectedView = view;
  logger.debug("Chat view switched to:", view);
  if (persist) updateChatSetting("chatView", view);

  if (view === "token") {
    // The token view inspects recorded distributions in the shared side
    // panel, so force the panel visible while the token view is active.
    // This is a temporary override, not a user preference, so don't persist.
    if (!state.showProbabilities) {
      restorePanelVisibilityOnExit = true;
      setProbabilityVisibility(true, { persist: false });
    }
    renderConversation();
    syncProbabilityPanel();
    return;
  }

  if (wasToken) {
    // Keep state.selectedToken intact: renderConversation() rebuilds the
    // chips from state, so re-entering the token view restores the selected
    // chip and its distribution in the side panel. Reset still clears it.
    restoreLiveProbabilityPanel();
    if (restorePanelVisibilityOnExit) {
      restorePanelVisibilityOnExit = false;
      setProbabilityVisibility(false, { persist: false });
    }
  }
  renderConversation();
}

function refreshSendButton() {
  const sendButton = document.getElementById("send");
  if (!sendButton) return;
  sendButton.disabled =
    state.isInferring || state.isDownloading || state.loadedModel === null;
}

export function resetTokenCount(pending = false) {
  const counter = document.getElementById("chat-token-count");
  if (!counter) return;
  counter.textContent = pending ? "Tokens: …" : "Tokens: —";
  counter.removeAttribute("aria-label");
  counter.removeAttribute("data-tooltip");
}

export function updateTokenCount(usage) {
  const counter = document.getElementById("chat-token-count");
  if (!counter) return;
  const total = usage?.total_tokens;
  if (typeof total !== "number" || !Number.isFinite(total)) {
    resetTokenCount();
    return;
  }

  counter.textContent = `Tokens: ${total}`;
  const prompt = usage.prompt_tokens;
  const completion = usage.completion_tokens;
  if (
    typeof prompt === "number" &&
    Number.isFinite(prompt) &&
    typeof completion === "number" &&
    Number.isFinite(completion)
  ) {
    counter.setAttribute(
      "aria-label",
      `${total} total tokens: ${prompt} prompt and ${completion} completion`,
    );
    counter.setAttribute(
      "data-tooltip",
      `${prompt} prompt · ${completion} completion`,
    );
  } else {
    counter.setAttribute("aria-label", `${total} total tokens`);
    counter.removeAttribute("data-tooltip");
  }
}

function resizeInput() {
  if (SUPPORTS_FIELD_SIZING) return;
  const input = document.getElementById("user-input");
  if (!input) return;
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, MAX_INPUT_HEIGHT)}px`;
}

function currentSamplingInputs() {
  const temp = parseFloat(document.getElementById("temp-input")?.value ?? "1");
  const topP = parseFloat(document.getElementById("topp-input")?.value ?? "1");
  return {
    temperature: isNaN(temp) ? 1.0 : temp,
    topP: isNaN(topP) ? 1.0 : topP,
  };
}

export function resetChat() {
  const systemPrompt = getCurrentSystemPrompt();
  messages.length = 0;
  messages.push({ content: systemPrompt, role: "system" });
  statusMessages.length = 0;
  clearTokenSelection();

  const messagesContainer = getMessagesContainer();
  const emptyState = document.getElementById("chat-empty-state");
  if (messagesContainer && emptyState) {
    messagesContainer.replaceChildren(emptyState);
    messagesContainer.classList.toggle(
      "token-view",
      state.chatView === "token",
    );
    emptyState.hidden = false;
  }

  resetTokenDiagnostics();
  resetTokenCount();
  syncSystemPromptFromMessages();

  const userInput = document.getElementById("user-input");
  if (userInput) {
    userInput.value = "";
    userInput.placeholder = INPUT_PLACEHOLDER;
    userInput.removeAttribute("aria-busy");
    if (!SUPPORTS_FIELD_SIZING) userInput.style.height = "auto";
  }
  refreshSendButton();
  scrollChatToBottom(true);
}

// Finds the last conversation turn (a user message plus its assistant reply)
// and returns the removed user text, or null when there is no user turn.
// The messages array always keeps user/assistant pairs adjacent; edge cases
// (stopped before any token, generation error) can leave a trailing user
// message without a reply.
function popLastTurn() {
  let userIndex = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "user") {
      userIndex = i;
      break;
    }
  }
  if (userIndex === -1) return null;

  const userText = messages[userIndex].content;
  // Remove the assistant reply first (it sits right after the user message),
  // then the user message itself.
  if (
    userIndex + 1 < messages.length &&
    messages[userIndex + 1].role === "assistant"
  ) {
    messages.splice(userIndex + 1, 1);
  }
  messages.splice(userIndex, 1);
  return userText;
}

// Shared tail for the composer actions: after popping a turn, re-render,
// clear token diagnostics, and refresh all dependent UI state.
function afterTurnRemoved() {
  statusMessages.length = 0;
  clearTokenSelection();
  renderConversation();
  resetTokenDiagnostics();
  resetTokenCount();
  syncSystemPromptFromMessages();
  refreshSendButton();
  syncGenerationControls();
  scrollChatToBottom(true);
}

function getUserInput() {
  return document.getElementById("user-input");
}

function setUserInputValue(value) {
  const userInput = getUserInput();
  if (!userInput) return;
  userInput.value = value;
  if (!SUPPORTS_FIELD_SIZING) userInput.style.height = "auto";
  resizeInput();
  userInput.focus();
}

// Retry: re-send the latest prompt. Pops the last turn and immediately sends
// the same text again, producing a fresh assistant reply.
export function retryLatestPrompt() {
  if (state.isInferring || state.isDownloading || state.loadedModel === null) {
    return;
  }
  const userText = popLastTurn();
  if (userText === null) return;
  logger.debug("Retrying latest prompt.");
  afterTurnRemoved();
  setUserInputValue(userText);
  onMessageSend();
}

// Edit: rewind the last turn and put the prompt back in the composer so the
// user can modify it before re-sending.
export function editLastPrompt() {
  if (state.isInferring || state.isDownloading) return;
  const userText = popLastTurn();
  if (userText === null) return;
  logger.debug("Editing last prompt.");
  afterTurnRemoved();
  setUserInputValue(userText);
}

// Rewind: drop the last chat turn entirely. With a single turn this is
// equivalent to pressing reset (the system prompt is preserved either way).
export function rewindLastTurn() {
  if (state.isInferring || state.isDownloading) return;
  const userText = popLastTurn();
  if (userText === null) return;
  logger.debug("Rewinding last chat turn.");
  afterTurnRemoved();
  const userInput = getUserInput();
  if (userInput) {
    userInput.value = "";
    if (!SUPPORTS_FIELD_SIZING) userInput.style.height = "auto";
  }
}

export function onMessageSend() {
  const userInput = document.getElementById("user-input");
  const input = userInput?.value.trim() ?? "";
  if (!input || state.isInferring || state.isDownloading) return;

  logger.debug(
    "User message sent:",
    input.substring(0, 80) + (input.length > 80 ? "..." : ""),
  );

  const message = { content: input, role: "user" };
  ensureSystemTurnRendered();
  messages.push(message);
  const userIndex = messages.length - 1;
  appendMessage(message, userIndex);
  syncSystemPromptLock();
  refreshSendButton();

  userInput.value = "";
  if (!SUPPORTS_FIELD_SIZING) userInput.style.height = "auto";
  userInput.setAttribute("aria-busy", "true");
  resizeInput();

  // The in-progress reply lives in messages so every view can render it; the
  // engine only receives the finalized history (the placeholder is excluded).
  const assistantMessage = {
    content: "",
    role: "assistant",
    tokens: [],
    tokensSource: "logprobs",
    tokensModelId: state.loadedModel,
    streaming: true,
  };
  messages.push(assistantMessage);
  const assistantIndex = messages.length - 1;
  appendMessage(assistantMessage, assistantIndex);

  // Split the prompt into tokens for the token view; the turn refreshes
  // itself once the asynchronous tokenization finishes.
  ensureMessageTokens(message).then((tokens) => {
    if (tokens && state.chatView === "token") {
      refreshTokenTurn(message, userIndex);
    }
  });

  resetTokenDiagnostics();
  resetTokenCount(true);
  let usageReceived = false;
  const onUsage = (usage) => {
    usageReceived = true;
    updateTokenCount(usage);
  };

  const sampling = currentSamplingInputs();
  let segmentsRequested = false;

  const onUpdate = (content) => {
    assistantMessage.content = content;
    updateLastMessage(content);
  };

  const onToken = (token) => {
    assistantMessage.tokens.push(token);
    appendTokenChip(assistantMessage, assistantIndex, token);
    if (!segmentsRequested) {
      // The prefill has completed by the first streamed token, so the
      // engine's recorded prompt segments (template tokens included) are
      // ready to attribute to the turns.
      segmentsRequested = true;
      void fetchPromptSegments(assistantMessage, assistantIndex);
    }
    syncProbabilityPanel();
    scrollChatToBottom();
  };

  const finalizeAssistantMessage = (content) => {
    assistantMessage.streaming = false;
    assistantMessage.content = content;
    assistantMessage.sampling = sampling;
  };

  const onFinishGenerating = (finalMessage, wasStopped) => {
    logger.debug("AI response finished. Message length:", finalMessage.length);
    finalizeAssistantMessage(finalMessage);
    if (wasStopped && finalMessage.length === 0) {
      // Nothing was generated: drop the empty reply entirely.
      messages.pop();
      removeLastMessage();
      appendStatusMessage("Chat response was stopped early.");
    } else {
      if (wasStopped) {
        appendStatusMessage("Chat response was stopped early.");
      }
      updateLastMessage(finalMessage);
      if (state.chatView === "token") {
        refreshTokenTurn(assistantMessage, assistantIndex);
      }
    }
    syncProbabilityPanel();
    if (!usageReceived) resetTokenCount();
    userInput.removeAttribute("aria-busy");
    userInput.placeholder = INPUT_PLACEHOLDER;
    refreshSendButton();
  };

  const onError = (err) => {
    logger.error("Chat generation error:", err);
    reportError(err, "Chat generation failed");
    finalizeAssistantMessage(assistantMessage.content);
    if (assistantMessage.tokens.length === 0) {
      messages.pop();
      removeLastMessage();
    } else if (state.chatView === "token") {
      refreshTokenTurn(assistantMessage, assistantIndex);
    }
    appendStatusMessage("Generation failed. See the error message above.");
    syncProbabilityPanel();
    if (!usageReceived) resetTokenCount();
    userInput.removeAttribute("aria-busy");
    userInput.placeholder = INPUT_PLACEHOLDER;
    refreshSendButton();
  };

  streamingGenerating(
    messages.slice(0, -1),
    onUpdate,
    onFinishGenerating,
    onError,
    onUsage,
    onToken,
  );
}

export function initChatView() {
  const form = document.getElementById("chat-form");
  const userInput = document.getElementById("user-input");
  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    onMessageSend();
  });
  // The send control is a cds-button (type="button"): Carbon buttons are not
  // form-associated, so wire its click directly instead of relying on
  // form submission.
  document.getElementById("send")?.addEventListener("click", onMessageSend);
  document
    .getElementById("retry-btn")
    ?.addEventListener("click", retryLatestPrompt);
  document
    .getElementById("edit-prompt-btn")
    ?.addEventListener("click", editLastPrompt);
  document
    .getElementById("rewind-btn")
    ?.addEventListener("click", rewindLastTurn);
  userInput?.addEventListener("input", resizeInput);
  userInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      onMessageSend();
    }
  });

  // Restore the persisted chat view before wiring the switcher.
  const stored = readChatSettings();
  if (stored.chatView !== state.chatView) {
    state.chatView = stored.chatView;
  }

  const viewSwitcher = document.getElementById("chat-view-switcher");
  if (viewSwitcher) viewSwitcher.value = state.chatView;
  viewSwitcher?.addEventListener("cds-content-switcher-selected", (event) => {
    const value = event.detail?.item?.value;
    if (value) setChatView(value);
  });
  const chatViewElement = document.getElementById("chat-view");
  if (chatViewElement) chatViewElement.dataset.selectedView = state.chatView;

  syncSystemPromptFromMessages();
  syncChatAvailability();
  refreshSendButton();
  resetTokenCount();
  resizeInput();
}
