import { engine } from "../services/webllmEngine.js";
import { messages, state } from "../state/appState.js";
import { diffTokenPieces } from "../utils/tokenPieces.js";
import { matchPromptSegmentsToMessages } from "../utils/promptSegments.js";
import { logger } from "../utils/logger.js";
import {
  appendFormattedTokenText,
  renderProbabilityRows,
  resetProbabilitiesChart,
} from "./tokenDiagnosticsView.js";

// Token view: renders the conversation as per-turn token chips instead of
// markdown text. Turns show the tokens the model actually saw, including
// chat-template tokens (role headers, separators, the assistant reply
// header), recorded per request by the web-llm-unlocked fork through
// engine.getLastPromptSegments(). Generated assistant tokens keep the
// probability distribution recorded from their logprobs; selecting one shows
// its distribution in the shared probabilities side panel (latest token by
// default). Input turns are plain, non-interactive chips.

const DEFAULT_PANEL_DESCRIPTION =
  "Top candidates for the latest token, adjusted for temperature and Top-P.";
const DEFAULT_PANEL_EMPTY = "Send a prompt to see live distributions.";

function getMessagesContainer() {
  return document.getElementById("chat-messages");
}

function findTurnElement(messageIndex) {
  return getMessagesContainer()?.querySelector(
    `[data-message-index="${messageIndex}"]`,
  );
}

function roleLabel(message) {
  if (message.role === "user") return "You";
  if (message.role === "system") return "System instructions";
  return message.streaming ? "Model · Generating…" : "Model";
}

function currentSampling() {
  const temp = parseFloat(document.getElementById("temp-input")?.value ?? "1");
  const topP = parseFloat(document.getElementById("topp-input")?.value ?? "1");
  return {
    temperature: isNaN(temp) ? 1.0 : temp,
    topP: isNaN(topP) ? 1.0 : topP,
  };
}

function tokenProbability(token) {
  if (typeof token?.logprob !== "number" || !Number.isFinite(token.logprob)) {
    return null;
  }
  // Logprobs are log-softmax over the full vocabulary, so exp() is the
  // model's own probability for the token.
  return Math.exp(token.logprob);
}

function hasDistribution(token) {
  return (
    tokenProbability(token) !== null &&
    Array.isArray(token?.topLogprobs) &&
    token.topLogprobs.length > 0
  );
}

function buildTokenTooltip(token) {
  const raw = JSON.stringify(token?.text ?? "");
  const probability = tokenProbability(token);
  if (probability === null) return raw;
  return `${raw} · ${(probability * 100).toFixed(1)}%`;
}

function buildTokenAriaLabel(token, tokenIndex) {
  const raw = JSON.stringify(token?.text ?? "");
  const base = `Token ${tokenIndex + 1}: ${raw}`;
  const probability = tokenProbability(token);
  if (probability === null) return base;
  return `${base}, ${(probability * 100).toFixed(1)} percent probability`;
}

// The tokens displayed for a turn: templated prompt tokens for input turns
// (falling back to tokenizer output), reply-header plus generated tokens for
// assistant turns.
function displayTokenCount(message) {
  if (message.role === "assistant") {
    const header = message.headerTokens?.length ?? 0;
    const generated = message.tokens?.length;
    return generated === undefined ? undefined : header + generated;
  }
  const tokens = message.templateTokens ?? message.tokens;
  return tokens?.length;
}

// Splits a message's text into tokens with the loaded model's tokenizer.
// Cumulative decodes are diffed so pieces match what the model actually saw,
// even when byte-level tokens merge across boundaries. Used as a fallback
// when the engine cannot provide recorded prompt segments.
async function tokenizeMessage(message) {
  const ids = await engine.tokenize(message.content);
  const pieces = await decodeTokenIds(Array.from(ids));
  message.tokens = pieces.map((text) => ({ text }));
  message.tokensModelId = state.loadedModel;
  message.tokensSource = "tokenizer";
  return message.tokens;
}

// Decodes exact token IDs into one display piece per token.
async function decodeTokenIds(tokenIds) {
  const ids = Int32Array.from(tokenIds);
  const cumulative = [];
  const individual = [];
  for (let index = 0; index < ids.length; index++) {
    cumulative.push(await engine.decodeTokens(ids.slice(0, index + 1)));
    individual.push(await engine.decodeTokens(ids.slice(index, index + 1)));
  }
  return diffTokenPieces(cumulative, (index) => individual[index]);
}

