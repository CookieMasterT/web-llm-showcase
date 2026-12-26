import { state } from "../state/appState.js";
import { logger } from "../utils/logger.js";
import { engine } from "../services/webllmEngine.js";

let resetChatHandler = () => {};

function getElement(id) {
  return document.getElementById(id);
}

export function syncGenerationControls() {
  const pauseButton = getElement("pause-btn");
  const stopButton = getElement("stop-btn");
  const pauseLabel = getElement("pause-label");
  const stopLabel = getElement("stop-label");
  const status = getElement("chat-generation-status");
  const sendButton = getElement("send");
  const isStopping = state.isInferring && state.isStopped;

  if (sendButton) {
    sendButton.disabled =
      state.isInferring || state.isDownloading || state.loadedModel === null;
  }

  if (pauseButton) {
    pauseButton.disabled = !state.isInferring || isStopping;
    // Carbon buttons style from their kind; a filled primary button marks
    // the paused state (the action becomes "Resume").
    pauseButton.setAttribute("kind", state.isPaused ? "primary" : "secondary");
    pauseButton.setAttribute("aria-pressed", String(state.isPaused));
    pauseButton.setAttribute(
      "aria-label",
      state.isPaused ? "Resume generation" : "Pause generation",
    );
    pauseButton.setAttribute(
      "data-tooltip",
      state.isPaused ? "Resume generation" : "Pause generation",
    );
  }
  if (pauseLabel) {
    pauseLabel.textContent = state.isPaused ? "Resume" : "Pause";
  }
  if (stopButton) {
    stopButton.disabled = !state.isInferring || isStopping;
    stopButton.setAttribute(
      "aria-label",
      isStopping ? "Stopping generation" : "Stop generation",
    );
  }
  if (stopLabel) stopLabel.textContent = isStopping ? "Stopping…" : "Stop";

  for (const id of ["temp-input", "topp-input"]) {
    const input = getElement(id);
    if (input) input.disabled = state.isInferring;
  }

  if (status) {
    let label = "Ready";
    let statusState = "idle";
    if (state.isInferring && state.isStopped) {
      label = "Stopping";
      statusState = "stopped";
    } else if (state.isInferring && state.isPaused) {
      label = "Paused";
      statusState = "paused";
    } else if (state.isInferring) {
      label = "Generating";
      statusState = "generating";
    }
    status.textContent = label;
    status.dataset.state = statusState;
  }

  const probabilityStatus = getElement("probabilities-status");
  const probabilityChart = getElement("probabilities-chart");
  if (probabilityStatus && state.showProbabilities) {
    if (state.isInferring && state.isPaused) {
      probabilityStatus.textContent = "Paused";
    } else if (state.isInferring && state.isStopped) {
      probabilityStatus.textContent = "Stopping";
    } else if (state.isInferring) {
      probabilityStatus.textContent = "Streaming";
    } else {
      probabilityStatus.textContent = probabilityChart?.hasChildNodes()
        ? "Latest"
        : "Waiting";
    }
  }
}

function speedDelayLabel(value) {
  const delayMs = 1000 - Number(value);
  return delayMs === 0 ? "No delay" : `${delayMs} ms`;
}

function syncSpeedControl() {
  const slider = getElement("speed-slider");
  const output = getElement("speed-value");
  if (!slider) return;
  const value = Number.parseInt(slider.value, 10);
  const normalizedValue = Number.isFinite(value) ? value : 1000;
  if (output) output.textContent = speedDelayLabel(normalizedValue);
}

// cds-slider's inner thumb (role="slider") gets no accessible name from the
// host element, so label it explicitly once the shadow root has rendered.
function labelSliderThumb(slider) {
  const thumb = slider.shadowRoot?.getElementById("thumb");
  if (thumb && !thumb.getAttribute("aria-label")) {
    thumb.setAttribute("aria-label", "Generation speed");
  }
}

export function initControls({ onReset } = {}) {
  resetChatHandler = typeof onReset === "function" ? onReset : () => {};

  getElement("pause-btn")?.addEventListener("click", () => {
    if (!state.isInferring || state.isStopped) return;
    state.isPaused = !state.isPaused;
    logger.debug("Pause toggled. isPaused:", state.isPaused);
    syncGenerationControls();
  });

  getElement("stop-btn")?.addEventListener("click", () => {
    if (!state.isInferring || state.isStopped) return;
    logger.debug("Stop requested; signaling engine interruption.");
    state.isStopped = true;
    state.isPaused = false;
    engine.interruptGenerate();
    syncGenerationControls();
  });

  getElement("reset-btn")?.addEventListener("click", () => {
    const wasInferring = state.isInferring;
    logger.debug("Reset triggered; clearing messages and preserving settings.");
    state.isStopped = wasInferring;
    state.isResetting = wasInferring;
    state.isPaused = false;
    if (wasInferring) engine.interruptGenerate();

    resetChatHandler();

    if (!wasInferring) {
      state.isStopped = false;
      state.isResetting = false;
    }
    syncGenerationControls();
  });

  const slider = getElement("speed-slider");
  if (slider) {
    // Format the thumb's aria-valuetext and hover tooltip as a delay.
    slider.formatLabel = (value) => speedDelayLabel(value);
    slider.addEventListener("cds-slider-changed", syncSpeedControl);
    slider.updateComplete?.then(() => labelSliderThumb(slider));
  }
  syncSpeedControl();
  syncGenerationControls();
}
