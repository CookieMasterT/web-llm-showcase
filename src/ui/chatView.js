import { messages, state } from "../state/appState.js";
import { streamingGenerating } from "../services/chatService.js";
import { logger } from "../utils/logger.js";
import { reportError } from "../utils/errorHandler.js";
import { formatAssistantMessage } from "../utils/markdownFormatter.js";
import { resetTokenDiagnostics } from "./tokenDiagnosticsView.js";
import {
  getCurrentSystemPrompt,
  syncSystemPromptFromMessages,
  syncSystemPromptLock,
} from "./chatSettings.js";

const GENERATING_TEXT = "Generating…";
const INPUT_PLACEHOLDER = "Write a prompt…";
const MAX_INPUT_HEIGHT = 160;
const SCROLL_THRESHOLD_PX = 120;
const SUPPORTS_FIELD_SIZING = CSS.supports("field-sizing", "content");

function getMessagesContainer() {
  return document.getElementById("chat-messages");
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
  if (role === "assistant") {
    element.innerHTML = formatAssistantMessage(content);
    return;
  }
  element.textContent = content;
}

export function appendMessage(message) {
  const messagesContainer = getMessagesContainer();
  if (!messagesContainer) return null;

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
  renderMessageContent(newMessage, message.content, message.role);
  if (message.content === GENERATING_TEXT) {
    newMessage.classList.add("is-generating");
    container.setAttribute("aria-busy", "true");
  }

  container.append(meta, newMessage);
  messagesContainer.appendChild(container);
  setEmptyStateVisible(false);
  scrollChatToBottom(true);
  return newMessage;
}

function removeLastMessage() {
  const messagesContainer = getMessagesContainer();
  const messageContainers =
    messagesContainer?.querySelectorAll(".message-container");
  if (messageContainers?.length > 0) {
    messageContainers[messageContainers.length - 1].remove();
  }
  if (!messagesContainer?.querySelector(".message-container")) {
    setEmptyStateVisible(true);
  }
}

function appendStatusMessage(content) {
  const messagesContainer = getMessagesContainer();
  if (!messagesContainer) return;
  const status = document.createElement("div");
  status.classList.add("chat-status-message");
  status.setAttribute("role", "status");
  status.textContent = content;
  messagesContainer.appendChild(status);
  setEmptyStateVisible(false);
  scrollChatToBottom();
}

export function updateLastMessage(content) {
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

export function resetChat() {
  const systemPrompt = getCurrentSystemPrompt();
  messages.length = 0;
  messages.push({ content: systemPrompt, role: "system" });

  const messagesContainer = getMessagesContainer();
  const emptyState = document.getElementById("chat-empty-state");
  if (messagesContainer && emptyState) {
    messagesContainer.replaceChildren(emptyState);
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

export function onMessageSend() {
  const userInput = document.getElementById("user-input");
  const input = userInput?.value.trim() ?? "";
  if (!input || state.isInferring || state.isDownloading) return;

  logger.debug(
    "User message sent:",
    input.substring(0, 80) + (input.length > 80 ? "..." : ""),
  );

  const message = { content: input, role: "user" };
  messages.push(message);
  appendMessage(message);
  syncSystemPromptLock();
  refreshSendButton();

  userInput.value = "";
  if (!SUPPORTS_FIELD_SIZING) userInput.style.height = "auto";
  userInput.setAttribute("aria-busy", "true");
  resizeInput();

  appendMessage({ content: GENERATING_TEXT, role: "assistant" });
  resetTokenDiagnostics();
  resetTokenCount(true);
  let usageReceived = false;
  const onUsage = (usage) => {
    usageReceived = true;
    updateTokenCount(usage);
  };

  const onFinishGenerating = (finalMessage, wasStopped) => {
    logger.debug("AI response finished. Message length:", finalMessage.length);
    if (wasStopped) {
      if (finalMessage.length > 0) {
        updateLastMessage(finalMessage);
      } else {
        removeLastMessage();
      }
      appendStatusMessage("Chat response was stopped early.");
    } else {
      updateLastMessage(finalMessage);
    }
    if (!usageReceived) resetTokenCount();
    userInput.removeAttribute("aria-busy");
    userInput.placeholder = INPUT_PLACEHOLDER;
    refreshSendButton();
  };

  streamingGenerating(
    messages,
    updateLastMessage,
    onFinishGenerating,
    (err) => {
      logger.error("Chat generation error:", err);
      updateLastMessage("Generation failed. See the error message above.");
      reportError(err, "Chat generation failed");
      if (!usageReceived) resetTokenCount();
      userInput.removeAttribute("aria-busy");
      userInput.placeholder = INPUT_PLACEHOLDER;
      refreshSendButton();
    },
    onUsage,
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
  userInput?.addEventListener("input", resizeInput);
  userInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      onMessageSend();
    }
  });
  syncSystemPromptFromMessages();
  refreshSendButton();
  resetTokenCount();
  resizeInput();
}