// Returns the message's tokens, tokenizing on first use. Generated replies
// keep the tokens recorded from their logprobs; input turns prefer the
// templated tokens recorded by the engine and are re-tokenized when a
// different model is loaded. Resolves to null when no model is loaded.
export function ensureMessageTokens(message) {
  if (message.tokensSource === "logprobs" || message.templateTokens) {
    return Promise.resolve(message.templateTokens ?? message.tokens ?? []);
  }
  if (message.tokens && message.tokensModelId === state.loadedModel) {
    return Promise.resolve(message.tokens);
  }
  if (message.tokensPromise) {
    return message.tokensPromise;
  }
  if (!state.loadedModel || typeof engine.tokenize !== "function") {
    return Promise.resolve(null);
  }
  message.tokensPromise = tokenizeMessage(message)
    .catch((err) => {
      logger.warn(
        "Tokenization failed; showing the message as a single piece.",
        err,
      );
      message.tokens = [{ text: message.content }];
      message.tokensModelId = state.loadedModel;
      message.tokensSource = "tokenizer";
      return message.tokens;
    })
    .finally(() => {
      message.tokensPromise = null;
    });
  return message.tokensPromise;
}

function scheduleTokenization(message, messageIndex) {
  ensureMessageTokens(message).then((tokens) => {
    if (state.chatView !== "token") return;
    if (tokens) {
      refreshTokenTurn(message, messageIndex);
      return;
    }
    const pending = findTurnElement(messageIndex)?.querySelector(
      ".token-turn-pending",
    );
    if (pending) {
      pending.textContent = "Load a model to split this text into tokens.";
    }
  });
}

function updateCounter(counter, message) {
  const count = displayTokenCount(message);
  if (typeof count !== "number") {
    counter.textContent = "…";
    counter.setAttribute("aria-label", "Counting tokens");
    counter.removeAttribute("data-tooltip");
    return;
  }
  counter.textContent = String(count);
  const noun = count === 1 ? "token" : "tokens";
  if (message.streaming) {
    counter.setAttribute("aria-label", `${count} ${noun} so far, generating`);
    counter.setAttribute("data-tooltip", `${count} ${noun} so far`);
  } else {
    counter.setAttribute("aria-label", `${count} ${noun} in this turn`);
    counter.setAttribute("data-tooltip", `${count} ${noun} in this turn`);
  }
}

// Builds one token chip. Only generated assistant tokens are selectable
// buttons; template and input tokens are plain, non-interactive chips.
function createTokenChip(message, messageIndex, token, options) {
  const { selectable = false, tokenIndex = -1 } = options ?? {};
  const chip = document.createElement(selectable ? "button" : "span");
  if (selectable) chip.type = "button";
  chip.classList.add("token-chip");
  if (!selectable) chip.classList.add("static");
  const text = token?.text ?? "";
  if (!text) chip.classList.add("empty-token");
  appendFormattedTokenText(chip, text);
  chip.setAttribute("data-tooltip", buildTokenTooltip(token));
  if (!selectable) return chip;

  chip.dataset.tokenIndex = String(tokenIndex);
  const isSelected =
    state.selectedToken?.message === message &&
    state.selectedToken.index === tokenIndex;
  chip.setAttribute("aria-pressed", String(isSelected));
  if (isSelected) chip.classList.add("selected");
  chip.setAttribute("aria-label", buildTokenAriaLabel(token, tokenIndex));
  chip.addEventListener("click", () =>
    toggleTokenSelection(message, messageIndex, tokenIndex),
  );
  return chip;
}

function renderTokenList(message, messageIndex, container) {
  if (message.role === "assistant") {
    for (const token of message.headerTokens ?? []) {
      container.appendChild(
        createTokenChip(message, messageIndex, token, { selectable: false }),
      );
    }
    if (message.tokens) {
      message.tokens.forEach((token, tokenIndex) => {
        container.appendChild(
          createTokenChip(message, messageIndex, token, {
            selectable: true,
            tokenIndex,
          }),
        );
      });
    }
    return;
  }
  const tokens = message.templateTokens ?? message.tokens;
  if (tokens) {
    for (const token of tokens) {
      container.appendChild(
        createTokenChip(message, messageIndex, token, { selectable: false }),
      );
    }
  } else if (!message.streaming) {
    const pending = document.createElement("span");
    pending.className = "token-turn-pending";
    pending.textContent = "Splitting into tokens…";
    container.appendChild(pending);
    scheduleTokenization(message, messageIndex);
  }
}

// Builds one conversation turn (user, assistant, or system) as token chips
// with a token counter on the outer side of the turn.
export function renderTokenTurn(message, messageIndex) {
  const turn = document.createElement("article");
  turn.classList.add("token-turn", message.role);
  turn.dataset.messageIndex = String(messageIndex);
  if (message.streaming) {
    turn.classList.add("is-streaming");
    turn.setAttribute("aria-busy", "true");
  }

  const counter = document.createElement("span");
  counter.className = "token-turn-counter";
  updateCounter(counter, message);

  const body = document.createElement("div");
  body.className = "token-turn-body";

  const meta = document.createElement("div");
  meta.className = "token-turn-meta";
  meta.textContent = roleLabel(message);

  const tokens = document.createElement("div");
  tokens.className = "token-turn-tokens";
  tokens.setAttribute("role", "group");
  tokens.setAttribute("aria-label", "Tokens in this turn");
  renderTokenList(message, messageIndex, tokens);

  body.append(meta, tokens);
  turn.append(counter, body);
  return turn;
}

// Replaces the rendered turn for a message, e.g. once async tokenization
// finishes, prompt segments arrive, or a streamed reply completes.
export function refreshTokenTurn(message, messageIndex) {
  if (state.chatView !== "token") return;
  const existing = findTurnElement(messageIndex);
  if (!existing) return;
  existing.replaceWith(renderTokenTurn(message, messageIndex));
}

// Appends one streamed token chip to a turn. The caller must have already
// pushed the token onto message.tokens.
export function appendTokenChip(message, messageIndex, token) {
  if (state.chatView !== "token") return;
  const turn = findTurnElement(messageIndex);
  if (!turn) return;
  const tokens = turn.querySelector(".token-turn-tokens");
  tokens?.appendChild(
    createTokenChip(message, messageIndex, token, {
      selectable: true,
      tokenIndex: message.tokens.length - 1,
    }),
  );
  const counter = turn.querySelector(".token-turn-counter");
  if (counter) updateCounter(counter, message);
}

function clearSelectionState() {
  state.selectedToken = null;
  document
    .querySelectorAll(".token-chip[aria-pressed='true']")
    .forEach((chip) => {
      chip.setAttribute("aria-pressed", "false");
      chip.classList.remove("selected");
    });
}

export function clearTokenSelection() {
  clearSelectionState();
  syncProbabilityPanel();
}

function toggleTokenSelection(message, messageIndex, tokenIndex) {
  const isSame =
    state.selectedToken?.message === message &&
    state.selectedToken.index === tokenIndex;
  clearSelectionState();
  if (isSame) {
    syncProbabilityPanel();
    return;
  }
  const turn = findTurnElement(messageIndex);
  if (!turn) return;
  state.selectedToken = { message, index: tokenIndex };
  const chip = turn.querySelector(`[data-token-index="${tokenIndex}"]`);
  chip?.setAttribute("aria-pressed", "true");
  chip?.classList.add("selected");
  chip?.scrollIntoView({ block: "nearest" });
  syncProbabilityPanel();
}

// The token whose distribution the side panel shows: the user's selection if
// any, otherwise the latest generated token with a recorded distribution.
function resolvePanelTarget() {
  if (state.selectedToken) {
    const { message, index } = state.selectedToken;
    const token = message.tokens?.[index];
    if (token) return { message, token, selected: true };
  }
  for (let m = messages.length - 1; m >= 0; m--) {
    const message = messages[m];
    if (message.role !== "assistant" || !message.tokens?.length) continue;
    for (let i = message.tokens.length - 1; i >= 0; i--) {
      if (hasDistribution(message.tokens[i])) {
        return { message, token: message.tokens[i], selected: false };
      }
    }
    return null;
  }
  return null;
}

// Renders the selected (or latest) token's recorded distribution into the
// shared probabilities side panel. No-op outside the token view, where the
// panel keeps its live behavior.
export function syncProbabilityPanel() {
  if (state.chatView !== "token") return;
  const chart = document.getElementById("probabilities-chart");
  if (!chart) return;
  const empty = document.getElementById("probabilities-empty");
  const status = document.getElementById("probabilities-status");
  const description = document.getElementById("probabilities-description");

  const target = resolvePanelTarget();
  if (!target || !hasDistribution(target.token)) {
    chart.replaceChildren();
    if (empty) {
      empty.hidden = false;
      empty.textContent = state.selectedToken
        ? "No probability data was recorded for this token."
        : DEFAULT_PANEL_EMPTY;
    }
    if (status) status.textContent = "Waiting";
    if (description) description.textContent = DEFAULT_PANEL_DESCRIPTION;
    return;
  }

  const sampling = target.message.sampling ?? currentSampling();
  renderProbabilityRows(
    chart,
    target.token.topLogprobs,
    target.token.text,
    { token: target.token.text, logprob: target.token.logprob },
    sampling.temperature,
    sampling.topP,
  );
  if (empty) empty.hidden = true;
  if (status) {
    status.textContent = target.selected
      ? "Selected"
      : target.message.streaming
        ? "Live"
        : "Latest";
  }
  if (description) {
    description.textContent = `Recorded for ${JSON.stringify(target.token.text)} · temperature ${sampling.temperature}, top-p ${sampling.topP}`;
  }
}

// Restores the side panel's live-mode presentation after leaving the token
// view. Instead of clearing the chart, the latest recorded distribution is
// re-rendered with the current sampling inputs so the panel keeps showing
// data when switching back from the token view.
export function restoreLiveProbabilityPanel() {
  const description = document.getElementById("probabilities-description");
  if (description) description.textContent = DEFAULT_PANEL_DESCRIPTION;
  const empty = document.getElementById("probabilities-empty");
  if (empty) empty.textContent = DEFAULT_PANEL_EMPTY;

  const chart = document.getElementById("probabilities-chart");
  const status = document.getElementById("probabilities-status");
  if (!chart) return;

  // Find the latest assistant token that has a recorded distribution.
  let latest = null;
  for (let m = messages.length - 1; m >= 0; m--) {
    const message = messages[m];
    if (message.role !== "assistant" || !message.tokens?.length) continue;
    for (let i = message.tokens.length - 1; i >= 0; i--) {
      if (hasDistribution(message.tokens[i])) {
        latest = { message, token: message.tokens[i] };
        break;
      }
    }
    if (latest) break;
  }

  if (!latest) {
    resetProbabilitiesChart();
    return;
  }

  const sampling = currentSampling();
  renderProbabilityRows(
    chart,
    latest.token.topLogprobs,
    latest.token.text,
    { token: latest.token.text, logprob: latest.token.logprob },
    sampling.temperature,
    sampling.topP,
  );
  if (empty) empty.hidden = true;
  if (status) status.textContent = "Latest";
}

// Fetches the exact prompt segments the engine prefilled for the current
// request (chat-template tokens included) and attributes them to the
// conversation turns. No-op on engines without the fork extension.
export async function fetchPromptSegments(assistantMessage, assistantIndex) {
  if (typeof engine.getLastPromptSegments !== "function") return;
  let segments;
  try {
    segments = await engine.getLastPromptSegments();
  } catch (err) {
    logger.warn("Could not read prompt segments from the engine.", err);
    return;
  }
  if (!Array.isArray(segments) || segments.length === 0) return;

  const decoded = [];
  for (const segment of segments) {
    const pieces = await decodeTokenIds(segment.tokenIds);
    decoded.push({
      ...segment,
      tokens: pieces.map((text) => ({ text })),
    });
  }

  const { header, templateByMessage } = matchPromptSegmentsToMessages(
    assistantIndex,
    decoded,
  );
  if (header) {
    assistantMessage.headerTokens = header.tokens;
  }
  for (const [messageIndex, segment] of templateByMessage) {
    const message = messages[messageIndex];
    if (message && message.role !== "assistant") {
      message.templateTokens = segment.tokens;
      message.tokensSource = "template";
    }
  }

  if (state.chatView === "token") {
    for (let m = 0; m <= assistantIndex; m++) {
      if (messages[m]) refreshTokenTurn(messages[m], m);
    }
  }
  syncProbabilityPanel();
}
